import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import { startServer, type HangoutServer } from '../server/app';
import { ROOMS } from '../src/domain/rooms';

let server: HangoutServer;

beforeAll(async () => {
  server = await startServer({ livekit: null, secret: 'test-secret-value-1234567' });
});

afterAll(async () => {
  await server.close();
});

interface Session {
  token: string;
  userId: string;
  name: string;
  role: string;
}

async function session(name = 'Kai', moderator = false): Promise<Session> {
  const response = await fetch(`${server.url}/auth/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, moderator }),
  });
  expect(response.status).toBe(201);
  return (await response.json()) as Session;
}

function auth(session: Session) {
  return { authorization: `Bearer ${session.token}`, 'content-type': 'application/json' };
}

async function getState(roomId: string, who: Session) {
  const response = await fetch(`${server.url}/rooms/${roomId}`, { headers: auth(who) });
  expect(response.status).toBe(200);
  const body = (await response.json()) as { state: { seats: unknown[]; queue: string[]; audience: Record<string, unknown> } };
  return body.state;
}

/** Messages are buffered from the moment the socket exists, so the first
 * room-state broadcast cannot race the assertion that waits for it. */
const buffers = new WeakMap<WebSocket, any[]>();

function connect(roomId: string, who: Session): WebSocket {
  const ws = new WebSocket(`${server.url.replace('http', 'ws')}/rooms/${roomId}?token=${who.token}`);
  const buffer: any[] = [];
  buffers.set(ws, buffer);
  ws.on('message', (raw) => {
    try {
      buffer.push(JSON.parse(String(raw)));
    } catch {
      // ignore non-JSON frames
    }
  });
  return ws;
}

function nextMessage(ws: WebSocket, predicate: (message: any) => boolean, timeoutMs = 3000): Promise<any> {
  const buffer = buffers.get(ws) ?? [];
  const bufferedIndex = buffer.findIndex(predicate);
  if (bufferedIndex >= 0) {
    return Promise.resolve(buffer.splice(bufferedIndex, 1)[0]);
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage);
      reject(new Error('timed out waiting for message'));
    }, timeoutMs);

    function onMessage(raw: WebSocket.RawData) {
      let parsed: any;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!predicate(parsed)) return;
      clearTimeout(timer);
      ws.off('message', onMessage);
      resolve(parsed);
    }

    ws.on('message', onMessage);
  });
}

function opened(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
}

describe('auth and profile', () => {
  it('rejects requests without a token', async () => {
    const response = await fetch(`${server.url}/me`);
    expect(response.status).toBe(401);
  });

  it('creates an anonymous session with a starting wallet', async () => {
    const who = await session('Moss');
    expect(who.userId).toMatch(/^u_/);
    expect(who.role).toBe('user');

    const response = await fetch(`${server.url}/me`, { headers: auth(who) });
    const me = (await response.json()) as Record<string, unknown>;
    expect(me.coins).toBe(120);
    expect(me.hostEarnings).toBe(0);
  });

  it('rejects a forged token', async () => {
    const response = await fetch(`${server.url}/me`, {
      headers: { authorization: 'Bearer not.a.token' },
    });
    expect(response.status).toBe(401);
  });
});

describe('rooms', () => {
  it('lists ranked rooms with reasons', async () => {
    const response = await fetch(`${server.url}/rooms?language=Hindi&hour=21`);
    const body = (await response.json()) as { rooms: { id: string; score: number; reasons: string[] }[] };
    expect(body.rooms).toHaveLength(ROOMS.length);
    expect(body.rooms[0].id).toBe(ROOMS.find((room) => room.language === 'Hindi')!.id);
    expect(body.rooms[0].reasons.length).toBeGreaterThan(0);
  });

  it('returns 404 for an unknown room', async () => {
    const who = await session();
    const response = await fetch(`${server.url}/rooms/room-nope`, { headers: auth(who) });
    expect(response.status).toBe(404);
  });

  it('seeds a room with the host on stage', async () => {
    const who = await session();
    const state = await getState('room-2000s-music-trivia', who);
    expect(state.seats[0]).toMatchObject({ role: 'host' });
  });

  it('hands out a mock voice token when LiveKit is not configured', async () => {
    const who = await session();
    const response = await fetch(`${server.url}/voice/token`, {
      method: 'POST',
      headers: auth(who),
      body: JSON.stringify({ roomId: 'room-2000s-music-trivia', canPublish: true }),
    });
    const body = (await response.json()) as { mode: string };
    expect(body.mode).toBe('mock');
  });
});

describe('realtime room', () => {
  it('joins over WebSocket and broadcasts room state', async () => {
    const who = await session('Ada');
    const ws = connect('room-premier-league-debate', who);
    await opened(ws);

    const snapshot = await nextMessage(ws, (message) => message.type === 'room-state');
    expect(snapshot.state.audience[who.userId]).toBeTruthy();
    ws.close();
  });

  it('adds a raised hand to the queue for everyone', async () => {
    const ada = await session('Ada');
    const spectator = await session('Sam');

    const watcher = connect('room-hindi-chai-corner', spectator);
    await opened(watcher);
    await nextMessage(watcher, (message) => message.type === 'room-state');

    const raiser = connect('room-hindi-chai-corner', ada);
    await opened(raiser);
    await nextMessage(raiser, (message) => message.type === 'room-state');

    raiser.send(JSON.stringify({ type: 'raise-hand' }));
    const updated = await nextMessage(
      watcher,
      (message) => message.type === 'room-state' && message.state.queue.includes(ada.userId),
    );
    expect(updated.state.queue).toContain(ada.userId);

    raiser.close();
    watcher.close();
  });

  it('refuses admission from a listener and allows a moderator', async () => {
    const listener = await session('Listener');
    const waiting = await session('Waiting');
    const mod = await session('Mod', true);

    const listenerSocket = connect('room-premier-league-debate', listener);
    await opened(listenerSocket);
    await nextMessage(listenerSocket, (message) => message.type === 'room-state');

    const waitingSocket = connect('room-premier-league-debate', waiting);
    await opened(waitingSocket);
    await nextMessage(waitingSocket, (message) => message.type === 'room-state');

    waitingSocket.send(JSON.stringify({ type: 'raise-hand' }));
    await nextMessage(
      listenerSocket,
      (message) => message.type === 'room-state' && message.state.queue.includes(waiting.userId),
    );

    listenerSocket.send(JSON.stringify({ type: 'admit' }));
    const denied = await nextMessage(
      listenerSocket,
      (message) => message.type === 'notice' && /host can admit/i.test(message.message),
    );
    expect(denied.message).toMatch(/host can admit/i);

    const modSocket = connect('room-premier-league-debate', mod);
    await opened(modSocket);
    await nextMessage(modSocket, (message) => message.type === 'room-state');
    modSocket.send(JSON.stringify({ type: 'admit' }));

    // The seeded queue head (guest-ravi) takes the open seat first; the assertion
    // is that the moderator could admit at all, not who was first in line.
    const admitted = await nextMessage(
      modSocket,
      (message) => message.type === 'room-state' && (message.state.seats as any[]).filter(Boolean).length === 4,
    );
    expect((admitted.state.seats as any[]).filter(Boolean)).toHaveLength(4);

    listenerSocket.close();
    waitingSocket.close();
    modSocket.close();
  });

  it('keeps queue-position messages private to the person who raised a hand', async () => {
    const raiser = await session('Raiser');
    const quiet = await session('Quiet');

    const quietSocket = connect('room-late-night-immigrant', quiet);
    await opened(quietSocket);
    await nextMessage(quietSocket, (message) => message.type === 'room-state');

    const raiserSocket = connect('room-late-night-immigrant', raiser);
    await opened(raiserSocket);
    await nextMessage(raiserSocket, (message) => message.type === 'room-state');

    raiserSocket.send(JSON.stringify({ type: 'raise-hand' }));
    const ownNotice = await nextMessage(
      raiserSocket,
      (message) => message.type === 'notice' && /in line/i.test(message.message),
    );
    expect(ownNotice.message).toMatch(/in line/i);

    await new Promise((resolve) => setTimeout(resolve, 200));
    const leaked = (buffers.get(quietSocket) ?? []).filter(
      (message) => message.type === 'notice' && /in line/i.test(message.message),
    );
    expect(leaked).toHaveLength(0);

    raiserSocket.close();
    quietSocket.close();
  });

  it('drops a leaving participant from seats and audience', async () => {
    const who = await session('Omar');
    const ws = connect('room-late-night-immigrant', who);
    await opened(ws);
    await nextMessage(ws, (message) => message.type === 'room-state');

    const observer = await session('Observer');
    const observerSocket = connect('room-late-night-immigrant', observer);
    await opened(observerSocket);
    await nextMessage(observerSocket, (message) => message.type === 'room-state');

    ws.close();
    const after = await nextMessage(
      observerSocket,
      (message) => message.type === 'room-state' && !message.state.audience[who.userId],
    );
    expect(after.state.audience[who.userId]).toBeUndefined();
    observerSocket.close();
  });
});

describe('reports and moderation', () => {
  it('accepts a report and keeps the queue moderator-only', async () => {
    const reporter = await session('Reporter');
    const response = await fetch(`${server.url}/reports`, {
      method: 'POST',
      headers: auth(reporter),
      body: JSON.stringify({ targetId: 'guest-ravi', reason: 'harassment', detail: 'kept shouting' }),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { report: { status: string }; autoHidden: boolean };
    expect(body.report.status).toBe('open');

    const forbidden = await fetch(`${server.url}/moderation/queue`, { headers: auth(reporter) });
    expect(forbidden.status).toBe(403);

    const mod = await session('Mod', true);
    const queue = await fetch(`${server.url}/moderation/queue`, { headers: auth(mod) });
    const queueBody = (await queue.json()) as { reports: { id: string }[] };
    expect(queueBody.reports.length).toBeGreaterThan(0);

    const review = await fetch(`${server.url}/moderation/${queueBody.reports[0].id}/review`, {
      method: 'POST',
      headers: auth(mod),
      body: JSON.stringify({ decision: 'actioned', note: 'muted for a day' }),
    });
    expect(review.status).toBe(200);
  });

  it('rejects self-reports and unknown reasons', async () => {
    const who = await session();
    const self = await fetch(`${server.url}/reports`, {
      method: 'POST',
      headers: auth(who),
      body: JSON.stringify({ targetId: who.userId, reason: 'harassment' }),
    });
    expect(self.status).toBe(400);

    const bad = await fetch(`${server.url}/reports`, {
      method: 'POST',
      headers: auth(who),
      body: JSON.stringify({ targetId: 'guest-ada', reason: 'because' }),
    });
    expect(bad.status).toBe(400);
  });
});

describe('money', () => {
  it('verifies a purchase once per receipt', async () => {
    const who = await session('Buyer');
    const buy = () =>
      fetch(`${server.url}/purchases/verify`, {
        method: 'POST',
        headers: auth(who),
        body: JSON.stringify({ receipt: `sandbox-${who.userId}`, platform: 'ios' }),
      });

    const first = (await (await buy()).json()) as { coins: number; duplicate: boolean };
    expect(first.coins).toBe(370);
    expect(first.duplicate).toBe(false);

    const second = (await (await buy()).json()) as { coins: number; duplicate: boolean };
    expect(second.coins).toBe(370);
    expect(second.duplicate).toBe(true);
  });

  it('rejects an unknown receipt format', async () => {
    const who = await session('Buyer2');
    const response = await fetch(`${server.url}/purchases/verify`, {
      method: 'POST',
      headers: auth(who),
      body: JSON.stringify({ receipt: 'stolen-card', platform: 'ios' }),
    });
    expect(response.status).toBe(400);
  });

  it('charges a gift and records the host payout', async () => {
    const who = await session('Gifter');
    const response = await fetch(`${server.url}/gifts`, {
      method: 'POST',
      headers: auth(who),
      body: JSON.stringify({ roomId: 'room-late-night-immigrant', giftId: 'crown', hostId: 'host-priya' }),
    });
    const body = (await response.json()) as { ok: boolean; coins: number };
    expect(body.ok).toBe(true);
    expect(body.coins).toBe(20);

    const entry = server.store.ledger.at(-1)!;
    expect(entry.hostPayout).toBe(55);
    expect(entry.platformCut).toBe(45);
  });

  it('refuses a gift the wallet cannot cover', async () => {
    const who = await session('Broke');
    const response = await fetch(`${server.url}/gifts`, {
      method: 'POST',
      headers: auth(who),
      body: JSON.stringify({ roomId: 'room-late-night-immigrant', giftId: 'planet', hostId: 'host-priya' }),
    });
    expect(response.status).toBe(400);
    expect(server.store.ledger.filter((entry) => entry.senderId === who.userId)).toHaveLength(0);
  });
});

describe('trust guardrails', () => {
  it('grants minutes and caps the daily total', async () => {
    const who = await session('Trusty');
    const accrue = (minutes: number) =>
      fetch(`${server.url}/trust/accrue`, {
        method: 'POST',
        headers: auth(who),
        body: JSON.stringify({ peerId: 'guest-ada', minutes }),
      });

    const first = (await (await accrue(40)).json()) as { granted: number };
    expect(first.granted).toBe(40);

    const second = (await (await accrue(40)).json()) as { granted: number };
    expect(second.granted).toBe(20);

    const third = await accrue(10);
    expect(third.status).toBe(429);
  });

  it('blocks a user for the session', async () => {
    const who = await session('Blocker');
    const response = await fetch(`${server.url}/users/guest-lena/block`, {
      method: 'POST',
      headers: auth(who),
    });
    const body = (await response.json()) as { blocked: string[] };
    expect(body.blocked).toContain('guest-lena');
  });
});

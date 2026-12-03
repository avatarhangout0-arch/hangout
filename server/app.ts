import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

import { WebSocket, WebSocketServer } from 'ws';

import { rankRooms } from '../src/domain/discovery';
import { GIFTS, splitGift } from '../src/domain/economy';
import {
  accrueWithGuardrail,
  recordSession,
  type VoiceSession,
} from '../src/domain/guardrails';
import {
  addReport,
  createReport,
  moderationQueue,
  reviewReport,
  shouldAutoHide,
  type Report,
  type ReportReason,
  type ReviewDecision,
} from '../src/domain/moderation';
import { getRoom, ROOMS } from '../src/domain/rooms';
import {
  admitNext,
  createDemoStage,
  leaveStage,
  lowerHand,
  openSeatIndexes,
  raiseHand,
  toggleMic,
  type StageState,
} from '../src/domain/stage';
import { bearerToken, resolveSecret, signSession, verifySession, type Role } from './auth';
import {
  isLiveKitConfigured,
  liveKitConfigFromEnv,
  mintRoomToken,
  type LiveKitConfig,
} from './livekit';

export interface UserRecord {
  id: string;
  name: string;
  role: Role;
  avatarId: string;
  themeId: string;
  coins: number;
  hostEarnings: number;
  spent: number;
  blocked: string[];
  sessions: VoiceSession[];
}

export interface ReportRecord extends Report {
  reporterName: string;
}

export interface GiftLedgerEntry {
  id: string;
  giftId: string;
  coins: number;
  senderId: string;
  hostId: string;
  hostPayout: number;
  platformCut: number;
  at: number;
}

export interface PurchaseVerification {
  ok: boolean;
  coins: number;
  message?: string;
}

export interface ServerOptions {
  /** 0 (default) binds a free port, which is what tests want. */
  port?: number;
  /** Interface to bind. Loopback by default so tests and dev stay private. */
  host?: string;
  secret?: string;
  now?: () => number;
  livekit?: LiveKitConfig | null;
  /** Replace with Apple/Google/RevenueCat receipt validation in production. */
  verifyPurchase?: (input: { receipt: string; platform: string }) => PurchaseVerification;
  /** Users created with this id get the moderator role (tests/dev only). */
  moderatorIds?: string[];
}

export interface HangoutServer {
  url: string;
  port: number;
  store: MemoryStore;
  close: () => Promise<void>;
}

const MAX_BODY_BYTES = 256 * 1024;
const DEFAULT_COINS = 120;

/**
 * In-memory data layer. Swapping this for SQL is a bounded change: every method
 * below is the only place that touches storage.
 */
export class MemoryStore {
  users = new Map<string, UserRecord>();
  rooms = new Map<string, StageState>();
  reports: ReportRecord[] = [];
  receipts = new Map<string, PurchaseVerification>();
  ledger: GiftLedgerEntry[] = [];

  createUser(name: string, role: Role): UserRecord {
    const user: UserRecord = {
      id: `u_${randomUUID().slice(0, 8)}`,
      name: name.slice(0, 32) || 'Guest',
      role,
      avatarId: 'aurora',
      themeId: 'violet',
      coins: DEFAULT_COINS,
      hostEarnings: 0,
      spent: 0,
      blocked: [],
      sessions: [],
    };
    this.users.set(user.id, user);
    return user;
  }

  ensureRoom(roomId: string): StageState | null {
    const room = getRoom(roomId);
    if (!room) return null;
    const existing = this.rooms.get(roomId);
    if (existing) return existing;

    const stage = createDemoStage(room, {
      id: room.host.id,
      name: room.host.name,
      avatarId: room.host.avatarId,
      themeId: room.host.themeId,
    });
    this.rooms.set(roomId, stage);
    return stage;
  }
}

interface ConnectionMeta {
  userId: string;
  roomId: string;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'cache-control': 'no-store',
  });
  res.end(payload);
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk as Buffer);
  }
  if (chunks.length === 0) return {};
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export async function startServer(options: ServerOptions = {}): Promise<HangoutServer> {
  const secret = resolveSecret(options.secret);
  const now = options.now ?? (() => Date.now());
  const store = new MemoryStore();
  const moderatorIds = new Set(options.moderatorIds ?? []);
  const livekit = options.livekit ?? liveKitConfigFromEnv(process.env);

  const devVerifier = (input: { receipt: string; platform: string }): PurchaseVerification => {
    if (!input.receipt.startsWith('sandbox-')) {
      return { ok: false, coins: 0, message: 'Sandbox receipts must start with sandbox-.' };
    }
    return { ok: true, coins: 250, message: 'Sandbox purchase verified.' };
  };
  const verifyPurchase = options.verifyPurchase ?? devVerifier;

  function tokenFor(user: UserRecord): string {
    return signSession({ sub: user.id, role: user.role, name: user.name }, secret, Math.floor(now() / 1000));
  }

  function authenticate(req: IncomingMessage): UserRecord | null {
    const token = bearerToken(req.headers.authorization);
    if (!token) return null;
    const claims = verifySession(token, secret);
    if (!claims) return null;
    return store.users.get(claims.sub) ?? null;
  }

  const snapshot = (roomId: string) => {
    const state = store.rooms.get(roomId);
    if (!state) return null;
    return {
      ...state,
      seats: state.seats.map((seat) => (seat ? { ...seat } : null)),
      openSeats: openSeatIndexes(state).length,
    };
  };

  const wss = new WebSocketServer({ noServer: true });
  const connections = new Map<WebSocket, ConnectionMeta>();

  function broadcast(roomId: string, message: unknown): void {
    const payload = JSON.stringify(message);
    for (const [socket, meta] of connections) {
      if (meta.roomId !== roomId) continue;
      // Compare against the class constant: ws does not expose OPEN on instances.
      if (socket.readyState === WebSocket.OPEN) socket.send(payload);
    }
  }

  function pushRoom(roomId: string): void {
    broadcast(roomId, { type: 'room-state', state: snapshot(roomId) });
  }

  type StageAction = (state: StageState) => { state: StageState; ok: boolean; message?: string };

  /**
   * Applies a stage action and broadcasts the new state. Messages are NOT
   * broadcast here: queue positions and rejections belong to one socket, so
   * callers send those with `replyTo` and reserve `broadcast` for room-wide news.
   */
  function applyStage(roomId: string, action: StageAction) {
    const current = store.rooms.get(roomId);
    if (!current) return null;
    const result = action(current);
    if (result.ok) {
      store.rooms.set(roomId, result.state);
      pushRoom(roomId);
    }
    return result;
  }

  function replyTo(socket: WebSocket, result: { message?: string } | null): void {
    if (result?.message) socket.send(JSON.stringify({ type: 'notice', message: result.message }));
  }

  function gift(sender: UserRecord, roomId: string, giftId: string, hostId: string): { ok: boolean; message: string } {
    const giftDef = GIFTS.find((entry) => entry.id === giftId);
    if (!giftDef) return { ok: false, message: 'Unknown gift.' };
    if (sender.coins < giftDef.coins) {
      return { ok: false, message: 'Not enough coins.' };
    }

    const split = splitGift(giftDef.coins);
    sender.coins -= giftDef.coins;
    sender.spent += giftDef.coins;

    const host = store.users.get(hostId);
    if (host) host.hostEarnings += split.host;

    const entry: GiftLedgerEntry = {
      id: `gift_${randomUUID().slice(0, 8)}`,
      giftId: giftDef.id,
      coins: giftDef.coins,
      senderId: sender.id,
      hostId,
      hostPayout: split.host,
      platformCut: split.platform,
      at: now(),
    };
    store.ledger.push(entry);

    broadcast(roomId, {
      type: 'gift',
      gift: { id: giftDef.id, name: giftDef.name, emoji: giftDef.emoji },
      from: sender.name,
      coins: giftDef.coins,
    });

    return { ok: true, message: `${giftDef.emoji} sent — ${split.host} coins to the host.` };
  }

  const server = createServer(async (req, res) => {
    if (!req.url) return sendJson(res, 400, { error: 'bad-request' });
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'authorization, content-type',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
      });
      return res.end();
    }

    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const method = req.method ?? 'GET';

    // POST /auth/session — anonymous device session
    if (method === 'POST' && path === '/auth/session') {
      const body = (await readJson(req)) ?? {};
      const wantedModerator = body.moderator === true && (process.env.NODE_ENV ?? 'development') !== 'production';
      const user = store.createUser(str(body.name, 'Guest'), wantedModerator ? 'moderator' : 'user');
      if (wantedModerator) moderatorIds.add(user.id);
      return sendJson(res, 201, {
        userId: user.id,
        name: user.name,
        role: user.role,
        token: tokenFor(user),
        expiresInSeconds: 12 * 60 * 60,
      });
    }

    // GET /rooms
    if (method === 'GET' && path === '/rooms') {
      const hour = Number(url.searchParams.get('hour') ?? new Date(now()).getHours());
      const language = url.searchParams.get('language');
      const community = url.searchParams.get('community') as never;
      const ranked = rankRooms(ROOMS, {
        languages: language ? [language] : ['English'],
        hour: Number.isFinite(hour) ? hour : 20,
        community: community ?? undefined,
      });
      return sendJson(res, 200, {
        rooms: ranked.map((entry) => ({
          ...entry.room,
          liveListeners: store.rooms.get(entry.room.id) ? Object.keys(store.rooms.get(entry.room.id)!.audience).length : entry.room.listenerCount,
          score: entry.score,
          reasons: entry.reasons,
        })),
      });
    }

    const user = authenticate(req);
    if (!user) return sendJson(res, 401, { error: 'unauthorized' });

    // GET /me
    if (method === 'GET' && path === '/me') {
      return sendJson(res, 200, {
        id: user.id,
        name: user.name,
        role: user.role,
        coins: user.coins,
        spent: user.spent,
        hostEarnings: user.hostEarnings,
        blocked: user.blocked,
      });
    }

    // POST /voice/token — LiveKit access token or an explicit mock signal
    if (method === 'POST' && path === '/voice/token') {
      const body = (await readJson(req)) ?? {};
      const roomId = str(body.roomId);
      if (!getRoom(roomId)) return sendJson(res, 404, { error: 'unknown-room' });
      if (!isLiveKitConfigured(livekit)) {
        return sendJson(res, 200, { mode: 'mock', reason: 'LiveKit is not configured on this server.' });
      }
      const token = mintRoomToken(
        livekit,
        {
          identity: user.id,
          name: user.name,
          room: roomId,
          canPublish: body.canPublish === true,
        },
        Math.floor(now() / 1000),
      );
      return sendJson(res, 200, { mode: 'livekit', url: livekit.url, token });
    }

    // GET /rooms/:id
    const roomMatch = /^\/rooms\/([a-z0-9-]+)$/i.exec(path);
    if (method === 'GET' && roomMatch) {
      const state = store.ensureRoom(roomMatch[1]);
      if (!state) return sendJson(res, 404, { error: 'unknown-room' });
      return sendJson(res, 200, { room: getRoom(roomMatch[1]), state: snapshot(roomMatch[1]) });
    }

    // POST /trust/accrue
    if (method === 'POST' && path === '/trust/accrue') {
      const body = (await readJson(req)) ?? {};
      const peerId = str(body.peerId);
      const minutes = num(body.minutes);
      const decision = accrueWithGuardrail(user.sessions, peerId, minutes, now());
      if (!decision.allowed) {
        return sendJson(res, 429, { error: 'daily-cap', granted: 0 });
      }
      user.sessions = recordSession(user.sessions, { peerId, minutes: decision.granted, at: now() });
      return sendJson(res, 200, { granted: decision.granted });
    }

    // POST /gifts
    if (method === 'POST' && path === '/gifts') {
      const body = (await readJson(req)) ?? {};
      const result = gift(user, str(body.roomId), str(body.giftId), str(body.hostId));
      return sendJson(res, result.ok ? 200 : 400, { ...result, coins: user.coins });
    }

    // POST /purchases/verify — idempotent by receipt
    if (method === 'POST' && path === '/purchases/verify') {
      const body = (await readJson(req)) ?? {};
      const receipt = str(body.receipt);
      const platform = str(body.platform, 'web');

      const cached = store.receipts.get(receipt);
      if (cached) {
        return sendJson(res, 200, { ...cached, coins: user.coins, duplicate: true });
      }

      const verification = verifyPurchase({ receipt, platform });
      if (!verification.ok) {
        return sendJson(res, 400, { error: 'invalid-receipt', message: verification.message });
      }
      store.receipts.set(receipt, verification);
      user.coins += verification.coins;
      return sendJson(res, 200, {
        ...verification,
        coins: user.coins,
        duplicate: false,
      });
    }

    // POST /reports
    if (method === 'POST' && path === '/reports') {
      const body = (await readJson(req)) ?? {};
      const result = createReport({
        id: `report_${randomUUID().slice(0, 8)}`,
        reporterId: user.id,
        targetId: str(body.targetId),
        reason: str(body.reason) as ReportReason,
        detail: str(body.detail),
        createdAt: now(),
      });
      if (!result.ok || !result.report) return sendJson(res, 400, { error: 'invalid-report', message: result.message });

      const record: ReportRecord = { ...result.report, reporterName: user.name };
      store.reports = addReport(store.reports, record) as ReportRecord[];

      const forTarget = store.reports.filter((report) => report.targetId === record.targetId);
      return sendJson(res, 201, {
        report: record,
        autoHidden: shouldAutoHide(forTarget),
        message: result.message,
      });
    }

    // GET /moderation/queue
    if (method === 'GET' && path === '/moderation/queue') {
      if (user.role !== 'moderator') return sendJson(res, 403, { error: 'forbidden' });
      return sendJson(res, 200, { reports: moderationQueue(store.reports) });
    }

    // POST /moderation/:id/review
    const reviewMatch = /^\/moderation\/([a-z0-9_-]+)\/review$/i.exec(path);
    if (method === 'POST' && reviewMatch) {
      if (user.role !== 'moderator') return sendJson(res, 403, { error: 'forbidden' });
      const body = (await readJson(req)) ?? {};
      const decision = str(body.decision) as ReviewDecision;
      if (!['reviewed', 'actioned', 'dismissed'].includes(decision)) {
        return sendJson(res, 400, { error: 'invalid-decision' });
      }
      store.reports = reviewReport(store.reports, reviewMatch[1], decision, str(body.note)) as ReportRecord[];
      return sendJson(res, 200, { reports: moderationQueue(store.reports) });
    }

    // POST /users/:id/block
    const blockMatch = /^\/users\/([a-z0-9_-]+)\/block$/i.exec(path);
    if (method === 'POST' && blockMatch) {
      if (!user.blocked.includes(blockMatch[1])) user.blocked.push(blockMatch[1]);
      return sendJson(res, 200, { blocked: user.blocked });
    }

    return sendJson(res, 404, { error: 'not-found' });
  });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const roomMatch = /^\/rooms\/([a-z0-9-]+)$/i.exec(url.pathname);
    if (!roomMatch) {
      socket.destroy();
      return;
    }

    const claims = verifySession(url.searchParams.get('token') ?? '', secret);
    const user = claims ? store.users.get(claims.sub) : null;
    const roomId = roomMatch[1];
    const room = getRoom(roomId);
    if (!user || !room) {
      socket.destroy();
      return;
    }

    const stage = store.ensureRoom(roomId);
    if (!stage) {
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      connections.set(ws, { userId: user.id, roomId });

      if (!stage.audience[user.id] && !stage.seats.some((seat) => seat?.id === user.id)) {
        stage.audience[user.id] = {
          id: user.id,
          name: user.name,
          avatarId: user.avatarId,
          themeId: user.themeId,
          role: 'speaker',
          micMuted: true,
        };
      }
      pushRoom(roomId);

      ws.on('message', (raw) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(raw)) as Record<string, unknown>;
        } catch {
          return;
        }

        switch (message.type) {
          case 'raise-hand':
            replyTo(ws, applyStage(roomId, (state) => raiseHand(state, user.id)));
            break;
          case 'lower-hand':
            replyTo(ws, applyStage(roomId, (state) => lowerHand(state, user.id)));
            break;
          case 'admit': {
            const state = store.rooms.get(roomId);
            const isHost = state?.seats[0]?.id === user.id;
            if (!isHost && user.role !== 'moderator') {
              ws.send(JSON.stringify({ type: 'notice', message: 'Only the host can admit speakers.' }));
              break;
            }
            const result = applyStage(roomId, (current) => admitNext(current));
            // Who got the mic is room news; a failure is for the host only.
            if (result?.ok && result.message) {
              broadcast(roomId, { type: 'notice', message: result.message });
            } else {
              replyTo(ws, result);
            }
            break;
          }
          case 'leave-stage':
            replyTo(ws, applyStage(roomId, (state) => leaveStage(state, user.id)));
            break;
          case 'toggle-mic':
            replyTo(ws, applyStage(roomId, (state) => toggleMic(state, user.id)));
            break;
          case 'reaction':
            broadcast(roomId, { type: 'reaction', userId: user.id, emoji: str(message.emoji, '👏').slice(0, 4) });
            break;
          case 'gift': {
            const result = gift(user, roomId, str(message.giftId), str(message.hostId, room.host.id));
            ws.send(JSON.stringify({ type: 'wallet', coins: user.coins, message: result.message }));
            break;
          }
          case 'ping':
            ws.send(JSON.stringify({ type: 'pong', at: now() }));
            break;
          default:
            break;
        }
      });

      ws.on('close', () => {
        connections.delete(ws);
        const state = store.rooms.get(roomId);
        if (!state) return;
        const onStage = state.seats.some((seat) => seat?.id === user.id);

        let next: StageState = {
          ...state,
          queue: state.queue.filter((id) => id !== user.id),
        };
        if (onStage) {
          const left = leaveStage(next, user.id);
          next = left.ok ? left.state : next;
        }
        const audience = { ...next.audience };
        delete audience[user.id];
        store.rooms.set(roomId, { ...next, audience });
        pushRoom(roomId);
      });
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(options.port ?? 0, options.host ?? '127.0.0.1', () => resolve());
  });

  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    url: baseUrl,
    port,
    store,
    close: async () => {
      for (const socket of connections.keys()) socket.terminate();
      connections.clear();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}



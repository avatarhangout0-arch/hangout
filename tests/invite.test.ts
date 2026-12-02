import { describe, expect, it } from 'vitest';

import {
  buildInviteLink,
  buildWebInviteLink,
  inviteMessage,
  isInviteLink,
  isValidRoomId,
  parseInviteLink,
} from '../src/domain/invite';

describe('buildInviteLink', () => {
  it('builds a scheme link with an optional referrer', () => {
    expect(buildInviteLink('room-trivia')).toBe('hangout://room/room-trivia');
    expect(buildInviteLink('room-trivia', 'priya')).toBe('hangout://room/room-trivia?ref=priya');
  });

  it('builds the https fallback', () => {
    expect(buildWebInviteLink('room-trivia')).toBe('https://hangout.app/r/room-trivia');
    expect(buildWebInviteLink('room-trivia', 'priya')).toBe('https://hangout.app/r/room-trivia?ref=priya');
  });

  it('refuses to build links for invalid room ids', () => {
    expect(() => buildInviteLink('../etc/passwd')).toThrow();
    expect(() => buildInviteLink('')).toThrow();
    expect(isValidRoomId('room-trt')).toBe(true);
    expect(isValidRoomId('a b')).toBe(false);
  });

  it('drops an invalid referrer instead of encoding it blindly', () => {
    expect(buildInviteLink('room-trivia', '<script>')).toBe('hangout://room/room-trivia');
  });
});

describe('parseInviteLink', () => {
  it('parses both link shapes', () => {
    expect(parseInviteLink('hangout://room/room-trivia')).toEqual({ roomId: 'room-trivia' });
    expect(parseInviteLink('https://hangout.app/r/room-trivia')).toEqual({ roomId: 'room-trivia' });
  });

  it('parses and validates a referrer', () => {
    expect(parseInviteLink('hangout://room/room-trivia?ref=priya')).toEqual({
      roomId: 'room-trivia',
      referrer: 'priya',
    });
    expect(parseInviteLink('hangout://room/room-trivia?ref=bad referrer')).toEqual({
      roomId: 'room-trivia',
    });
    expect(parseInviteLink('hangout://room/room-trivia?utm=x&ref=mei')).toEqual({
      roomId: 'room-trivia',
      referrer: 'mei',
    });
  });

  it('rejects other schemes, junk, and traversal', () => {
    expect(parseInviteLink('https://evil.example/r/room-1')).toBeNull();
    expect(parseInviteLink('javascript:alert(1)')).toBeNull();
    expect(parseInviteLink('hangout://room/../admin')).toBeNull();
    expect(parseInviteLink('hangout://room/')).toBeNull();
    expect(parseInviteLink('')).toBeNull();
    expect(parseInviteLink('x'.repeat(3000))).toBeNull();
    expect(parseInviteLink(undefined as unknown as string)).toBeNull();
  });

  it('tolerates surrounding whitespace', () => {
    expect(parseInviteLink('  hangout://room/room-1  ')).toEqual({ roomId: 'room-1' });
  });

  it('round-trips a built link', () => {
    const link = buildInviteLink('room-2000s-music-trivia', 'tobi');
    expect(parseInviteLink(link)).toEqual({ roomId: 'room-2000s-music-trivia', referrer: 'tobi' });
    expect(isInviteLink(link)).toBe(true);
    expect(isInviteLink('https://example.com')).toBe(false);
  });
});

describe('inviteMessage', () => {
  it('names the room and carries the link without promising a face', () => {
    const link = buildInviteLink('room-1');
    const message = inviteMessage('Hindi Chai Corner', link);
    expect(message).toContain('Hindi Chai Corner');
    expect(message).toContain(link);
    expect(message.toLowerCase()).toContain('no selfies');
  });
});

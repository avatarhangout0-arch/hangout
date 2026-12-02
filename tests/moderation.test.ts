import { describe, expect, it } from 'vitest';

import {
  addReport,
  blockUser,
  createReport,
  EMPTY_BLOCK_LIST,
  fileAppeal,
  filterBlocked,
  isBlocked,
  isUrgentReason,
  MAX_DETAIL_LENGTH,
  moderationQueue,
  REPORT_REASONS,
  reviewReport,
  shouldAutoHide,
  unblockUser,
  type Report,
} from '../src/domain/moderation';
import { ROOMS } from '../src/domain/rooms';

const base = { id: 'r1', reporterId: 'me', targetId: 'guest-ada', createdAt: 100 };

function makeReport(overrides: Partial<Report> = {}): Report {
  const result = createReport({ ...base, reason: 'harassment', ...overrides });
  if (!result.report) throw new Error('report not created');
  return { ...result.report, ...overrides };
}

describe('createReport', () => {
  it('creates an open report and trims the detail', () => {
    const result = createReport({ ...base, reason: 'threat', detail: '  said he would hurt me  ' });
    expect(result.ok).toBe(true);
    expect(result.report?.status).toBe('open');
    expect(result.report?.detail).toBe('said he would hurt me');
    expect(result.message).toMatch(/urgent/i);
  });

  it('rejects self reports, bad reasons and overlong details', () => {
    expect(createReport({ ...base, targetId: 'me', reason: 'spam' }).error).toBe('self-report');
    // @ts-expect-error deliberate invalid reason
    expect(createReport({ ...base, reason: 'because' }).error).toBe('unknown-reason');
    expect(createReport({ ...base, reason: 'other', detail: 'x'.repeat(MAX_DETAIL_LENGTH + 1) }).error).toBe(
      'detail-too-long',
    );
  });

  it('flags the urgent categories', () => {
    expect(isUrgentReason('threat')).toBe(true);
    expect(isUrgentReason('doxxing')).toBe(true);
    expect(isUrgentReason('minor-safety')).toBe(true);
    expect(isUrgentReason('spam')).toBe(false);
    expect(REPORT_REASONS.length).toBeGreaterThanOrEqual(6);
  });
});

describe('report queue', () => {
  it('deduplicates by id', () => {
    const report = makeReport();
    expect(addReport([report], report)).toHaveLength(1);
  });

  it('puts urgent reports first, then oldest', () => {
    const spam = makeReport({ id: 'a', reason: 'spam', createdAt: 10 });
    const threat = makeReport({ id: 'b', reason: 'threat', createdAt: 50 });
    const harassment = makeReport({ id: 'c', reason: 'harassment', createdAt: 20 });

    const queue = moderationQueue([spam, threat, harassment]);
    expect(queue.map((report) => report.id)).toEqual(['b', 'a', 'c']);
  });

  it('hides reviewed and dismissed reports', () => {
    const report = makeReport();
    const reviewed = reviewReport([report], report.id, 'reviewed', 'looked at it');
    expect(reviewed[0].status).toBe('reviewed');
    expect(moderationQueue(reviewed)).toHaveLength(0);
  });

  it('keeps appealed reports in the queue', () => {
    const actioned = reviewReport([makeReport()], 'r1', 'actioned');
    const appealed = fileAppeal(actioned, 'r1');
    expect(appealed.ok).toBe(true);
    expect(appealed.reports[0].status).toBe('appealed');
    expect(moderationQueue(appealed.reports)).toHaveLength(1);
  });
});

describe('appeals', () => {
  it('only allows appealing an actioned report, once', () => {
    const open = [makeReport()];
    expect(fileAppeal(open, 'r1').ok).toBe(false);

    const actioned = reviewReport(open, 'r1', 'actioned');
    expect(fileAppeal(actioned, 'r1').ok).toBe(true);
    expect(fileAppeal(actioned, 'missing').ok).toBe(false);

    const appealed = fileAppeal(actioned, 'r1').reports;
    expect(fileAppeal(appealed, 'r1').ok).toBe(false);
  });
});

describe('blocking', () => {
  it('blocks, deduplicates and unblocks', () => {
    const blocked = blockUser(EMPTY_BLOCK_LIST, 'guest-ada');
    expect(isBlocked(blocked, 'guest-ada')).toBe(true);
    expect(blockUser(blocked, 'guest-ada')).toBe(blocked);

    const cleared = unblockUser(blocked, 'guest-ada');
    expect(isBlocked(cleared, 'guest-ada')).toBe(false);
    expect(isBlocked(blocked, 'guest-sam')).toBe(false);
  });

  it('filters blocked hosts out of rooms', () => {
    const blocked = blockUser(EMPTY_BLOCK_LIST, ROOMS[0].host.id);
    const visible = filterBlocked(ROOMS, blocked, (room) => room.host.id);
    expect(visible).toHaveLength(ROOMS.length - 1);
    expect(visible.every((room) => room.host.id !== ROOMS[0].host.id)).toBe(true);
    expect(filterBlocked(ROOMS, EMPTY_BLOCK_LIST, (room) => room.host.id)).toHaveLength(ROOMS.length);
  });
});

describe('auto-hide threshold', () => {
  it('needs two distinct reporters', () => {
    const first = makeReport({ id: 'a', reporterId: 'me' });
    const second = makeReport({ id: 'b', reporterId: 'someone-else' });
    expect(shouldAutoHide([first])).toBe(false);
    expect(shouldAutoHide([first, second])).toBe(true);
    expect(shouldAutoHide([first, { ...second, reporterId: 'me' }])).toBe(false);
  });

  it('ignores already reviewed reports', () => {
    const first = makeReport({ id: 'a', reporterId: 'me' });
    const second = makeReport({ id: 'b', reporterId: 'them' });
    const reviewed = reviewReport([first, second], 'a', 'dismissed');
    expect(shouldAutoHide(reviewed)).toBe(false);
  });
});

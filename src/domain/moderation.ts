/**
 * Reporting, blocking and appeals.
 *
 * The classifier catches what it can see; this module is how a person fights
 * back. Reports are queued for a host or moderator, blocks are immediate and
 * client-side, and every automated action can be appealed once.
 */

export type ReportReason =
  | 'harassment'
  | 'hate'
  | 'threat'
  | 'doxxing'
  | 'spam'
  | 'minor-safety'
  | 'other';

export type ReportStatus = 'open' | 'reviewed' | 'actioned' | 'dismissed' | 'appealed' | 'upheld';

export interface Report {
  id: string;
  reporterId: string;
  targetId: string;
  reason: ReportReason;
  detail: string;
  createdAt: number;
  status: ReportStatus;
  reviewNote?: string;
}

export const REPORT_REASONS: { id: ReportReason; label: string; urgent?: boolean }[] = [
  { id: 'harassment', label: 'Harassment' },
  { id: 'hate', label: 'Hate speech' },
  { id: 'threat', label: 'Threat of violence', urgent: true },
  { id: 'doxxing', label: 'Shared my private info', urgent: true },
  { id: 'spam', label: 'Spam or scam' },
  { id: 'minor-safety', label: 'Someone may be under 18', urgent: true },
  { id: 'other', label: 'Something else' },
];

export const MAX_DETAIL_LENGTH = 300;
export const MIN_DETAIL_LENGTH = 0;

export interface CreateReportInput {
  id: string;
  reporterId: string;
  targetId: string;
  reason: ReportReason;
  detail?: string;
  createdAt: number;
}

export interface CreateReportResult {
  ok: boolean;
  report?: Report;
  error?: 'self-report' | 'unknown-reason' | 'detail-too-long';
  message: string;
}

export function isReportReason(value: string): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason.id === value);
}

export function isUrgentReason(reason: ReportReason): boolean {
  return REPORT_REASONS.some((entry) => entry.id === reason && entry.urgent);
}

export function createReport(input: CreateReportInput): CreateReportResult {
  if (input.reporterId === input.targetId) {
    return { ok: false, error: 'self-report', message: 'You cannot report yourself.' };
  }
  if (!isReportReason(input.reason)) {
    return { ok: false, error: 'unknown-reason', message: 'Pick a reason for the report.' };
  }
  const detail = (input.detail ?? '').trim();
  if (detail.length > MAX_DETAIL_LENGTH) {
    return { ok: false, error: 'detail-too-long', message: `Keep it under ${MAX_DETAIL_LENGTH} characters.` };
  }

  return {
    ok: true,
    message: isUrgentReason(input.reason)
      ? 'Reported. Urgent reports reach a moderator first.'
      : 'Reported. A moderator will review this.',
    report: {
      id: input.id,
      reporterId: input.reporterId,
      targetId: input.targetId,
      reason: input.reason,
      detail,
      createdAt: input.createdAt,
      status: 'open',
    },
  };
}

export function addReport(reports: Report[], report: Report): Report[] {
  if (reports.some((entry) => entry.id === report.id)) return reports;
  return [...reports, report];
}

/** Urgent reasons float to the top, then oldest first. */
export function moderationQueue(reports: Report[]): Report[] {
  return reports
    .filter((report) => report.status === 'open' || report.status === 'appealed')
    .sort((a, b) => {
      const urgency = Number(isUrgentReason(b.reason)) - Number(isUrgentReason(a.reason));
      return urgency || a.createdAt - b.createdAt;
    });
}

export type ReviewDecision = 'reviewed' | 'actioned' | 'dismissed';

export function reviewReport(
  reports: Report[],
  reportId: string,
  decision: ReviewDecision,
  note = '',
): Report[] {
  return reports.map((report) =>
    report.id === reportId && (report.status === 'open' || report.status === 'appealed')
      ? { ...report, status: decision, reviewNote: note }
      : report,
  );
}

/** One appeal per report, only against an automated or moderator action. */
export function fileAppeal(reports: Report[], reportId: string): { reports: Report[]; ok: boolean; message: string } {
  const report = reports.find((entry) => entry.id === reportId);
  if (!report) return { reports, ok: false, message: 'Report not found.' };
  if (report.status !== 'actioned') {
    return { reports, ok: false, message: 'Only an actioned report can be appealed.' };
  }
  return {
    reports: reports.map((entry) => (entry.id === reportId ? { ...entry, status: 'appealed' } : entry)),
    ok: true,
    message: 'Appeal filed. A second moderator will look at it.',
  };
}

export interface BlockList {
  ids: string[];
}

export const EMPTY_BLOCK_LIST: BlockList = { ids: [] };

export function blockUser(list: BlockList, userId: string): BlockList {
  if (list.ids.includes(userId)) return list;
  return { ids: [...list.ids, userId] };
}

export function unblockUser(list: BlockList, userId: string): BlockList {
  return { ids: list.ids.filter((id) => id !== userId) };
}

export function isBlocked(list: BlockList, userId: string): boolean {
  return list.ids.includes(userId);
}

/** Removes blocked people from any list of people or rooms they host. */
export function filterBlocked<T>(
  items: T[],
  list: BlockList,
  userIdOf: (item: T) => string,
): T[] {
  if (list.ids.length === 0) return items;
  return items.filter((item) => !isBlocked(list, userIdOf(item)));
}

/** Two open reports from different people about one target is enough to hide them. */
export function shouldAutoHide(targetReports: Report[]): boolean {
  const reporters = new Set(targetReports.filter((report) => report.status === 'open').map((report) => report.reporterId));
  return reporters.size >= 2;
}

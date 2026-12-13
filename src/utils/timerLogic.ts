import {
  DailyFocusSummary,
  FocusSession,
  FocusSessionStatus,
  HourlyBreakdown,
  HourSegment,
} from '../types/timer';
import { generateId, toPersianDigits } from './boardLogic';

export const SECONDS_PER_HOUR = 3600;
export const SECONDS_PER_DAY = 86400;

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDurationClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return toPersianDigits(`${hh}:${mm}:${ss}`);
}

export function formatDurationPersian(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  if (safe === 0) return '۰ دقیقه';

  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const parts: string[] = [];
  if (hours > 0) {
    parts.push(`${toPersianDigits(hours)} ساعت`);
  }
  if (minutes > 0) {
    parts.push(`${toPersianDigits(minutes)} دقیقه`);
  }
  if (seconds > 0) {
    parts.push(`${toPersianDigits(seconds)} ثانیه`);
  }

  return parts.join(' و ');
}

export function formatTimeOfDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return toPersianDigits(`${hh}:${mm}`);
}

let cachedPersianDateFormatter: Intl.DateTimeFormat | null = null;
function getPersianDateFormatter(): Intl.DateTimeFormat | null {
  if (cachedPersianDateFormatter) return cachedPersianDateFormatter;
  try {
    cachedPersianDateFormatter = new Intl.DateTimeFormat('fa-IR', {
      weekday: 'short',
      month: 'long',
      day: 'numeric',
    });
    return cachedPersianDateFormatter;
  } catch {
    return null;
  }
}

const PERSIAN_DATE_LABEL_CACHE = new Map<string, string>();
const DAY_BOUNDS_CACHE = new Map<string, { dayStartMs: number; dayEndMs: number }>();
const SESSION_RANGE_CACHE = new WeakMap<FocusSession, [number, number] | null>();

export function formatPersianDate(dateKey: string): string {
  const cached = PERSIAN_DATE_LABEL_CACHE.get(dateKey);
  if (cached !== undefined) return cached;

  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const formatter = getPersianDateFormatter();
  if (!formatter) return dateKey;
  try {
    const formatted = formatter.format(new Date(y, m - 1, d));
    if (PERSIAN_DATE_LABEL_CACHE.size >= 512) {
      PERSIAN_DATE_LABEL_CACHE.clear();
    }
    PERSIAN_DATE_LABEL_CACHE.set(dateKey, formatted);
    return formatted;
  } catch {
    return dateKey;
  }
}

export function clampTimeInputs(
  hours: number,
  minutes: number,
  seconds: number
): { hours: number; minutes: number; seconds: number; totalSeconds: number } {
  const h = Math.max(0, Math.min(23, Math.floor(Number.isFinite(hours) ? hours : 0)));
  const m = Math.max(0, Math.min(59, Math.floor(Number.isFinite(minutes) ? minutes : 0)));
  const s = Math.max(0, Math.min(59, Math.floor(Number.isFinite(seconds) ? seconds : 0)));
  return {
    hours: h,
    minutes: m,
    seconds: s,
    totalSeconds: h * 3600 + m * 60 + s,
  };
}

function mergeIntervals(intervals: [number, number][]): [number, number][] {
  if (intervals.length === 0) return [];
  if (intervals.length === 1) return [intervals[0]];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [[sorted[0][0], sorted[0][1]]];
  for (let i = 1; i < sorted.length; i++) {
    const start = sorted[i][0];
    const end = sorted[i][1];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      if (end > last[1]) last[1] = end;
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

function getDayBoundsMs(dateKey: string): { dayStartMs: number; dayEndMs: number } | null {
  const cached = DAY_BOUNDS_CACHE.get(dateKey);
  if (cached) return cached;

  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return null;
  const start = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime();
  const bounds = { dayStartMs: start, dayEndMs: end };
  if (DAY_BOUNDS_CACHE.size >= 512) {
    DAY_BOUNDS_CACHE.clear();
  }
  DAY_BOUNDS_CACHE.set(dateKey, bounds);
  return bounds;
}

function parseSessionRange(session: FocusSession): [number, number] | null {
  if (SESSION_RANGE_CACHE.has(session)) {
    return SESSION_RANGE_CACHE.get(session) ?? null;
  }
  const s = Date.parse(session.startTimeIso);
  const e = Date.parse(session.endTimeIso);
  const range: [number, number] | null =
    Number.isFinite(s) && Number.isFinite(e) && e > s ? [s, e] : null;
  SESSION_RANGE_CACHE.set(session, range);
  return range;
}

export function getSessionsIntersectingDay(
  sessions: FocusSession[],
  dateKey: string
): FocusSession[] {
  const bounds = getDayBoundsMs(dateKey);
  if (!bounds) return [];
  return sessions.filter((session) => {
    const range = parseSessionRange(session);
    if (!range) return false;
    return range[1] > bounds.dayStartMs && range[0] < bounds.dayEndMs;
  });
}

function computeHourlyBreakdownFromParsed(
  parsedRanges: [number, number][],
  dateKey: string,
  activeFocusedIntervals: [number, number][] = []
): HourlyBreakdown[] {
  const bounds = getDayBoundsMs(dateKey);
  if (!bounds) {
    return Array.from({ length: 24 }, (_, hour) => ({
      hour,
      focusedSeconds: 0,
      unfocusedSeconds: SECONDS_PER_HOUR,
      fillPercent: 0,
      segments: [],
    }));
  }

  const { dayStartMs, dayEndMs } = bounds;
  const dayIntervals: [number, number][] = [];

  for (let i = 0; i < parsedRanges.length; i++) {
    const [s, e] = parsedRanges[i];
    if (e <= dayStartMs || s >= dayEndMs) continue;
    dayIntervals.push([s > dayStartMs ? s : dayStartMs, e < dayEndMs ? e : dayEndMs]);
  }

  for (let i = 0; i < activeFocusedIntervals.length; i++) {
    const [s, e] = activeFocusedIntervals[i];
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    if (e <= dayStartMs || s >= dayEndMs) continue;
    dayIntervals.push([s > dayStartMs ? s : dayStartMs, e < dayEndMs ? e : dayEndMs]);
  }

  const mergedDay = mergeIntervals(dayIntervals);
  const result: HourlyBreakdown[] = new Array(24);
  let segIdx = 0;

  for (let hour = 0; hour < 24; hour++) {
    const hourStartMs = dayStartMs + hour * SECONDS_PER_HOUR * 1000;
    const hourEndMs = hourStartMs + SECONDS_PER_HOUR * 1000;

    while (segIdx < mergedDay.length && mergedDay[segIdx][1] <= hourStartMs) {
      segIdx++;
    }

    let focusedMs = 0;
    const segments: HourSegment[] = [];
    let scanIdx = segIdx;

    while (scanIdx < mergedDay.length && mergedDay[scanIdx][0] < hourEndMs) {
      const [segStart, segEnd] = mergedDay[scanIdx];
      const overlapStart = segStart > hourStartMs ? segStart : hourStartMs;
      const overlapEnd = segEnd < hourEndMs ? segEnd : hourEndMs;
      if (overlapEnd > overlapStart) {
        focusedMs += overlapEnd - overlapStart;
        segments.push({
          startMinute: (overlapStart - hourStartMs) / 60000,
          endMinute: (overlapEnd - hourStartMs) / 60000,
        });
      }
      scanIdx++;
    }

    const focusedSeconds = Math.min(SECONDS_PER_HOUR, Math.round(focusedMs / 1000));
    const unfocusedSeconds = Math.max(0, SECONDS_PER_HOUR - focusedSeconds);
    const fillPercent = Math.min(100, (focusedSeconds / SECONDS_PER_HOUR) * 100);

    result[hour] = {
      hour,
      focusedSeconds,
      unfocusedSeconds,
      fillPercent,
      segments,
    };
  }

  return result;
}

export function computeHourlyBreakdownForDay(
  sessions: FocusSession[],
  dateKey: string,
  activeFocusedIntervals: [number, number][] = []
): HourlyBreakdown[] {
  const parsedRanges: [number, number][] = [];
  for (let i = 0; i < sessions.length; i++) {
    const range = parseSessionRange(sessions[i]);
    if (range) parsedRanges.push(range);
  }
  return computeHourlyBreakdownFromParsed(parsedRanges, dateKey, activeFocusedIntervals);
}

export function getHourlyBreakdownForSummary(
  summary: DailyFocusSummary,
  sessions: FocusSession[],
  todayDateKey: string,
  activeFocusedIntervals: [number, number][] = []
): HourlyBreakdown[] {
  const daySessions = getSessionsIntersectingDay(sessions, summary.dateKey);
  const hasActiveOverlap =
    summary.dateKey === todayDateKey && activeFocusedIntervals.length > 0;
  if (daySessions.length > 0 || hasActiveOverlap) {
    return computeHourlyBreakdownForDay(
      daySessions,
      summary.dateKey,
      summary.dateKey === todayDateKey ? activeFocusedIntervals : []
    );
  }
  if (summary.hourlyBreakdown && summary.hourlyBreakdown.length === 24) {
    return summary.hourlyBreakdown;
  }
  return computeHourlyBreakdownFromParsed([], summary.dateKey, []);
}

function computeDailyFocusStatsFromParsed(
  parsedRanges: [number, number][],
  sessionCountForDay: number,
  dateKey: string,
  todayDateKey: string,
  nowMs: number,
  activeFocusedIntervals: [number, number][] = []
): DailyFocusSummary {
  const bounds = getDayBoundsMs(dateKey);
  if (!bounds) {
    return {
      dateKey,
      focusedSeconds: 0,
      unfocusedSeconds: 0,
      sessionCount: 0,
    };
  }

  const { dayStartMs, dayEndMs } = bounds;
  let referenceEndMs: number;
  if (dateKey < todayDateKey) {
    referenceEndMs = dayEndMs;
  } else if (dateKey > todayDateKey) {
    referenceEndMs = dayStartMs;
  } else {
    let maxSessionEndOnToday = dayStartMs;
    for (let i = 0; i < parsedRanges.length; i++) {
      const [s, e] = parsedRanges[i];
      if (e <= dayStartMs || s >= dayEndMs) continue;
      const clampedEnd = e < dayEndMs ? e : dayEndMs;
      if (clampedEnd > maxSessionEndOnToday) {
        maxSessionEndOnToday = clampedEnd;
      }
    }
    for (let i = 0; i < activeFocusedIntervals.length; i++) {
      const [s, e] = activeFocusedIntervals[i];
      if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
      if (e <= dayStartMs || s >= dayEndMs) continue;
      const clampedEnd = e < dayEndMs ? e : dayEndMs;
      if (clampedEnd > maxSessionEndOnToday) {
        maxSessionEndOnToday = clampedEnd;
      }
    }
    referenceEndMs = Math.min(
      dayEndMs,
      Math.max(dayStartMs, nowMs, maxSessionEndOnToday)
    );
  }

  const elapsedIntervals: [number, number][] = [];
  for (let i = 0; i < parsedRanges.length; i++) {
    const [s, e] = parsedRanges[i];
    if (e <= dayStartMs || s >= referenceEndMs) continue;
    elapsedIntervals.push([s > dayStartMs ? s : dayStartMs, e < referenceEndMs ? e : referenceEndMs]);
  }

  for (let i = 0; i < activeFocusedIntervals.length; i++) {
    const [s, e] = activeFocusedIntervals[i];
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    if (e <= dayStartMs || s >= referenceEndMs) continue;
    elapsedIntervals.push([s > dayStartMs ? s : dayStartMs, e < referenceEndMs ? e : referenceEndMs]);
  }

  const merged = mergeIntervals(elapsedIntervals);
  let focusedMs = 0;
  for (let i = 0; i < merged.length; i++) {
    focusedMs += merged[i][1] - merged[i][0];
  }

  const elapsedSecondsInDay = Math.max(
    0,
    Math.round((referenceEndMs - dayStartMs) / 1000)
  );
  const focusedSeconds = Math.min(elapsedSecondsInDay, Math.round(focusedMs / 1000));
  const unfocusedSeconds = Math.max(0, elapsedSecondsInDay - focusedSeconds);

  const hourlyBreakdown = computeHourlyBreakdownFromParsed(
    parsedRanges,
    dateKey,
    dateKey === todayDateKey ? activeFocusedIntervals : []
  );

  return {
    dateKey,
    focusedSeconds,
    unfocusedSeconds,
    sessionCount: sessionCountForDay,
    hourlyBreakdown,
  };
}

export function computeDailyFocusStats(
  sessions: FocusSession[],
  dateKey: string,
  todayDateKey: string,
  nowMs: number,
  activeFocusedIntervals: [number, number][] = []
): DailyFocusSummary {
  const bounds = getDayBoundsMs(dateKey);
  if (!bounds) {
    return {
      dateKey,
      focusedSeconds: 0,
      unfocusedSeconds: 0,
      sessionCount: 0,
    };
  }

  const parsedRanges: [number, number][] = [];
  let sessionCount = 0;
  for (let i = 0; i < sessions.length; i++) {
    const range = parseSessionRange(sessions[i]);
    if (!range) continue;
    parsedRanges.push(range);
    if (range[1] > bounds.dayStartMs && range[0] < bounds.dayEndMs) {
      sessionCount++;
    }
  }

  return computeDailyFocusStatsFromParsed(
    parsedRanges,
    sessionCount,
    dateKey,
    todayDateKey,
    nowMs,
    activeFocusedIntervals
  );
}

export function computeDailySummaries(
  sessions: FocusSession[],
  todayDateKey: string,
  nowMs: number = Date.now(),
  activeFocusedIntervals: [number, number][] = []
): DailyFocusSummary[] {
  const rangesByDay = new Map<string, [number, number][]>([[todayDateKey, []]]);

  for (let i = 0; i < sessions.length; i++) {
    const range = parseSessionRange(sessions[i]);
    if (!range) continue;

    const s = new Date(range[0]);
    const e = new Date(range[1]);
    // Subtract 1ms from end if exactly on midnight so 00:00:00.000 end doesn't count the next empty day
    const adjustedEnd = new Date(e.getTime() - 1);
    const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const lastDay = new Date(
      adjustedEnd.getFullYear(),
      adjustedEnd.getMonth(),
      adjustedEnd.getDate()
    );
    while (cursor <= lastDay) {
      const key = toLocalDateKey(cursor);
      let bucket = rangesByDay.get(key);
      if (!bucket) {
        bucket = [];
        rangesByDay.set(key, bucket);
      }
      bucket.push(range);
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const summaries: DailyFocusSummary[] = [];
  for (const [dateKey, dayRanges] of rangesByDay) {
    summaries.push(
      computeDailyFocusStatsFromParsed(
        dayRanges,
        dayRanges.length,
        dateKey,
        todayDateKey,
        nowMs,
        dateKey === todayDateKey ? activeFocusedIntervals : []
      )
    );
  }

  return summaries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export function computePastDailySummaries(
  sessions: FocusSession[],
  todayDateKey: string
): DailyFocusSummary[] {
  const rangesByDay = new Map<string, [number, number][]>();

  for (let i = 0; i < sessions.length; i++) {
    const range = parseSessionRange(sessions[i]);
    if (!range) continue;

    const s = new Date(range[0]);
    const e = new Date(range[1]);
    const adjustedEnd = new Date(e.getTime() - 1);
    const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const lastDay = new Date(
      adjustedEnd.getFullYear(),
      adjustedEnd.getMonth(),
      adjustedEnd.getDate()
    );
    while (cursor <= lastDay) {
      const key = toLocalDateKey(cursor);
      if (key !== todayDateKey) {
        let bucket = rangesByDay.get(key);
        if (!bucket) {
          bucket = [];
          rangesByDay.set(key, bucket);
        }
        bucket.push(range);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const summaries: DailyFocusSummary[] = [];
  for (const [dateKey, dayRanges] of rangesByDay) {
    summaries.push(
      computeDailyFocusStatsFromParsed(
        dayRanges,
        dayRanges.length,
        dateKey,
        todayDateKey,
        0,
        []
      )
    );
  }

  return summaries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export function recordFocusSession(
  sessions: FocusSession[],
  params: {
    startedAtMs: number;
    endedAtMs: number;
    plannedSeconds: number;
    status: FocusSessionStatus;
    label?: string;
  }
): FocusSession[] {
  const elapsedSeconds = Math.max(1, Math.round((params.endedAtMs - params.startedAtMs) / 1000));
  const startDate = new Date(params.startedAtMs);
  const endDate = new Date(params.endedAtMs);

  const newSession: FocusSession = {
    id: generateId('focus'),
    dateKey: toLocalDateKey(startDate),
    startTimeIso: startDate.toISOString(),
    endTimeIso: endDate.toISOString(),
    durationSeconds: elapsedSeconds,
    plannedSeconds: Math.max(1, params.plannedSeconds),
    status: params.status,
    label: params.label?.trim() || undefined,
  };

  return [newSession, ...sessions];
}

export function deleteFocusSession(sessions: FocusSession[], sessionId: string): FocusSession[] {
  return sessions.filter((s) => s.id !== sessionId);
}

export function addManualFocusRange(
  sessions: FocusSession[],
  params: {
    dateKey: string;
    startHour: number;
    startMinute: number;
    endHour: number;
    endMinute: number;
    label?: string;
  }
): { sessions: FocusSession[]; error?: string } {
  const [y, m, d] = params.dateKey.split('-').map(Number);
  if (!y || !m || !d) {
    return { sessions, error: 'تاریخ انتخاب‌شده معتبر نیست.' };
  }

  const startHour = Number.isFinite(params.startHour) ? Math.floor(params.startHour) : -1;
  const startMinute = Number.isFinite(params.startMinute) ? Math.floor(params.startMinute) : -1;
  const endHour = Number.isFinite(params.endHour) ? Math.floor(params.endHour) : -1;
  const endMinute = Number.isFinite(params.endMinute) ? Math.floor(params.endMinute) : -1;

  if (startHour < 0 || startHour > 23 || startMinute < 0 || startMinute > 59) {
    return { sessions, error: 'ساعت شروع باید بین ۰۰:۰۰ تا ۲۳:۵۹ باشد.' };
  }
  if (endHour < 0 || endHour > 24 || endMinute < 0 || endMinute > 59) {
    return { sessions, error: 'ساعت پایان باید بین ۰۰:۰۱ تا ۲۴:۰۰ باشد.' };
  }
  if (endHour === 24 && endMinute !== 0) {
    return { sessions, error: 'ساعت پایان نمی‌تواند از ۲۴:۰۰ بیشتر باشد.' };
  }

  const startTotalMinutes = startHour * 60 + startMinute;
  const endTotalMinutes = endHour * 60 + endMinute;
  if (endTotalMinutes <= startTotalMinutes) {
    return { sessions, error: 'ساعت پایان باید بعد از ساعت شروع باشد.' };
  }

  const startedAtMs = new Date(y, m - 1, d, startHour, startMinute, 0, 0).getTime();
  const endedAtMs = new Date(y, m - 1, d, endHour, endMinute, 0, 0).getTime();
  const plannedSeconds = (endTotalMinutes - startTotalMinutes) * 60;

  return {
    sessions: recordFocusSession(sessions, {
      startedAtMs,
      endedAtMs,
      plannedSeconds,
      status: 'completed',
      label: params.label,
    }),
  };
}

export function deleteSessionsForDay(
  sessions: FocusSession[],
  dateKey: string
): FocusSession[] {
  const bounds = getDayBoundsMs(dateKey);
  if (!bounds) return sessions;
  const { dayStartMs, dayEndMs } = bounds;

  const next: FocusSession[] = [];
  for (let i = 0; i < sessions.length; i++) {
    const session = sessions[i];
    const range = parseSessionRange(session);
    if (!range) {
      if (session.dateKey !== dateKey) next.push(session);
      continue;
    }

    const [s, e] = range;
    // Entirely outside deleted day
    if (e <= dayStartMs || s >= dayEndMs) {
      next.push(session);
      continue;
    }

    // Preserve any portion before the deleted day
    if (s < dayStartMs) {
      const clippedEnd = dayStartMs;
      next.push({
        ...session,
        id: e > dayEndMs ? `${session.id}_pre` : session.id,
        endTimeIso: new Date(clippedEnd).toISOString(),
        durationSeconds: Math.max(1, Math.round((clippedEnd - s) / 1000)),
      });
    }

    // Preserve any portion after the deleted day
    if (e > dayEndMs) {
      const clippedStart = dayEndMs;
      next.push({
        ...session,
        id: s < dayStartMs ? `${session.id}_post` : session.id,
        dateKey: toLocalDateKey(new Date(clippedStart)),
        startTimeIso: new Date(clippedStart).toISOString(),
        durationSeconds: Math.max(1, Math.round((e - clippedStart) / 1000)),
      });
    }
  }

  return next;
}

export function reconcileDailySummaries(
  existingSummaries: DailyFocusSummary[],
  sessions: FocusSession[],
  todayDateKey: string,
  nowMs: number,
  activeFocusedIntervals: [number, number][] = [],
  dismissedDateKeys: readonly string[] = []
): DailyFocusSummary[] {
  const dismissedSet = new Set(dismissedDateKeys);
  const existingByDate = new Map<string, DailyFocusSummary>();
  const dateKeys = new Set<string>();

  for (let i = 0; i < existingSummaries.length; i++) {
    const entry = existingSummaries[i];
    if (!dismissedSet.has(entry.dateKey)) {
      dateKeys.add(entry.dateKey);
      existingByDate.set(entry.dateKey, entry);
    }
  }

  if (!dismissedSet.has(todayDateKey)) {
    dateKeys.add(todayDateKey);
  }

  const rangesByDay = new Map<string, [number, number][]>();

  for (let i = 0; i < sessions.length; i++) {
    const range = parseSessionRange(sessions[i]);
    if (!range) continue;

    const s = new Date(range[0]);
    const e = new Date(range[1]);
    const adjustedEnd = new Date(e.getTime() - 1);
    const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const lastDay = new Date(
      adjustedEnd.getFullYear(),
      adjustedEnd.getMonth(),
      adjustedEnd.getDate()
    );
    while (cursor <= lastDay) {
      const key = toLocalDateKey(cursor);
      dateKeys.add(key);
      let bucket = rangesByDay.get(key);
      if (!bucket) {
        bucket = [];
        rangesByDay.set(key, bucket);
      }
      bucket.push(range);
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const summaries: DailyFocusSummary[] = [];
  for (const dateKey of dateKeys) {
    const dayRanges = rangesByDay.get(dateKey) ?? [];
    const count = dayRanges.length;
    const existing = existingByDate.get(dateKey);

    if (count === 0 && dateKey !== todayDateKey && existing) {
      summaries.push({
        dateKey: existing.dateKey,
        focusedSeconds: existing.focusedSeconds,
        unfocusedSeconds: existing.unfocusedSeconds,
        sessionCount: existing.sessionCount,
        hourlyBreakdown:
          existing.hourlyBreakdown && existing.hourlyBreakdown.length === 24
            ? existing.hourlyBreakdown
            : computeHourlyBreakdownFromParsed([], dateKey, []),
      });
      continue;
    }

    summaries.push(
      computeDailyFocusStatsFromParsed(
        dayRanges,
        count,
        dateKey,
        todayDateKey,
        nowMs,
        dateKey === todayDateKey ? activeFocusedIntervals : []
      )
    );
  }

  return summaries.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

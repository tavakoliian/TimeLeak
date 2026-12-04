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
  if (hours === 0 && minutes === 0 && seconds > 0) {
    parts.push(`${toPersianDigits(seconds)} ثانیه`);
  } else if (hours === 0 && seconds > 0 && minutes < 5) {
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

export function formatPersianDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  try {
    const date = new Date(y, m - 1, d);
    return new Intl.DateTimeFormat('fa-IR', {
      weekday: 'short',
      month: 'long',
      day: 'numeric',
    }).format(date);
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
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const [start, end] = sorted[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

function getDayBoundsMs(dateKey: string): { dayStartMs: number; dayEndMs: number } | null {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return null;
  const start = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  const end = new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime();
  return { dayStartMs: start, dayEndMs: end };
}

export function getSessionsIntersectingDay(
  sessions: FocusSession[],
  dateKey: string
): FocusSession[] {
  const bounds = getDayBoundsMs(dateKey);
  if (!bounds) return [];
  return sessions.filter((session) => {
    const s = new Date(session.startTimeIso).getTime();
    const e = new Date(session.endTimeIso).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return false;
    return e > bounds.dayStartMs && s < bounds.dayEndMs;
  });
}

export function computeHourlyBreakdownForDay(
  sessions: FocusSession[],
  dateKey: string,
  activeFocusedIntervals: [number, number][] = []
): HourlyBreakdown[] {
  const bounds = getDayBoundsMs(dateKey);
  const emptyDay: HourlyBreakdown[] = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    focusedSeconds: 0,
    unfocusedSeconds: SECONDS_PER_HOUR,
    fillPercent: 0,
    segments: [],
  }));

  if (!bounds) return emptyDay;

  const { dayStartMs, dayEndMs } = bounds;
  const dayIntervals: [number, number][] = [];

  for (const session of sessions) {
    const s = new Date(session.startTimeIso).getTime();
    const e = new Date(session.endTimeIso).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    if (e <= dayStartMs || s >= dayEndMs) continue;
    dayIntervals.push([Math.max(s, dayStartMs), Math.min(e, dayEndMs)]);
  }

  for (const [s, e] of activeFocusedIntervals) {
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    if (e <= dayStartMs || s >= dayEndMs) continue;
    dayIntervals.push([Math.max(s, dayStartMs), Math.min(e, dayEndMs)]);
  }

  const mergedDay = mergeIntervals(dayIntervals);

  return emptyDay.map((entry) => {
    const hourStartMs = dayStartMs + entry.hour * SECONDS_PER_HOUR * 1000;
    const hourEndMs = hourStartMs + SECONDS_PER_HOUR * 1000;
    let focusedMs = 0;
    const segments: HourSegment[] = [];

    for (const [segStart, segEnd] of mergedDay) {
      const overlapStart = Math.max(segStart, hourStartMs);
      const overlapEnd = Math.min(segEnd, hourEndMs);
      if (overlapEnd > overlapStart) {
        focusedMs += overlapEnd - overlapStart;
        segments.push({
          startMinute: (overlapStart - hourStartMs) / 60000,
          endMinute: (overlapEnd - hourStartMs) / 60000,
        });
      }
    }

    const focusedSeconds = Math.min(SECONDS_PER_HOUR, Math.round(focusedMs / 1000));
    const unfocusedSeconds = Math.max(0, SECONDS_PER_HOUR - focusedSeconds);
    const fillPercent = Math.min(100, (focusedSeconds / SECONDS_PER_HOUR) * 100);

    return {
      hour: entry.hour,
      focusedSeconds,
      unfocusedSeconds,
      fillPercent,
      segments,
    };
  });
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

  const { dayStartMs, dayEndMs } = bounds;
  let referenceEndMs: number;
  if (dateKey < todayDateKey) {
    referenceEndMs = dayEndMs;
  } else if (dateKey > todayDateKey) {
    referenceEndMs = dayStartMs;
  } else {
    referenceEndMs = Math.min(dayEndMs, Math.max(dayStartMs, nowMs));
  }

  const elapsedIntervals: [number, number][] = [];
  for (const session of sessions) {
    const s = new Date(session.startTimeIso).getTime();
    const e = new Date(session.endTimeIso).getTime();
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    if (e <= dayStartMs || s >= referenceEndMs) continue;
    elapsedIntervals.push([Math.max(s, dayStartMs), Math.min(e, referenceEndMs)]);
  }

  for (const [s, e] of activeFocusedIntervals) {
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) continue;
    if (e <= dayStartMs || s >= referenceEndMs) continue;
    elapsedIntervals.push([Math.max(s, dayStartMs), Math.min(e, referenceEndMs)]);
  }

  const merged = mergeIntervals(elapsedIntervals);
  let focusedMs = 0;
  for (const [s, e] of merged) {
    focusedMs += e - s;
  }

  const elapsedSecondsInDay = Math.max(
    0,
    Math.round((referenceEndMs - dayStartMs) / 1000)
  );
  const focusedSeconds = Math.min(elapsedSecondsInDay, Math.round(focusedMs / 1000));
  const unfocusedSeconds = Math.max(0, elapsedSecondsInDay - focusedSeconds);
  const sessionCount = getSessionsIntersectingDay(sessions, dateKey).length;

  return {
    dateKey,
    focusedSeconds,
    unfocusedSeconds,
    sessionCount,
  };
}

export function computeDailySummaries(
  sessions: FocusSession[],
  todayDateKey: string,
  nowMs: number = Date.now(),
  activeFocusedIntervals: [number, number][] = []
): DailyFocusSummary[] {
  const dateKeys = new Set<string>([todayDateKey]);

  for (const session of sessions) {
    const s = new Date(session.startTimeIso);
    const e = new Date(session.endTimeIso);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) continue;

    // Walk calendar days touched by this session
    const cursor = new Date(s.getFullYear(), s.getMonth(), s.getDate());
    const lastDay = new Date(e.getFullYear(), e.getMonth(), e.getDate());
    while (cursor <= lastDay) {
      dateKeys.add(toLocalDateKey(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  const summaries: DailyFocusSummary[] = [];

  for (const dateKey of dateKeys) {
    summaries.push(
      computeDailyFocusStats(
        sessions,
        dateKey,
        todayDateKey,
        nowMs,
        activeFocusedIntervals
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

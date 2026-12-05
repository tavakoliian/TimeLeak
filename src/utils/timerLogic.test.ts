import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addManualFocusRange,
  clampTimeInputs,
  computeDailyFocusStats,
  computeDailySummaries,
  computeHourlyBreakdownForDay,
  computePastDailySummaries,
  deleteSessionsForDay,
  formatDurationClock,
  formatDurationPersian,
  getHourlyBreakdownForSummary,
  reconcileDailySummaries,
  recordFocusSession,
  SECONDS_PER_DAY,
  toLocalDateKey,
} from './timerLogic';

test('clampTimeInputs bounds hours, minutes, seconds and computes totalSeconds', () => {
  assert.deepEqual(clampTimeInputs(1, 5, 0), {
    hours: 1,
    minutes: 5,
    seconds: 0,
    totalSeconds: 3900,
  });
  assert.deepEqual(clampTimeInputs(30, 90, -5), {
    hours: 23,
    minutes: 59,
    seconds: 0,
    totalSeconds: 23 * 3600 + 59 * 60,
  });
});

test('formatDurationClock and formatDurationPersian render Persian digits accurately', () => {
  assert.equal(formatDurationClock(3905), '۰۱:۰۵:۰۵');
  assert.equal(formatDurationPersian(3900), '۱ ساعت و ۵ دقیقه');
  assert.equal(formatDurationPersian(3615), '۱ ساعت و ۱۵ ثانیه');
  assert.equal(formatDurationPersian(630), '۱۰ دقیقه و ۳۰ ثانیه');
  assert.equal(formatDurationPersian(1800), '۳۰ دقیقه');
  assert.equal(formatDurationPersian(45), '۴۵ ثانیه');
});

test('computeHourlyBreakdownForDay handles 07:30 to 09:15 partial and full hour fills accurately', () => {
  const start = new Date(2026, 11, 4, 7, 30, 0, 0).getTime();
  const end = new Date(2026, 11, 4, 9, 15, 0, 0).getTime();
  const dateKey = toLocalDateKey(new Date(start));

  const sessions = recordFocusSession([], {
    startedAtMs: start,
    endedAtMs: end,
    plannedSeconds: 6300,
    status: 'completed',
  });

  const breakdown = computeHourlyBreakdownForDay(sessions, dateKey);
  assert.equal(breakdown.length, 24);

  assert.equal(breakdown[7].focusedSeconds, 1800);
  assert.equal(breakdown[7].fillPercent, 50);
  assert.deepEqual(breakdown[7].segments, [{ startMinute: 30, endMinute: 60 }]);

  assert.equal(breakdown[8].focusedSeconds, 3600);
  assert.equal(breakdown[8].fillPercent, 100);
  assert.deepEqual(breakdown[8].segments, [{ startMinute: 0, endMinute: 60 }]);

  assert.equal(breakdown[9].focusedSeconds, 900);
  assert.equal(breakdown[9].fillPercent, 25);
  assert.deepEqual(breakdown[9].segments, [{ startMinute: 0, endMinute: 15 }]);

  assert.equal(breakdown[10].focusedSeconds, 0);
  assert.equal(breakdown[10].fillPercent, 0);
});

test('computeDailyFocusStats calculates dynamic unfocused time from midnight + breaks accurately', () => {
  const dayKey = '2026-12-04';
  // 1. At 07:00 AM when user starts for the first time: 7h elapsed, 0 focused -> 7h unfocused
  const at0700 = new Date(2026, 11, 4, 7, 0, 0, 0).getTime();
  const statsStart = computeDailyFocusStats([], dayKey, dayKey, at0700);
  assert.equal(statsStart.focusedSeconds, 0);
  assert.equal(statsStart.unfocusedSeconds, 7 * 3600);

  // 2. Focus 1h 5m (07:00 -> 08:05): focused = 3900s, unfocused stays 7h (25200s)
  const at0805 = new Date(2026, 11, 4, 8, 5, 0, 0).getTime();
  const sessions = recordFocusSession([], {
    startedAtMs: at0700,
    endedAtMs: at0805,
    plannedSeconds: 3900,
    status: 'completed',
  });
  const statsAfterFirst = computeDailyFocusStats(sessions, dayKey, dayKey, at0805);
  assert.equal(statsAfterFirst.focusedSeconds, 3900);
  assert.equal(statsAfterFirst.unfocusedSeconds, 7 * 3600);

  // 3. Take a 10-minute break (08:05 -> 08:15) and start again -> 10m added to 7h unfocused!
  const at0815 = new Date(2026, 11, 4, 8, 15, 0, 0).getTime();
  const statsAfterBreak = computeDailyFocusStats(sessions, dayKey, dayKey, at0815);
  assert.equal(statsAfterBreak.focusedSeconds, 3900);
  assert.equal(statsAfterBreak.unfocusedSeconds, 7 * 3600 + 10 * 60);

  // 4. While focusing 08:15 -> 08:30, live active interval freezes unfocused at 7h 10m
  const at0830 = new Date(2026, 11, 4, 8, 30, 0, 0).getTime();
  const statsMidSecond = computeDailyFocusStats(
    sessions,
    dayKey,
    dayKey,
    at0830,
    [[at0815, at0830]]
  );
  assert.equal(statsMidSecond.focusedSeconds, 3900 + 15 * 60);
  assert.equal(statsMidSecond.unfocusedSeconds, 7 * 3600 + 10 * 60);
});

test('computeDailySummaries calculates focused and unfocused seconds across days including midnight crossing', () => {
  const start = new Date(2026, 11, 4, 23, 30, 0, 0).getTime();
  const end = new Date(2026, 11, 5, 0, 30, 0, 0).getTime();
  const day1 = '2026-12-04';
  const day2 = '2026-12-05';
  const nowOnDay2 = new Date(2026, 11, 5, 1, 0, 0, 0).getTime(); // 01:00 AM on day 2

  const sessions = recordFocusSession([], {
    startedAtMs: start,
    endedAtMs: end,
    plannedSeconds: 3600,
    status: 'completed',
  });

  const summaries = computeDailySummaries(sessions, day2, nowOnDay2);
  const sum1 = summaries.find((s) => s.dateKey === day1)!;
  const sum2 = summaries.find((s) => s.dateKey === day2)!;

  // Past day 1 uses full 24h day
  assert.equal(sum1.focusedSeconds, 1800);
  assert.equal(sum1.unfocusedSeconds, SECONDS_PER_DAY - 1800);

  // Today (day 2 at 01:00 AM) elapsed = 3600s, focused = 1800s -> unfocused = 1800s
  assert.equal(sum2.focusedSeconds, 1800);
  assert.equal(sum2.unfocusedSeconds, 1800);
});

test('computePastDailySummaries excludes today and accurately handles sessions ending at exact midnight', () => {
  const day1 = '2026-12-04';
  const day2 = '2026-12-05';
  const start = new Date(2026, 11, 4, 22, 0, 0, 0).getTime();
  const midnightEnd = new Date(2026, 11, 5, 0, 0, 0, 0).getTime();

  const sessions = recordFocusSession([], {
    startedAtMs: start,
    endedAtMs: midnightEnd,
    plannedSeconds: 7200,
    status: 'completed',
  });

  const pastOnly = computePastDailySummaries(sessions, day2);
  assert.equal(pastOnly.length, 1);
  assert.equal(pastOnly[0].dateKey, day1);
  assert.equal(pastOnly[0].focusedSeconds, 7200);
  assert.equal(pastOnly[0].unfocusedSeconds, SECONDS_PER_DAY - 7200);
  assert.equal(pastOnly[0].sessionCount, 1);
});

test('addManualFocusRange validates bounds, fills chart, and updates daily summaries', () => {
  const invalid = addManualFocusRange([], {
    dateKey: '2026-12-05',
    startHour: 10,
    startMinute: 0,
    endHour: 9,
    endMinute: 30,
  });
  assert.ok(invalid.error);
  assert.equal(invalid.sessions.length, 0);

  const valid = addManualFocusRange([], {
    dateKey: '2026-12-05',
    startHour: 14,
    startMinute: 30,
    endHour: 16,
    endMinute: 0,
  });
  assert.equal(valid.error, undefined);
  assert.equal(valid.sessions.length, 1);

  const breakdown = computeHourlyBreakdownForDay(valid.sessions, '2026-12-05');
  assert.equal(breakdown[14].focusedSeconds, 1800);
  assert.equal(breakdown[15].focusedSeconds, 3600);

  // Even if current clock is 10:00 AM, manually logging 14:30-16:00 updates daily focused & unfocused accurately
  const at1000 = new Date(2026, 11, 5, 10, 0, 0, 0).getTime();
  const summaries = reconcileDailySummaries([], valid.sessions, '2026-12-05', at1000);
  assert.equal(summaries.length, 1);
  assert.equal(summaries[0].sessionCount, 1);
  assert.equal(summaries[0].focusedSeconds, 5400);
  assert.equal(summaries[0].unfocusedSeconds, 16 * 3600 - 5400);
});

test('reconcileDailySummaries keeps persisted past days and deleteSessionsForDay removes a day cleanly', () => {
  const persistedPast = [
    {
      dateKey: '2026-12-03',
      sessionCount: 0,
      focusedSeconds: 0,
      unfocusedSeconds: SECONDS_PER_DAY,
    },
  ];
  const withDec4 = addManualFocusRange([], {
    dateKey: '2026-12-04',
    startHour: 8,
    startMinute: 0,
    endHour: 10,
    endMinute: 0,
  }).sessions;

  const at1200Dec5 = new Date(2026, 11, 5, 12, 0, 0, 0).getTime();
  const reconciled = reconcileDailySummaries(persistedPast, withDec4, '2026-12-05', at1200Dec5);
  assert.deepEqual(
    reconciled.map((d) => d.dateKey),
    ['2026-12-05', '2026-12-04', '2026-12-03']
  );
  assert.equal(reconciled[1].focusedSeconds, 7200);

  // Delete 2026-12-04
  const afterDeleteSessions = deleteSessionsForDay(withDec4, '2026-12-04');
  assert.equal(afterDeleteSessions.length, 0);
  const afterDeleteSummaries = reconcileDailySummaries(
    reconciled.filter((d) => d.dateKey !== '2026-12-04'),
    afterDeleteSessions,
    '2026-12-05',
    at1200Dec5
  );
  assert.deepEqual(
    afterDeleteSummaries.map((d) => d.dateKey),
    ['2026-12-05', '2026-12-03']
  );
});

test('reconcileDailySummaries stores 24h hourlyBreakdown and getHourlyBreakdownForSummary preserves stored charts', () => {
  const withDec4 = addManualFocusRange([], {
    dateKey: '2026-12-04',
    startHour: 9,
    startMinute: 0,
    endHour: 10,
    endMinute: 30,
  }).sessions;

  const at1200Dec5 = new Date(2026, 11, 5, 12, 0, 0, 0).getTime();
  const summaries = reconcileDailySummaries([], withDec4, '2026-12-05', at1200Dec5);
  const dec4 = summaries.find((d) => d.dateKey === '2026-12-04');
  assert.ok(dec4?.hourlyBreakdown);
  assert.equal(dec4.hourlyBreakdown.length, 24);
  assert.equal(dec4.hourlyBreakdown[9].focusedSeconds, 3600);
  assert.equal(dec4.hourlyBreakdown[10].focusedSeconds, 1800);

  // Even when querying with no raw sessions array, getHourlyBreakdownForSummary uses persisted hourlyBreakdown
  const reconciledFromSummaryOnly = reconcileDailySummaries(
    [dec4],
    [],
    '2026-12-05',
    at1200Dec5
  );
  const dec4Preserved = reconciledFromSummaryOnly.find((d) => d.dateKey === '2026-12-04')!;
  const resolved = getHourlyBreakdownForSummary(dec4Preserved, [], '2026-12-05');
  assert.equal(resolved[9].focusedSeconds, 3600);
  assert.equal(resolved[10].focusedSeconds, 1800);
});

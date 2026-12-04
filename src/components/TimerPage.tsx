import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import { DailyFocusSummary, FocusSession, HourlyBreakdown } from '../types/timer';
import { toPersianDigits } from '../utils/boardLogic';
import {
  clampTimeInputs,
  computeDailyFocusStats,
  computeHourlyBreakdownForDay,
  computePastDailySummaries,
  formatDurationClock,
  formatDurationPersian,
  formatPersianDate,
  formatTimeOfDay,
  getSessionsIntersectingDay,
  toLocalDateKey,
} from '../utils/timerLogic';

const PERSIAN_HOUR_SHORT = Array.from({ length: 24 }, (_, h) => toPersianDigits(h));
const PERSIAN_HOUR_PADDED = Array.from({ length: 25 }, (_, h) =>
  toPersianDigits(String(h).padStart(2, '0'))
);

export interface ActiveTimerState {
  status: 'idle' | 'running' | 'paused';
  inputHours: number;
  inputMinutes: number;
  inputSeconds: number;
  plannedSeconds: number;
  remainingSeconds: number;
  startedAtMs: number | null;
  accumulatedFocusedMs: number;
  lastResumeMs: number | null;
  focusedSegments: [number, number][];
  currentSegmentStartMs: number | null;
  label: string;
}

interface TimelineBlock {
  id: string;
  leftPct: number;
  widthPct: number;
  startLabel: string;
  endLabel: string;
  durationLabel: string;
  isLive: boolean;
}

interface RecordedSessionsSectionProps {
  selectedDateKey: string;
  todayKey: string;
  daySessions: FocusSession[];
  focusedSeconds: number;
  unfocusedSeconds: number;
  onDeleteSession: (sessionId: string) => void;
}

const RecordedSessionsSection = memo(function RecordedSessionsSection({
  selectedDateKey,
  todayKey,
  daySessions,
  focusedSeconds,
  unfocusedSeconds,
  onDeleteSession,
}: RecordedSessionsSectionProps) {
  return (
    <section
      aria-label="جدول زمان‌های تمرکز ثبت‌شده"
      className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col"
    >
      <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900">جدول تمرکز ثبت‌شده</h2>
          <p className="text-[11px] text-slate-500">{formatPersianDate(selectedDateKey)}</p>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {toPersianDigits(daySessions.length)} نشست
        </span>
      </div>

      {/* Daily Focused vs Unfocused Summary */}
      <div className="grid grid-cols-2 divide-x divide-x-reverse divide-slate-100 border-b border-slate-100 bg-slate-50/50">
        <div className="p-3.5">
          <span className="block text-[11px] text-slate-500 mb-0.5">متمرکز (کارکرده)</span>
          <span
            data-testid="daily-focused-total"
            className="text-sm font-bold text-emerald-700 tabular-nums"
          >
            {formatDurationPersian(focusedSeconds)}
          </span>
        </div>
        <div className="p-3.5">
          <span className="block text-[11px] text-slate-500 mb-0.5">
            {selectedDateKey === todayKey
              ? 'غیرمتمرکز (امروز تا الان)'
              : 'غیرمتمرکز (کل روز)'}
          </span>
          <span
            data-testid="daily-unfocused-total"
            className="text-sm font-bold text-slate-700 tabular-nums"
          >
            {formatDurationPersian(unfocusedSeconds)}
          </span>
        </div>
      </div>

      {/* Sessions List Table */}
      <div className="max-h-[260px] overflow-y-auto board-scroll">
        {daySessions.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-400">
            برای این روز هنوز زمانی ثبت نشده است. تایمر را شروع و متوقف کنید تا اینجا ذخیره شود.
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-100 sticky top-0">
              <tr>
                <th className="py-2 px-3 font-medium">شروع</th>
                <th className="py-2 px-3 font-medium">پایان</th>
                <th className="py-2 px-3 font-medium">مدت تمرکز</th>
                <th className="py-2 px-3 font-medium">وضعیت</th>
                <th className="py-2 px-2 font-medium w-8"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {daySessions.map((session) => (
                <tr key={session.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 font-medium text-slate-700">
                    {formatTimeOfDay(session.startTimeIso)}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-slate-700">
                    {formatTimeOfDay(session.endTimeIso)}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-emerald-700">
                    {formatDurationPersian(session.durationSeconds)}
                  </td>
                  <td className="py-2.5 px-3 text-[11px] text-slate-500">
                    {session.status === 'completed' ? 'تکمیل‌شده' : 'توقف دستی'}
                  </td>
                  <td className="py-2 px-2">
                    <button
                      type="button"
                      onClick={() => onDeleteSession(session.id)}
                      aria-label={`حذف رکورد ${formatTimeOfDay(session.startTimeIso)}`}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
});

interface HourlyChartSectionProps {
  hourlyBreakdown: HourlyBreakdown[];
  exactTimelineBlocks: TimelineBlock[];
}

const HourlyChartSection = memo(function HourlyChartSection({
  hourlyBreakdown,
  exactTimelineBlocks,
}: HourlyChartSectionProps) {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const inspectedHourData = hoveredHour !== null ? hourlyBreakdown[hoveredHour] : null;

  return (
    <section
      aria-label="نمودار ساعتی تمرکز از ۱۲ شب تا ۱۲ شب فردا"
      className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            نمودار ساعتی تمرکز (۱۲ شب تا ۱۲ شب فردا)
          </h2>
          <p className="text-xs text-slate-500">
            میزان پر شدن هر ساعت نشان‌دهنده دقایق تمرکز شما در آن بازه ساعتی است.
          </p>
        </div>

        <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-1.5 tabular-nums">
          {inspectedHourData ? (
            <span>
              ساعت {PERSIAN_HOUR_PADDED[inspectedHourData.hour]} تا{' '}
              {PERSIAN_HOUR_PADDED[inspectedHourData.hour + 1]}:{' '}
              <strong className="text-emerald-700">
                {formatDurationPersian(inspectedHourData.focusedSeconds)} متمرکز
              </strong>{' '}
              · {formatDurationPersian(inspectedHourData.unfocusedSeconds)} غیرمتمرکز
            </span>
          ) : (
            <span>برای مشاهده جزئیات دقیق، نشانگر را روی هر ساعت ببرید</span>
          )}
        </div>
      </div>

      {/* 24-Hour Column Chart (chronological 00 -> 23 -> 24) */}
      <div className="overflow-x-auto pb-2" dir="ltr">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1.5 items-end h-44 pt-2 px-1 border-b border-slate-200">
            {hourlyBreakdown.map((item) => {
              const hasFocus = item.focusedSeconds > 0;
              const visualHeight = hasFocus ? Math.max(6, item.fillPercent) : 0;

              return (
                <button
                  key={item.hour}
                  type="button"
                  onMouseEnter={() => setHoveredHour(item.hour)}
                  onFocus={() => setHoveredHour(item.hour)}
                  onMouseLeave={() => setHoveredHour(null)}
                  data-testid={`hour-bar-${item.hour}`}
                  aria-label={`ساعت ${PERSIAN_HOUR_SHORT[item.hour]}: ${formatDurationPersian(item.focusedSeconds)} متمرکز`}
                  className="group h-full flex flex-col justify-end items-center focus:outline-none"
                >
                  <div className="w-full h-36 bg-slate-100 rounded-md border border-slate-200/70 relative overflow-hidden flex items-end group-hover:border-emerald-400 transition-colors">
                    {hasFocus && (
                      <div
                        data-testid={`hour-fill-${item.hour}`}
                        className="w-full bg-emerald-600 group-hover:bg-emerald-500 transition-all duration-300 rounded-t-xs"
                        style={{ height: `${visualHeight}%` }}
                      />
                    )}
                  </div>
                  <span className="mt-1.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    {PERSIAN_HOUR_SHORT[item.hour]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Exact Continuous Timeline Strip (00:00 -> 24:00) */}
          <div className="mt-3 px-1">
            <div className="relative h-5 bg-slate-100 rounded-md border border-slate-200/70 overflow-hidden">
              {exactTimelineBlocks.map((blk) => (
                <div
                  key={blk.id}
                  title={`${blk.startLabel} تا ${blk.endLabel} (${blk.durationLabel})`}
                  className={`absolute top-0 bottom-0 rounded-xs ${
                    blk.isLive ? 'bg-emerald-600' : 'bg-[#131B2E]'
                  }`}
                  style={{
                    left: `${blk.leftPct}%`,
                    width: `${blk.widthPct}%`,
                  }}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1 tabular-nums">
              <span dir="rtl">۱۲ شب (۰)</span>
              <span dir="rtl">۶ صبح</span>
              <span dir="rtl">۱۲ ظهر</span>
              <span dir="rtl">۶ عصر</span>
              <span dir="rtl">۱۲ شب فردا (۲۴)</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});

interface DailyHistorySectionProps {
  dailySummaries: DailyFocusSummary[];
  selectedDateKey: string;
  todayKey: string;
  onSelectDate: (dateKey: string) => void;
}

const DailyHistorySection = memo(function DailyHistorySection({
  dailySummaries,
  selectedDateKey,
  todayKey,
  onSelectDate,
}: DailyHistorySectionProps) {
  return (
    <section
      aria-label="گزارش روزانه ساعات متمرکز و غیرمتمرکز"
      className="bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">خلاصه روزانه ساعات کار و تمرکز</h2>
        <span className="text-xs text-slate-500 tabular-nums">
          {toPersianDigits(dailySummaries.length)} روز
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-right text-xs">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
            <tr>
              <th className="py-2.5 px-4 font-medium">تاریخ</th>
              <th className="py-2.5 px-4 font-medium">تعداد نشست‌ها</th>
              <th className="py-2.5 px-4 font-medium">ساعات متمرکز (کارکرده)</th>
              <th className="py-2.5 px-4 font-medium">ساعات غیرمتمرکز</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {dailySummaries.map((day) => (
              <tr
                key={day.dateKey}
                className={`hover:bg-slate-50/80 cursor-pointer ${
                  day.dateKey === selectedDateKey ? 'bg-slate-50' : ''
                }`}
                onClick={() => onSelectDate(day.dateKey)}
              >
                <td className="py-3 px-4 font-semibold text-slate-800">
                  {formatPersianDate(day.dateKey)}
                  {day.dateKey === todayKey && (
                    <span className="mr-2 text-[11px] font-medium text-blue-700">(امروز)</span>
                  )}
                </td>
                <td className="py-3 px-4 text-slate-600">
                  {toPersianDigits(day.sessionCount)}
                </td>
                <td className="py-3 px-4 font-semibold text-emerald-700">
                  {formatDurationPersian(day.focusedSeconds)}
                </td>
                <td className="py-3 px-4 text-slate-600">
                  {formatDurationPersian(day.unfocusedSeconds)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});

interface TimerPageProps {
  sessions: FocusSession[];
  timerState: ActiveTimerState;
  completionNotice: string | null;
  onDismissNotice: () => void;
  onUpdateInputs: (hours: number, minutes: number, seconds: number, label: string) => void;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onStopAndSaveTimer: () => void;
  onResetTimer: () => void;
  onDeleteSession: (sessionId: string) => void;
  onBackToCategories: () => void;
}

export const TimerPage = memo(function TimerPage({
  sessions,
  timerState,
  completionNotice,
  onDismissNotice,
  onUpdateInputs,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onStopAndSaveTimer,
  onResetTimer,
  onDeleteSession,
  onBackToCategories,
}: TimerPageProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const todayKey = toLocalDateKey(new Date(nowMs));
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const prevTodayKeyRef = useRef(todayKey);
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    if (prevTodayKeyRef.current !== todayKey) {
      if (selectedDateKey === prevTodayKeyRef.current) {
        setSelectedDateKey(todayKey);
      }
      prevTodayKeyRef.current = todayKey;
    }
  }, [todayKey, selectedDateKey]);

  const isRunning = timerState.status === 'running';
  const runningSegmentStartMs = isRunning ? timerState.currentSegmentStartMs : null;

  const activeFocusedIntervals = useMemo<[number, number][]>(() => {
    if (isRunning && runningSegmentStartMs !== null && nowMs > runningSegmentStartMs) {
      return [...timerState.focusedSegments, [runningSegmentStartMs, nowMs]];
    }
    return timerState.focusedSegments;
  }, [timerState.focusedSegments, isRunning, runningSegmentStartMs, nowMs]);

  const daySessions = useMemo(
    () => getSessionsIntersectingDay(sessions, selectedDateKey),
    [sessions, selectedDateKey]
  );

  const pastSummaries = useMemo(
    () => computePastDailySummaries(sessions, todayKey),
    [sessions, todayKey]
  );

  const todaySummary = useMemo(
    () =>
      computeDailyFocusStats(
        sessions,
        todayKey,
        todayKey,
        nowMs,
        activeFocusedIntervals
      ),
    [sessions, todayKey, nowMs, activeFocusedIntervals]
  );

  const dailySummaries = useMemo(() => {
    if (pastSummaries.length === 0) return [todaySummary];
    // Usually todayKey is >= all past keys; append/insert cleanly in descending order
    if (todayKey > pastSummaries[0].dateKey) {
      return [todaySummary, ...pastSummaries];
    }
    return [todaySummary, ...pastSummaries].sort((a, b) =>
      b.dateKey.localeCompare(a.dateKey)
    );
  }, [todaySummary, pastSummaries, todayKey]);

  const selectedDaySummary = useMemo(() => {
    if (selectedDateKey === todayKey) return todaySummary;
    return (
      pastSummaries.find((d) => d.dateKey === selectedDateKey) ??
      computeDailyFocusStats(
        sessions,
        selectedDateKey,
        todayKey,
        nowMs,
        activeFocusedIntervals
      )
    );
  }, [
    selectedDateKey,
    todayKey,
    todaySummary,
    pastSummaries,
    sessions,
    nowMs,
    activeFocusedIntervals,
  ]);

  // Live clock while visible (pauses completely when tab is hidden)
  useEffect(() => {
    let timeoutId: number | null = null;

    const scheduleNext = () => {
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
      if (typeof document !== 'undefined' && document.hidden) return;

      const currentNow = Date.now();
      const delay = Math.max(80, 1000 - (currentNow % 1000) + 25);

      timeoutId = window.setTimeout(() => {
        setNowMs(Date.now());
      }, delay);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        setNowMs(Date.now());
      } else if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    scheduleNext();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [nowMs]);

  const hourlyBreakdown = useMemo(
    () =>
      computeHourlyBreakdownForDay(
        daySessions,
        selectedDateKey,
        activeFocusedIntervals
      ),
    [daySessions, selectedDateKey, activeFocusedIntervals]
  );

  // Compute exact timeline blocks on 0..1440 minute axis for the selected day
  const exactTimelineBlocks = useMemo<TimelineBlock[]>(() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    if (!y || !m || !d) return [];
    const dayStartMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    const dayEndMs = new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime();

    const blocks: TimelineBlock[] = daySessions.map((session) => {
      const s = Math.max(dayStartMs, Date.parse(session.startTimeIso));
      const e = Math.min(dayEndMs, Date.parse(session.endTimeIso));
      const startMin = (s - dayStartMs) / 60000;
      const endMin = (e - dayStartMs) / 60000;
      const leftPct = (startMin / 1440) * 100;
      const widthPct = Math.max(0.4, ((endMin - startMin) / 1440) * 100);
      return {
        id: session.id,
        leftPct,
        widthPct,
        startLabel: formatTimeOfDay(session.startTimeIso),
        endLabel: formatTimeOfDay(session.endTimeIso),
        durationLabel: formatDurationPersian(session.durationSeconds),
        isLive: false,
      };
    });

    for (let idx = 0; idx < activeFocusedIntervals.length; idx++) {
      const [rawStart, rawEnd] = activeFocusedIntervals[idx];
      if (rawEnd <= dayStartMs || rawStart >= dayEndMs) continue;
      const s = Math.max(dayStartMs, rawStart);
      const e = Math.min(dayEndMs, rawEnd);
      const startMin = (s - dayStartMs) / 60000;
      const endMin = (e - dayStartMs) / 60000;
      const leftPct = (startMin / 1440) * 100;
      const widthPct = Math.max(0.4, ((endMin - startMin) / 1440) * 100);
      blocks.push({
        id: `active-${idx}`,
        leftPct,
        widthPct,
        startLabel: formatTimeOfDay(new Date(s).toISOString()),
        endLabel: formatTimeOfDay(new Date(e).toISOString()),
        durationLabel: formatDurationPersian(Math.round((e - s) / 1000)),
        isLive: true,
      });
    }

    return blocks;
  }, [daySessions, selectedDateKey, activeFocusedIntervals]);

  const displaySeconds =
    timerState.status === 'idle'
      ? clampTimeInputs(
          timerState.inputHours,
          timerState.inputMinutes,
          timerState.inputSeconds
        ).totalSeconds
      : timerState.remainingSeconds;

  const progressPercent =
    timerState.status === 'idle' || timerState.plannedSeconds <= 0
      ? 0
      : Math.min(
          100,
          Math.max(
            0,
            ((timerState.plannedSeconds - timerState.remainingSeconds) /
              timerState.plannedSeconds) *
              100
          )
        );

  const handleStartClick = useCallback(() => {
    const clamped = clampTimeInputs(
      timerState.inputHours,
      timerState.inputMinutes,
      timerState.inputSeconds
    );
    if (clamped.totalSeconds <= 0) {
      setInputError('لطفاً حداقل ۱ ثانیه برای زمان‌سنج تعیین کنید.');
      return;
    }
    setInputError(null);
    onStartTimer();
  }, [
    timerState.inputHours,
    timerState.inputMinutes,
    timerState.inputSeconds,
    onStartTimer,
  ]);

  const handleSelectDate = useCallback((dateKey: string) => {
    setSelectedDateKey(dateKey);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F8]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToCategories}
              aria-label="بازگشت به دسته‌بندی‌ها"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به دسته‌بندی‌ها</span>
            </button>

            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-[#131B2E] text-white inline-flex items-center justify-center shrink-0">
                <Timer className="w-4 h-4" />
              </span>
              <h1 className="text-base font-bold text-slate-900 whitespace-nowrap">
                زمان‌سنج تمرکز و گزارش ساعتی
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="focus-date-picker" className="text-xs text-slate-500 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>تاریخ گزارش:</span>
            </label>
            <input
              id="focus-date-picker"
              type="date"
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value) setSelectedDateKey(e.target.value);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
            {selectedDateKey !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(todayKey)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                امروز
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 lg:px-6 py-6 space-y-5">
        {/* Completion Notification Banner */}
        {completionNotice && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl px-4 py-3 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <p className="text-sm font-semibold">{completionNotice}</p>
            </div>
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="بستن اعلان"
              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Row: Right = Recorded Focus Table | Center/Left = Countdown Timer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <RecordedSessionsSection
            selectedDateKey={selectedDateKey}
            todayKey={todayKey}
            daySessions={daySessions}
            focusedSeconds={selectedDaySummary.focusedSeconds}
            unfocusedSeconds={selectedDaySummary.unfocusedSeconds}
            onDeleteSession={onDeleteSession}
          />

          {/* Center / Left Main Column: Countdown Timer */}
          <section
            aria-label="تایمر شمارش معکوس"
            className="lg:col-span-7 bg-white border border-slate-200/90 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 flex flex-col items-center justify-center"
          >
            <div className="text-xs font-medium text-slate-500 mb-2">
              {timerState.status === 'running'
                ? 'در حال تمرکز...'
                : timerState.status === 'paused'
                  ? 'مکث شده'
                  : 'زمان تمرکز را تنظیم و شروع کنید'}
            </div>

            {/* Big Center Countdown Display */}
            <div
              data-testid="timer-display"
              dir="ltr"
              className="text-5xl sm:text-6xl font-bold text-slate-900 tabular-nums my-3 select-none"
            >
              {formatDurationClock(displaySeconds)}
            </div>

            {/* Progress Bar */}
            <div className="w-full max-w-md h-2 bg-slate-100 rounded-full overflow-hidden mb-5">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Hour / Minute / Second Inputs */}
            <div className="w-full max-w-md space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="timer-hours"
                    className="block text-[11px] font-semibold text-slate-600 mb-1 text-center"
                  >
                    ساعت
                  </label>
                  <input
                    id="timer-hours"
                    type="number"
                    min={0}
                    max={23}
                    disabled={timerState.status !== 'idle'}
                    value={timerState.inputHours}
                    onChange={(e) => {
                      setInputError(null);
                      onUpdateInputs(
                        Number(e.target.value),
                        timerState.inputMinutes,
                        timerState.inputSeconds,
                        timerState.label
                      );
                    }}
                    className="w-full text-center py-2 px-2 text-sm font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-900 tabular-nums disabled:opacity-60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="timer-minutes"
                    className="block text-[11px] font-semibold text-slate-600 mb-1 text-center"
                  >
                    دقیقه
                  </label>
                  <input
                    id="timer-minutes"
                    type="number"
                    min={0}
                    max={59}
                    disabled={timerState.status !== 'idle'}
                    value={timerState.inputMinutes}
                    onChange={(e) => {
                      setInputError(null);
                      onUpdateInputs(
                        timerState.inputHours,
                        Number(e.target.value),
                        timerState.inputSeconds,
                        timerState.label
                      );
                    }}
                    className="w-full text-center py-2 px-2 text-sm font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-900 tabular-nums disabled:opacity-60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>

                <div>
                  <label
                    htmlFor="timer-seconds"
                    className="block text-[11px] font-semibold text-slate-600 mb-1 text-center"
                  >
                    ثانیه
                  </label>
                  <input
                    id="timer-seconds"
                    type="number"
                    min={0}
                    max={59}
                    disabled={timerState.status !== 'idle'}
                    value={timerState.inputSeconds}
                    onChange={(e) => {
                      setInputError(null);
                      onUpdateInputs(
                        timerState.inputHours,
                        timerState.inputMinutes,
                        Number(e.target.value),
                        timerState.label
                      );
                    }}
                    className="w-full text-center py-2 px-2 text-sm font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-900 tabular-nums disabled:opacity-60 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              </div>

              {inputError && (
                <p className="text-xs text-rose-600 text-center" role="alert">
                  {inputError}
                </p>
              )}

              {/* Control Buttons */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {timerState.status === 'idle' ? (
                  <button
                    type="button"
                    onClick={handleStartClick}
                    className="inline-flex items-center gap-2 px-7 py-2.5 text-sm font-semibold text-white bg-[#131B2E] hover:bg-slate-800 rounded-xl shadow-xs transition-colors"
                  >
                    <Play className="w-4 h-4" />
                    <span>شروع</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={onStopAndSaveTimer}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>توقف و ذخیره</span>
                    </button>

                    {timerState.status === 'running' ? (
                      <button
                        type="button"
                        onClick={onPauseTimer}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                      >
                        <Pause className="w-3.5 h-3.5" />
                        <span>مکث</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onResumeTimer}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>ادامه</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onResetTimer}
                      aria-label="بازنشانی بدون ذخیره"
                      className="inline-flex items-center gap-1 px-3 py-2.5 text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>لغو</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Bottom 24-Hour Hourly Focus Chart */}
        <HourlyChartSection
          hourlyBreakdown={hourlyBreakdown}
          exactTimelineBlocks={exactTimelineBlocks}
        />

        {/* Daily Breakdown History Table */}
        <DailyHistorySection
          dailySummaries={dailySummaries}
          selectedDateKey={selectedDateKey}
          todayKey={todayKey}
          onSelectDate={handleSelectDate}
        />
      </main>
    </div>
  );
});

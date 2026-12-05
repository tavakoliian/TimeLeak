import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Sun,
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

export interface ManualRangeParams {
  dateKey: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  label?: string;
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

interface HourlyChartSectionProps {
  selectedDateKey: string;
  hourlyBreakdown: HourlyBreakdown[];
  exactTimelineBlocks: TimelineBlock[];
  onAddManualRange: (params: ManualRangeParams) => string | undefined;
}

const HourlyChartSection = memo(function HourlyChartSection({
  selectedDateKey,
  hourlyBreakdown,
  exactTimelineBlocks,
  onAddManualRange,
}: HourlyChartSectionProps) {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [startHour, setStartHour] = useState(9);
  const [startMinute, setStartMinute] = useState(0);
  const [endHour, setEndHour] = useState(10);
  const [endMinute, setEndMinute] = useState(0);
  const [rangeLabel, setRangeLabel] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const inspectedHourData = hoveredHour !== null ? hourlyBreakdown[hoveredHour] : null;

  const handleToggleForm = useCallback(() => {
    setIsFormOpen((prev) => {
      if (prev) setFormError(null);
      return !prev;
    });
  }, []);

  const handleSubmitManualRange = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const err = onAddManualRange({
        dateKey: selectedDateKey,
        startHour,
        startMinute,
        endHour,
        endMinute,
        label: rangeLabel,
      });
      if (err) {
        setFormError(err);
        return;
      }
      setFormError(null);
      setRangeLabel('');
      setIsFormOpen(false);
    },
    [selectedDateKey, startHour, startMinute, endHour, endMinute, rangeLabel, onAddManualRange]
  );

  return (
    <section
      aria-label="نمودار ساعتی تمرکز از ۱۲ شب تا ۱۲ شب فردا"
      className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            نمودار ساعتی تمرکز (۱۲ شب تا ۱۲ شب فردا)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            میزان پر شدن هر ساعت نشان‌دهنده دقایق تمرکز شما در آن بازه ساعتی است.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl px-3 py-1.5 tabular-nums">
            {inspectedHourData ? (
              <span>
                ساعت {PERSIAN_HOUR_PADDED[inspectedHourData.hour]} تا{' '}
                {PERSIAN_HOUR_PADDED[inspectedHourData.hour + 1]}:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {formatDurationPersian(inspectedHourData.focusedSeconds)} متمرکز
                </strong>{' '}
                · {formatDurationPersian(inspectedHourData.unfocusedSeconds)} غیرمتمرکز
              </span>
            ) : (
              <span>برای مشاهده جزئیات دقیق، نشانگر را روی هر ساعت ببرید</span>
            )}
          </div>

          <button
            type="button"
            data-testid="open-manual-range-btn"
            onClick={handleToggleForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#131B2E] hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-xl shadow-xs transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>افزودن ساعت دستی</span>
          </button>
        </div>
      </div>

      {/* Inline Manual Hour-Range Entry Form */}
      {isFormOpen && (
        <form
          data-testid="manual-range-form"
          onSubmit={handleSubmitManualRange}
          className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              افزودن بازه تمرکز دستی برای {formatPersianDate(selectedDateKey)}
            </span>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setIsFormOpen(false);
              }}
              aria-label="بستن فرم افزودن بازه"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            {/* Start Time (HH:MM in LTR order) */}
            <div className="md:col-span-4 space-y-1">
              <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                از ساعت (شروع)
              </span>
              <div className="flex items-center gap-1.5" dir="ltr">
                <input
                  id="manual-start-hour"
                  data-testid="manual-start-hour"
                  type="number"
                  min={0}
                  max={23}
                  value={startHour}
                  onChange={(e) => {
                    setFormError(null);
                    setStartHour(Number(e.target.value));
                  }}
                  aria-label="ساعت شروع"
                  className="w-full text-center py-1.5 px-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">:</span>
                <input
                  id="manual-start-minute"
                  data-testid="manual-start-minute"
                  type="number"
                  min={0}
                  max={59}
                  value={startMinute}
                  onChange={(e) => {
                    setFormError(null);
                    setStartMinute(Number(e.target.value));
                  }}
                  aria-label="دقیقه شروع"
                  className="w-full text-center py-1.5 px-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
              </div>
            </div>

            {/* End Time (HH:MM in LTR order) */}
            <div className="md:col-span-4 space-y-1">
              <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                تا ساعت (پایان)
              </span>
              <div className="flex items-center gap-1.5" dir="ltr">
                <input
                  id="manual-end-hour"
                  data-testid="manual-end-hour"
                  type="number"
                  min={0}
                  max={24}
                  value={endHour}
                  onChange={(e) => {
                    setFormError(null);
                    setEndHour(Number(e.target.value));
                  }}
                  aria-label="ساعت پایان"
                  className="w-full text-center py-1.5 px-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">:</span>
                <input
                  id="manual-end-minute"
                  data-testid="manual-end-minute"
                  type="number"
                  min={0}
                  max={59}
                  value={endMinute}
                  onChange={(e) => {
                    setFormError(null);
                    setEndMinute(Number(e.target.value));
                  }}
                  aria-label="دقیقه پایان"
                  className="w-full text-center py-1.5 px-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
              </div>
            </div>

            {/* Optional Title + Submit */}
            <div className="md:col-span-4 flex items-center gap-2">
              <input
                type="text"
                value={rangeLabel}
                onChange={(e) => setRangeLabel(e.target.value)}
                placeholder="عنوان کوتاه (اختیاری)"
                maxLength={60}
                className="flex-1 min-w-0 py-1.5 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
              />
              <button
                type="submit"
                data-testid="submit-manual-range-btn"
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                ثبت بازه
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setIsFormOpen(false);
                }}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                انصراف
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
              {formError}
            </p>
          )}
        </form>
      )}

      {/* 24-Hour Column Chart (chronological 00 -> 23 -> 24) */}
      <div className="overflow-x-auto pb-2" dir="ltr">
        <div className="min-w-[760px]">
          <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1.5 items-end h-44 pt-2 px-1 border-b border-slate-200 dark:border-slate-800">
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
                  <div className="w-full h-36 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200/70 dark:border-slate-700/80 relative overflow-hidden flex items-end group-hover:border-emerald-400 dark:group-hover:border-emerald-500 transition-colors">
                    {hasFocus && (
                      <div
                        data-testid={`hour-fill-${item.hour}`}
                        className="w-full bg-emerald-600 dark:bg-emerald-500 group-hover:bg-emerald-500 dark:group-hover:bg-emerald-400 transition-all duration-300 rounded-t-xs"
                        style={{ height: `${visualHeight}%` }}
                      />
                    )}
                  </div>
                  <span className="mt-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                    {PERSIAN_HOUR_SHORT[item.hour]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Exact Continuous Timeline Strip (00:00 -> 24:00) */}
          <div className="mt-3 px-1">
            <div className="relative h-5 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200/70 dark:border-slate-700/80 overflow-hidden">
              {exactTimelineBlocks.map((blk) => (
                <div
                  key={blk.id}
                  title={`${blk.startLabel} تا ${blk.endLabel} (${blk.durationLabel})`}
                  className={`absolute top-0 bottom-0 rounded-xs ${
                    blk.isLive
                      ? 'bg-emerald-600 dark:bg-emerald-500'
                      : 'bg-[#131B2E] dark:bg-emerald-400'
                  }`}
                  style={{
                    left: `${blk.leftPct}%`,
                    width: `${blk.widthPct}%`,
                  }}
                />
              ))}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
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
  onDeleteDay: (dateKey: string) => void;
}

const DailyHistorySection = memo(function DailyHistorySection({
  dailySummaries,
  selectedDateKey,
  todayKey,
  onSelectDate,
  onDeleteDay,
}: DailyHistorySectionProps) {
  return (
    <section
      aria-label="گزارش روزانه ساعات متمرکز و غیرمتمرکز"
      className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          خلاصه روزانه ساعات کار و تمرکز
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          {toPersianDigits(dailySummaries.length)} روز
        </span>
      </div>

      <div className="overflow-x-auto">
        {dailySummaries.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-400 dark:text-slate-500">
            هیچ روزی در تاریخچه ثبت نشده است. با شروع تایمر یا افزودن ساعت دستی، گزارش روزانه ایجاد می‌شود.
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-4 font-medium">تاریخ</th>
                <th className="py-2.5 px-4 font-medium">تعداد نشست‌ها</th>
                <th className="py-2.5 px-4 font-medium">ساعات متمرکز (کارکرده)</th>
                <th className="py-2.5 px-4 font-medium">ساعات غیرمتمرکز</th>
                <th className="py-2.5 px-4 font-medium w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {dailySummaries.map((day) => (
                <tr
                  key={day.dateKey}
                  data-testid={`daily-summary-row-${day.dateKey}`}
                  className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/70 cursor-pointer transition-colors ${
                    day.dateKey === selectedDateKey ? 'bg-slate-50 dark:bg-slate-800/50' : ''
                  }`}
                  onClick={() => onSelectDate(day.dateKey)}
                >
                  <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-100">
                    {formatPersianDate(day.dateKey)}
                    {day.dateKey === todayKey && (
                      <span className="mr-2 text-[11px] font-medium text-blue-700 dark:text-blue-400">
                        (امروز)
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {toPersianDigits(day.sessionCount)}
                  </td>
                  <td className="py-3 px-4 font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatDurationPersian(day.focusedSeconds)}
                  </td>
                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    {formatDurationPersian(day.unfocusedSeconds)}
                  </td>
                  <td className="py-2 px-4 text-left">
                    <button
                      type="button"
                      data-testid={`delete-day-${day.dateKey}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteDay(day.dateKey);
                      }}
                      aria-label={`حذف روز ${formatPersianDate(day.dateKey)}`}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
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

interface TimerPageProps {
  sessions: FocusSession[];
  dailySummaries: DailyFocusSummary[];
  timerState: ActiveTimerState;
  completionNotice: string | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onDismissNotice: () => void;
  onUpdateInputs: (hours: number, minutes: number, seconds: number, label: string) => void;
  onStartTimer: () => void;
  onPauseTimer: () => void;
  onResumeTimer: () => void;
  onStopAndSaveTimer: () => void;
  onResetTimer: () => void;
  onAddManualRange: (params: ManualRangeParams) => string | undefined;
  onDeleteFocusDay: (dateKey: string) => void;
  onSyncDailySummaries: (nowMs: number, activeFocusedIntervals: [number, number][]) => void;
  onBackToCategories: () => void;
}

export const TimerPage = memo(function TimerPage({
  sessions,
  dailySummaries,
  timerState,
  completionNotice,
  theme,
  onToggleTheme,
  onDismissNotice,
  onUpdateInputs,
  onStartTimer,
  onPauseTimer,
  onResumeTimer,
  onStopAndSaveTimer,
  onResetTimer,
  onAddManualRange,
  onDeleteFocusDay,
  onSyncDailySummaries,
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

  // Overlay live today stats on persisted dailySummaries while respecting deleted/dismissed days
  const displayedDailySummaries = useMemo(() => {
    if (!dailySummaries.some((d) => d.dateKey === todayKey)) {
      return dailySummaries;
    }
    const liveToday = computeDailyFocusStats(
      sessions,
      todayKey,
      todayKey,
      nowMs,
      activeFocusedIntervals
    );
    return dailySummaries.map((d) => (d.dateKey === todayKey ? liveToday : d));
  }, [dailySummaries, sessions, todayKey, nowMs, activeFocusedIntervals]);

  // Periodically sync today's live elapsed unfocused/focused totals back to the persisted DB (every 30s + unmount)
  const latestSyncRef = useRef({
    nowMs,
    activeFocusedIntervals,
    onSyncDailySummaries,
  });
  latestSyncRef.current = { nowMs, activeFocusedIntervals, onSyncDailySummaries };

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      const { nowMs: curNow, activeFocusedIntervals: curIntervals, onSyncDailySummaries: syncFn } =
        latestSyncRef.current;
      syncFn(curNow, curIntervals);
    }, 30_000);

    return () => {
      window.clearInterval(intervalId);
      const { nowMs: curNow, activeFocusedIntervals: curIntervals, onSyncDailySummaries: syncFn } =
        latestSyncRef.current;
      syncFn(curNow, curIntervals);
    };
  }, []);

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
    <div className="min-h-screen flex flex-col bg-[#F3F5F8] dark:bg-slate-950 transition-colors">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2.5 transition-colors">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToCategories}
              aria-label="بازگشت به دسته‌بندی‌ها"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به دسته‌بندی‌ها</span>
            </button>

            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-lg bg-[#131B2E] dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center shrink-0">
                <Timer className="w-4 h-4" />
              </span>
              <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                زمان‌سنج تمرکز و گزارش ساعتی
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="focus-date-picker"
              className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1"
            >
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
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
            />
            {selectedDateKey !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(todayKey)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                امروز
              </button>
            )}

            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
              title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 lg:px-6 py-6 space-y-5">
        {/* Completion Notification Banner */}
        {completionNotice && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100 rounded-2xl px-4 py-3 shadow-xs"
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
              className="p-1.5 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Top Full-Row Countdown Timer */}
        <section
          aria-label="تایمر شمارش معکوس"
          data-testid="countdown-timer-section"
          className="w-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-6 sm:p-8 flex flex-col items-center justify-center"
        >
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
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
            className="text-5xl sm:text-6xl font-bold text-slate-900 dark:text-white tabular-nums my-3 select-none"
          >
            {formatDurationClock(displaySeconds)}
          </div>

          {/* Progress Bar */}
          <div className="w-full max-w-lg h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-5">
            <div
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Hour (left) / Minute (middle) / Second (right) Inputs */}
          <div className="w-full max-w-lg space-y-4">
            <div className="grid grid-cols-3 gap-3" dir="ltr">
              <div data-testid="timer-input-hours-box">
                <label
                  htmlFor="timer-hours"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 text-center"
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
                  className="w-full text-center py-2 px-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums disabled:opacity-60 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
              </div>

              <div data-testid="timer-input-minutes-box">
                <label
                  htmlFor="timer-minutes"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 text-center"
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
                  className="w-full text-center py-2 px-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums disabled:opacity-60 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
              </div>

              <div data-testid="timer-input-seconds-box">
                <label
                  htmlFor="timer-seconds"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 text-center"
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
                  className="w-full text-center py-2 px-2 text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 tabular-nums disabled:opacity-60 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-slate-100/20"
                />
              </div>
            </div>

            {inputError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 text-center" role="alert">
                {inputError}
              </p>
            )}

            {/* Control Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              {timerState.status === 'idle' ? (
                <button
                  type="button"
                  onClick={handleStartClick}
                  className="inline-flex items-center gap-2 px-7 py-2.5 text-sm font-semibold text-white bg-[#131B2E] hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white rounded-xl shadow-xs transition-colors"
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
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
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
                    className="inline-flex items-center gap-1 px-3 py-2.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>لغو</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 24-Hour Hourly Focus Chart + Manual Range Button */}
        <HourlyChartSection
          selectedDateKey={selectedDateKey}
          hourlyBreakdown={hourlyBreakdown}
          exactTimelineBlocks={exactTimelineBlocks}
          onAddManualRange={onAddManualRange}
        />

        {/* Daily Breakdown History Table (persisted in JSON DB, with delete day action) */}
        <DailyHistorySection
          dailySummaries={displayedDailySummaries}
          selectedDateKey={selectedDateKey}
          todayKey={todayKey}
          onSelectDate={handleSelectDate}
          onDeleteDay={onDeleteFocusDay}
        />
      </main>
    </div>
  );
});

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Calendar,
  GitCompareArrows,
  Info,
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
  getHourlyBreakdownForSummary,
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

const COMPARE_PALETTE = [
  {
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-400',
    badge: 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800',
  },
  {
    dot: 'bg-blue-500',
    bar: 'bg-blue-500',
    text: 'text-blue-700 dark:text-blue-400',
    badge: 'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800',
  },
  {
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-400',
    badge: 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800',
  },
  {
    dot: 'bg-violet-500',
    bar: 'bg-violet-500',
    text: 'text-violet-700 dark:text-violet-400',
    badge: 'bg-violet-50 dark:bg-violet-950/60 border-violet-200 dark:border-violet-800',
  },
  {
    dot: 'bg-rose-500',
    bar: 'bg-rose-500',
    text: 'text-rose-700 dark:text-rose-400',
    badge: 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800',
  },
  {
    dot: 'bg-cyan-500',
    bar: 'bg-cyan-500',
    text: 'text-cyan-700 dark:text-cyan-400',
    badge: 'bg-cyan-50 dark:bg-cyan-950/60 border-cyan-200 dark:border-cyan-800',
  },
];

function formatMinuteOfDayLabel(totalMinute: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinute)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return toPersianDigits(`${hh}:${mm}`);
}

function buildTimelineBlocksFromHourly(
  hourlyBreakdown: HourlyBreakdown[],
  daySessions: FocusSession[],
  dateKey: string,
  activeFocusedIntervals: [number, number][] = []
): TimelineBlock[] {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (daySessions.length > 0 && y && m && d) {
    const dayStartMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
    const dayEndMs = new Date(y, m - 1, d + 1, 0, 0, 0, 0).getTime();

    const blocks: TimelineBlock[] = daySessions.map((session) => {
      const s = Math.max(dayStartMs, Date.parse(session.startTimeIso));
      const e = Math.min(dayEndMs, Date.parse(session.endTimeIso));
      const startMin = (s - dayStartMs) / 60000;
      const endMin = (e - dayStartMs) / 60000;
      return {
        id: session.id,
        leftPct: (startMin / 1440) * 100,
        widthPct: Math.max(0.4, ((endMin - startMin) / 1440) * 100),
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
      blocks.push({
        id: `active-${idx}`,
        leftPct: (startMin / 1440) * 100,
        widthPct: Math.max(0.4, ((endMin - startMin) / 1440) * 100),
        startLabel: formatTimeOfDay(new Date(s).toISOString()),
        endLabel: formatTimeOfDay(new Date(e).toISOString()),
        durationLabel: formatDurationPersian(Math.round((e - s) / 1000)),
        isLive: true,
      });
    }

    return blocks;
  }

  // Fallback / persisted hourlyBreakdown segments merged continuously
  const mergedMinuteRanges: [number, number][] = [];
  for (let h = 0; h < hourlyBreakdown.length; h++) {
    const item = hourlyBreakdown[h];
    for (let sIdx = 0; sIdx < item.segments.length; sIdx++) {
      const seg = item.segments[sIdx];
      const absStart = item.hour * 60 + seg.startMinute;
      const absEnd = item.hour * 60 + seg.endMinute;
      if (absEnd <= absStart) continue;
      const last = mergedMinuteRanges[mergedMinuteRanges.length - 1];
      if (last && absStart <= last[1] + 0.05) {
        if (absEnd > last[1]) last[1] = absEnd;
      } else {
        mergedMinuteRanges.push([absStart, absEnd]);
      }
    }
  }

  return mergedMinuteRanges.map(([startMin, endMin], idx) => ({
    id: `persisted-${dateKey}-${idx}`,
    leftPct: (startMin / 1440) * 100,
    widthPct: Math.max(0.4, ((endMin - startMin) / 1440) * 100),
    startLabel: formatMinuteOfDayLabel(startMin),
    endLabel: formatMinuteOfDayLabel(endMin),
    durationLabel: formatDurationPersian(Math.round((endMin - startMin) * 60)),
    isLive: false,
  }));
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
                        className="w-full bg-emerald-600 dark:bg-emerald-500 group-hover:bg-emerald-500 dark:group-hover:bg-emerald-400 transition-[height,background-color] duration-300 rounded-t-xs"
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

interface DayInfoModalProps {
  day: DailyFocusSummary | null;
  hourlyBreakdown: HourlyBreakdown[];
  daySessions: FocusSession[];
  timelineBlocks: TimelineBlock[];
  onClose: () => void;
}

const DayInfoModal = memo(function DayInfoModal({
  day,
  hourlyBreakdown,
  daySessions,
  timelineBlocks,
  onClose,
}: DayInfoModalProps) {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  useEffect(() => {
    if (!day) return;
    setHoveredHour(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [day, onClose]);

  if (!day) return null;

  const inspectedHourData = hoveredHour !== null ? hourlyBreakdown[hoveredHour] : null;
  const activeHours = hourlyBreakdown.filter((item) => item.focusedSeconds > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 dark:bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="day-info-modal-title"
      data-testid="day-info-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="day-info-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                جزئیات و نمودار ساعتی تمرکز — {formatPersianDate(day.dateKey)}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                گزارش کامل ۱۲ شب تا ۱۲ شب فردا (ذخیره‌شده در دیتابیس)
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="day-info-close-btn"
            onClick={onClose}
            aria-label="بستن جزئیات روز"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto board-scroll space-y-5">
          {/* Summary KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                تعداد نشست‌ها
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                {toPersianDigits(day.sessionCount)} نشست
              </span>
            </div>
            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5">
              <span className="block text-[11px] text-emerald-700 dark:text-emerald-400 mb-1">
                ساعات متمرکز (کارکرده)
              </span>
              <span className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                {formatDurationPersian(day.focusedSeconds)}
              </span>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                ساعات غیرمتمرکز
              </span>
              <span className="text-base font-bold text-slate-700 dark:text-slate-200">
                {formatDurationPersian(day.unfocusedSeconds)}
              </span>
            </div>
          </div>

          {/* 24-Hour Column Chart for Selected Day */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                نمودار ساعتی تمرکز (۱۲ شب تا ۱۲ شب فردا)
              </h3>
              <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl px-3 py-1 tabular-nums">
                {inspectedHourData ? (
                  <span>
                    ساعت {PERSIAN_HOUR_PADDED[inspectedHourData.hour]} تا{' '}
                    {PERSIAN_HOUR_PADDED[inspectedHourData.hour + 1]}:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400">
                      {formatDurationPersian(inspectedHourData.focusedSeconds)} متمرکز
                    </strong>{' '}
                    ({toPersianDigits(Math.round(inspectedHourData.fillPercent))}٪) ·{' '}
                    {formatDurationPersian(inspectedHourData.unfocusedSeconds)} غیرمتمرکز
                  </span>
                ) : (
                  <span>روی هر ستون ساعتی بروید تا میزان دقیق پر شدن آن نمایش داده شود</span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto pb-1" dir="ltr">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1.5 items-end h-40 pt-2 px-1 border-b border-slate-200 dark:border-slate-800">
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
                        data-testid={`info-hour-bar-${item.hour}`}
                        aria-label={`ساعت ${PERSIAN_HOUR_SHORT[item.hour]}: ${formatDurationPersian(item.focusedSeconds)} متمرکز`}
                        className="group h-full flex flex-col justify-end items-center focus:outline-none"
                      >
                        <div className="w-full h-32 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200/70 dark:border-slate-700/80 relative overflow-hidden flex items-end group-hover:border-blue-400 dark:group-hover:border-blue-500 transition-colors">
                          {hasFocus && (
                            <div
                              data-testid={`info-hour-fill-${item.hour}`}
                              className="w-full bg-emerald-600 dark:bg-emerald-500 group-hover:bg-emerald-500 dark:group-hover:bg-emerald-400 transition-[height,background-color] duration-200 rounded-t-xs"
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

                {/* Continuous 24h strip */}
                <div className="mt-2.5 px-1">
                  <div className="relative h-4 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200/70 dark:border-slate-700/80 overflow-hidden">
                    {timelineBlocks.map((blk) => (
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
          </div>

          {/* Filled Hours & Activity Details */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              جزئیات ساعات فعال و فعالیت‌های این روز
            </h3>

            {activeHours.length === 0 && daySessions.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-slate-400 dark:text-slate-500 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                در این روز هنوز فعالیت یا بازه تمرکزی ثبت نشده است.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Per-hour breakdown pills */}
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2">
                  <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    ساعات پرشده ({toPersianDigits(activeHours.length)} ساعت دارای فعالیت)
                  </span>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto board-scroll pl-1">
                    {activeHours.map((item) => (
                      <div
                        key={item.hour}
                        className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 tabular-nums"
                      >
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          ساعت {PERSIAN_HOUR_PADDED[item.hour]}:۰۰ تا{' '}
                          {PERSIAN_HOUR_PADDED[item.hour + 1]}:۰۰
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {formatDurationPersian(item.focusedSeconds)}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            ({toPersianDigits(Math.round(item.fillPercent))}٪)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recorded activity intervals */}
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2">
                  <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    بازه‌های زمانی ثبت‌شده
                  </span>
                  {daySessions.length === 0 ? (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto board-scroll pl-1">
                      {timelineBlocks.map((blk) => (
                        <div
                          key={blk.id}
                          className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 tabular-nums"
                        >
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            از {blk.startLabel} تا {blk.endLabel}
                          </span>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {blk.durationLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto board-scroll pl-1">
                      {daySessions.map((session) => (
                        <div
                          key={session.id}
                          className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 tabular-nums"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {formatTimeOfDay(session.startTimeIso)} تا{' '}
                              {formatTimeOfDay(session.endTimeIso)}
                            </span>
                            {session.label && (
                              <span className="mr-2 text-[11px] text-slate-500 dark:text-slate-400">
                                ({session.label})
                              </span>
                            )}
                          </div>
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {formatDurationPersian(session.durationSeconds)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
});

interface ComparedDayItem {
  summary: DailyFocusSummary;
  hourlyBreakdown: HourlyBreakdown[];
  timelineBlocks: TimelineBlock[];
}

interface CompareDaysModalProps {
  isOpen: boolean;
  items: ComparedDayItem[];
  onClose: () => void;
}

const CompareDaysModal = memo(function CompareDaysModal({
  isOpen,
  items,
  onClose,
}: CompareDaysModalProps) {
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setHoveredHour(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || items.length < 2) return null;

  const maxFocusedSeconds = Math.max(...items.map((item) => item.summary.focusedSeconds));
  const totalFocusedSeconds = items.reduce(
    (sum, item) => sum + item.summary.focusedSeconds,
    0
  );
  const avgFocusedSeconds = Math.round(totalFocusedSeconds / items.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 dark:bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-days-modal-title"
      data-testid="compare-days-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <GitCompareArrows className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="compare-days-modal-title"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                مقایسه عملکرد {toPersianDigits(items.length)} روز انتخاب‌شده
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                مقایسه ساعات کار متمرکز، غیرمتمرکز و الگوی ساعتی (۱۲ شب تا ۱۲ شب فردا)
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="compare-modal-close-btn"
            onClick={onClose}
            aria-label="بستن پنجره مقایسه"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto board-scroll space-y-5">
          {/* Aggregate Summary Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-3.5">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                تعداد روزهای مقایسه‌شده
              </span>
              <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                {toPersianDigits(items.length)} روز
              </span>
            </div>
            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5">
              <span className="block text-[11px] text-emerald-700 dark:text-emerald-400 mb-1">
                مجموع ساعات متمرکز
              </span>
              <span className="text-base font-bold text-emerald-700 dark:text-emerald-300">
                {formatDurationPersian(totalFocusedSeconds)}
              </span>
            </div>
            <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5">
              <span className="block text-[11px] text-indigo-700 dark:text-indigo-400 mb-1">
                میانگین تمرکز روزانه
              </span>
              <span className="text-base font-bold text-indigo-700 dark:text-indigo-300">
                {formatDurationPersian(avgFocusedSeconds)}
              </span>
            </div>
          </div>

          {/* Side-by-Side Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 px-4 font-medium">تاریخ</th>
                  <th className="py-2.5 px-4 font-medium">تعداد نشست‌ها</th>
                  <th className="py-2.5 px-4 font-medium">ساعات متمرکز</th>
                  <th className="py-2.5 px-4 font-medium">ساعات غیرمتمرکز</th>
                  <th className="py-2.5 px-4 font-medium">سهم تمرکز</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                {items.map((item, idx) => {
                  const color = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                  const totalTracked =
                    item.summary.focusedSeconds + item.summary.unfocusedSeconds;
                  const focusRatio =
                    totalTracked > 0
                      ? Math.round((item.summary.focusedSeconds / totalTracked) * 100)
                      : 0;
                  const isTop =
                    maxFocusedSeconds > 0 &&
                    item.summary.focusedSeconds === maxFocusedSeconds;

                  return (
                    <tr
                      key={item.summary.dateKey}
                      data-testid={`compare-table-row-${item.summary.dateKey}`}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-100">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color.dot}`} />
                          <span>{formatPersianDate(item.summary.dateKey)}</span>
                          {isTop && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              بیشترین تمرکز
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {toPersianDigits(item.summary.sessionCount)}
                      </td>
                      <td className={`py-3 px-4 font-semibold ${color.text}`}>
                        {formatDurationPersian(item.summary.focusedSeconds)}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {formatDurationPersian(item.summary.unfocusedSeconds)}
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200 font-medium">
                        {toPersianDigits(focusRatio)}٪
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* 24-Hour Side-by-Side Comparison Bar Chart */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                مقایسه نمودار ساعتی (۱۲ شب تا ۱۲ شب فردا)
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {items.map((item, idx) => {
                  const color = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                  return (
                    <span
                      key={item.summary.dateKey}
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-lg border ${color.badge} text-slate-700 dark:text-slate-200`}
                    >
                      <span className={`w-2 h-2 rounded-full ${color.dot}`} />
                      <span>{formatPersianDate(item.summary.dateKey)}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Interactive Hour Tooltip Readout */}
            <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 rounded-xl px-3.5 py-2 tabular-nums">
              {hoveredHour !== null ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    ساعت {PERSIAN_HOUR_PADDED[hoveredHour]} تا{' '}
                    {PERSIAN_HOUR_PADDED[hoveredHour + 1]}:
                  </span>
                  {items.map((item, idx) => {
                    const color = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                    const hData = item.hourlyBreakdown[hoveredHour];
                    return (
                      <span key={item.summary.dateKey} className="inline-flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${color.dot}`} />
                        <span>{formatPersianDate(item.summary.dateKey)}:</span>
                        <strong className={color.text}>
                          {formatDurationPersian(hData?.focusedSeconds ?? 0)}
                        </strong>
                      </span>
                    );
                  })}
                </div>
              ) : (
                <span>نشانگر را روی هر ساعت ببرید تا مقایسه دقیق همان ساعت بین روزها نمایش داده شود</span>
              )}
            </div>

            <div className="overflow-x-auto pb-1" dir="ltr">
              <div className="min-w-[740px]">
                <div className="grid grid-cols-[repeat(24,minmax(0,1fr))] gap-1.5 items-end h-44 pt-2 px-1 border-b border-slate-200 dark:border-slate-800">
                  {Array.from({ length: 24 }, (_, hour) => (
                    <button
                      key={hour}
                      type="button"
                      onMouseEnter={() => setHoveredHour(hour)}
                      onFocus={() => setHoveredHour(hour)}
                      onMouseLeave={() => setHoveredHour(null)}
                      aria-label={`مقایسه ساعت ${PERSIAN_HOUR_SHORT[hour]}`}
                      className="group h-full flex flex-col justify-end items-center focus:outline-none"
                    >
                      <div className="w-full h-36 bg-slate-100/80 dark:bg-slate-800/70 rounded-md border border-slate-200/70 dark:border-slate-700/80 px-0.5 pt-1 flex items-end justify-center gap-0.5 group-hover:border-indigo-400 dark:group-hover:border-indigo-500 transition-colors">
                        {items.map((item, idx) => {
                          const color = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                          const hData = item.hourlyBreakdown[hour];
                          const hasFocus = (hData?.focusedSeconds ?? 0) > 0;
                          const heightPct = hasFocus
                            ? Math.max(6, hData.fillPercent)
                            : 0;
                          return (
                            <div
                              key={item.summary.dateKey}
                              className={`flex-1 rounded-t-xs transition-[height,background-color] duration-200 ${
                                hasFocus ? color.bar : 'bg-transparent'
                              }`}
                              style={{ height: `${heightPct}%` }}
                            />
                          );
                        })}
                      </div>
                      <span className="mt-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
                        {PERSIAN_HOUR_SHORT[hour]}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Stacked Continuous Timeline Strips per Day */}
                <div className="mt-3 space-y-1.5 px-1">
                  {items.map((item, idx) => {
                    const color = COMPARE_PALETTE[idx % COMPARE_PALETTE.length];
                    return (
                      <div key={item.summary.dateKey} className="space-y-0.5">
                        <div className="flex items-center justify-end gap-1.5 text-[10px] text-slate-500 dark:text-slate-400" dir="rtl">
                          <span className={`w-1.5 h-1.5 rounded-full ${color.dot}`} />
                          <span>{formatPersianDate(item.summary.dateKey)}</span>
                        </div>
                        <div className="relative h-3 bg-slate-100 dark:bg-slate-800 rounded-sm border border-slate-200/70 dark:border-slate-700/80 overflow-hidden">
                          {item.timelineBlocks.map((blk) => (
                            <div
                              key={blk.id}
                              title={`${blk.startLabel} تا ${blk.endLabel} (${blk.durationLabel})`}
                              className={`absolute top-0 bottom-0 rounded-xs ${color.bar}`}
                              style={{
                                left: `${blk.leftPct}%`,
                                width: `${blk.widthPct}%`,
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 tabular-nums">
                    <span dir="rtl">۱۲ شب (۰)</span>
                    <span dir="rtl">۶ صبح</span>
                    <span dir="rtl">۱۲ ظهر</span>
                    <span dir="rtl">۶ عصر</span>
                    <span dir="rtl">۱۲ شب فردا (۲۴)</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});

interface DailyHistorySectionProps {
  dailySummaries: DailyFocusSummary[];
  selectedDateKey: string;
  todayKey: string;
  isCompareMode: boolean;
  selectedCompareKeys: string[];
  compareError: string | null;
  onSelectDate: (dateKey: string) => void;
  onOpenDayInfo: (day: DailyFocusSummary) => void;
  onEnterCompareMode: (dateKey: string) => void;
  onToggleCompareKey: (dateKey: string) => void;
  onApplyCompare: () => void;
  onCancelCompare: () => void;
  onDeleteDay: (dateKey: string) => void;
}

const DailyHistorySection = memo(function DailyHistorySection({
  dailySummaries,
  selectedDateKey,
  todayKey,
  isCompareMode,
  selectedCompareKeys,
  compareError,
  onSelectDate,
  onOpenDayInfo,
  onEnterCompareMode,
  onToggleCompareKey,
  onApplyCompare,
  onCancelCompare,
  onDeleteDay,
}: DailyHistorySectionProps) {
  const [visibleCount, setVisibleCount] = useState(5);
  const visibleSummaries = useMemo(
    () => dailySummaries.slice(0, visibleCount),
    [dailySummaries, visibleCount]
  );
  const hasMore = visibleCount < dailySummaries.length;

  return (
    <section
      aria-label="گزارش روزانه ساعات متمرکز و غیرمتمرکز"
      className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            خلاصه روزانه ساعات کار و تمرکز
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            ({toPersianDigits(dailySummaries.length)} روز)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCompareMode && (
            <>
              <span className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-lg px-2.5 py-1 tabular-nums">
                {toPersianDigits(selectedCompareKeys.length)} روز انتخاب شده
              </span>
              <button
                type="button"
                data-testid="compare-cancel-btn"
                onClick={onCancelCompare}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                data-testid="compare-apply-btn"
                onClick={onApplyCompare}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors"
              >
                اعمال
              </button>
            </>
          )}
        </div>
      </div>

      {compareError && (
        <div
          role="alert"
          className="px-5 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400"
        >
          {compareError}
        </div>
      )}

      <div className="overflow-x-auto">
        {dailySummaries.length === 0 ? (
          <div className="py-10 px-4 text-center text-xs text-slate-400 dark:text-slate-500">
            هیچ روزی در تاریخچه ثبت نشده است. با شروع تایمر یا افزودن ساعت دستی، گزارش روزانه ایجاد می‌شود.
          </div>
        ) : (
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                {isCompareMode && (
                  <th className="py-2.5 px-3 font-medium w-10 text-center">انتخاب</th>
                )}
                <th className="py-2.5 px-4 font-medium">تاریخ</th>
                <th className="py-2.5 px-4 font-medium">تعداد نشست‌ها</th>
                <th className="py-2.5 px-4 font-medium">ساعات متمرکز (کارکرده)</th>
                <th className="py-2.5 px-4 font-medium">ساعات غیرمتمرکز</th>
                <th className="py-2.5 px-4 font-medium w-28"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
              {visibleSummaries.map((day) => {
                const isChecked = selectedCompareKeys.includes(day.dateKey);
                return (
                  <tr
                    key={day.dateKey}
                    data-testid={`daily-summary-row-${day.dateKey}`}
                    className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/70 cursor-pointer transition-colors ${
                      isCompareMode && isChecked
                        ? 'bg-indigo-50/60 dark:bg-indigo-950/30'
                        : day.dateKey === selectedDateKey
                          ? 'bg-slate-50 dark:bg-slate-800/50'
                          : ''
                    }`}
                    onClick={() => {
                      if (isCompareMode) {
                        onToggleCompareKey(day.dateKey);
                      } else {
                        onSelectDate(day.dateKey);
                      }
                    }}
                  >
                    {isCompareMode && (
                      <td
                        className="py-3 px-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          data-testid={`compare-checkbox-${day.dateKey}`}
                          checked={isChecked}
                          onChange={() => onToggleCompareKey(day.dateKey)}
                          aria-label={`انتخاب روز ${formatPersianDate(day.dateKey)} برای مقایسه`}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500 cursor-pointer accent-indigo-600"
                        />
                      </td>
                    )}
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
                    <td className="py-2 px-4">
                      {/* RTL row: 1st (rightmost) = Info, 2nd (left of Info) = Compare, 3rd (leftmost) = Delete */}
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          data-testid={`info-day-${day.dateKey}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenDayInfo(day);
                          }}
                          aria-label={`جزئیات ساعتی روز ${formatPersianDate(day.dateKey)}`}
                          title="نمایش نمودار ساعتی این روز"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 transition-colors"
                        >
                          <Info className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid={`compare-day-btn-${day.dateKey}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCompareMode) {
                              onToggleCompareKey(day.dateKey);
                            } else {
                              onEnterCompareMode(day.dateKey);
                            }
                          }}
                          aria-label={`مقایسه روز ${formatPersianDate(day.dateKey)}`}
                          title="مقایسه روزها"
                          className={`p-1.5 rounded-lg transition-colors ${
                            isCompareMode
                              ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60'
                              : 'text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
                          }`}
                        >
                          <GitCompareArrows className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid={`delete-day-${day.dateKey}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteDay(day.dateKey);
                          }}
                          aria-label={`حذف روز ${formatPersianDate(day.dateKey)}`}
                          title="حذف روز"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {hasMore && (
        <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center bg-slate-50/40 dark:bg-slate-800/30">
          <button
            type="button"
            data-testid="daily-history-show-more"
            onClick={() => setVisibleCount((prev) => prev + 5)}
            className="px-5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl shadow-2xs transition-colors"
          >
            نمایش بیشتر
          </button>
        </div>
      )}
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

  const [infoDayKey, setInfoDayKey] = useState<string | null>(null);
  const [isCompareMode, setIsCompareMode] = useState(false);
  const [selectedCompareKeys, setSelectedCompareKeys] = useState<string[]>([]);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);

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

  const todaySessions = useMemo(
    () => getSessionsIntersectingDay(sessions, todayKey),
    [sessions, todayKey]
  );

  // Overlay live today stats on persisted dailySummaries while respecting deleted/dismissed days
  const displayedDailySummaries = useMemo(() => {
    if (!dailySummaries.some((d) => d.dateKey === todayKey)) {
      return dailySummaries;
    }
    const liveToday = computeDailyFocusStats(
      todaySessions,
      todayKey,
      todayKey,
      nowMs,
      activeFocusedIntervals
    );
    return dailySummaries.map((d) => (d.dateKey === todayKey ? liveToday : d));
  }, [dailySummaries, todaySessions, todayKey, nowMs, activeFocusedIntervals]);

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

  const handleOpenDayInfo = useCallback((day: DailyFocusSummary) => {
    setInfoDayKey(day.dateKey);
  }, []);

  const handleCloseDayInfo = useCallback(() => {
    setInfoDayKey(null);
  }, []);

  const handleEnterCompareMode = useCallback((dateKey: string) => {
    setIsCompareMode(true);
    setSelectedCompareKeys([dateKey]);
    setCompareError(null);
  }, []);

  const handleToggleCompareKey = useCallback((dateKey: string) => {
    setCompareError(null);
    setSelectedCompareKeys((prev) =>
      prev.includes(dateKey) ? prev.filter((k) => k !== dateKey) : [...prev, dateKey]
    );
  }, []);

  const handleApplyCompare = useCallback(() => {
    if (selectedCompareKeys.length < 2) {
      setCompareError('لطفاً حداقل ۲ روز را برای مقایسه انتخاب کنید.');
      return;
    }
    setCompareError(null);
    setIsCompareModalOpen(true);
  }, [selectedCompareKeys.length]);

  const handleCancelCompare = useCallback(() => {
    setIsCompareMode(false);
    setSelectedCompareKeys([]);
    setCompareError(null);
    setIsCompareModalOpen(false);
  }, []);

  const summaryDateKeysSig = useMemo(
    () => dailySummaries.map((d) => d.dateKey).join('|'),
    [dailySummaries]
  );

  // Keep infoDayKey / selectedCompareKeys synced only when the available day keys change
  useEffect(() => {
    const available = new Set(summaryDateKeysSig ? summaryDateKeysSig.split('|') : []);
    if (infoDayKey && !available.has(infoDayKey)) {
      setInfoDayKey(null);
    }
    setSelectedCompareKeys((prev) => {
      const filtered = prev.filter((k) => available.has(k));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [summaryDateKeysSig, infoDayKey]);

  const infoDayData = useMemo(() => {
    if (!infoDayKey) return null;
    const summary = displayedDailySummaries.find((d) => d.dateKey === infoDayKey) ?? null;
    if (!summary) return null;
    const daySessionsList = getSessionsIntersectingDay(sessions, summary.dateKey);
    const activeForDay = summary.dateKey === todayKey ? activeFocusedIntervals : [];
    const breakdown = getHourlyBreakdownForSummary(
      summary,
      sessions,
      todayKey,
      activeForDay
    );
    const blocks = buildTimelineBlocksFromHourly(
      breakdown,
      daySessionsList,
      summary.dateKey,
      activeForDay
    );
    return { summary, daySessions: daySessionsList, hourlyBreakdown: breakdown, timelineBlocks: blocks };
  }, [infoDayKey, displayedDailySummaries, sessions, todayKey, activeFocusedIntervals]);

  const comparedDayItems = useMemo<ComparedDayItem[]>(() => {
    if (!isCompareModalOpen) return [];
    const selectedSet = new Set(selectedCompareKeys);
    return displayedDailySummaries
      .filter((d) => selectedSet.has(d.dateKey))
      .map((summary) => {
        const daySessionsList = getSessionsIntersectingDay(sessions, summary.dateKey);
        const activeForDay = summary.dateKey === todayKey ? activeFocusedIntervals : [];
        const breakdown = getHourlyBreakdownForSummary(
          summary,
          sessions,
          todayKey,
          activeForDay
        );
        const blocks = buildTimelineBlocksFromHourly(
          breakdown,
          daySessionsList,
          summary.dateKey,
          activeForDay
        );
        return { summary, hourlyBreakdown: breakdown, timelineBlocks: blocks };
      });
  }, [isCompareModalOpen, selectedCompareKeys, displayedDailySummaries, sessions, todayKey, activeFocusedIntervals]);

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
              className="h-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Hour (left) / Minute (right) Inputs */}
          <div className="w-full max-w-lg space-y-4">
            <div className="grid grid-cols-2 gap-3" dir="ltr">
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
                  value={String(timerState.inputMinutes).padStart(2, '0')}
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

        {/* Daily Breakdown History Table (persisted in JSON DB, with Info, Compare & Delete actions) */}
        <DailyHistorySection
          dailySummaries={displayedDailySummaries}
          selectedDateKey={selectedDateKey}
          todayKey={todayKey}
          isCompareMode={isCompareMode}
          selectedCompareKeys={selectedCompareKeys}
          compareError={compareError}
          onSelectDate={handleSelectDate}
          onOpenDayInfo={handleOpenDayInfo}
          onEnterCompareMode={handleEnterCompareMode}
          onToggleCompareKey={handleToggleCompareKey}
          onApplyCompare={handleApplyCompare}
          onCancelCompare={handleCancelCompare}
          onDeleteDay={onDeleteFocusDay}
        />
      </main>

      {/* Single-Day 24h Chart Info Modal */}
      <DayInfoModal
        day={infoDayData?.summary ?? null}
        hourlyBreakdown={infoDayData?.hourlyBreakdown ?? []}
        daySessions={infoDayData?.daySessions ?? []}
        timelineBlocks={infoDayData?.timelineBlocks ?? []}
        onClose={handleCloseDayInfo}
      />

      {/* Multi-Day Comparison Modal */}
      <CompareDaysModal
        isOpen={isCompareModalOpen}
        items={comparedDayItems}
        onClose={() => setIsCompareModalOpen(false)}
      />
    </div>
  );
});

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { toPersianDigits } from '../utils/boardLogic';
import {
  buildJalaliMonthCells,
  formatJalaliDateLabel,
  getTodayJalali,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAY_FULL,
  JALALI_WEEKDAY_SHORT,
  parseJalaliDateLabel,
  shiftJalaliMonth,
} from '../utils/jalali';

interface PersianDatePickerProps {
  value: string;
  onChange: (nextValue: string) => void;
  testId?: string;
  compact?: boolean;
}

const POPOVER_WIDTH = 272;
const POPOVER_ESTIMATED_HEIGHT = 310;

export function PersianDatePicker({
  value,
  onChange,
  testId = 'task-date-picker-btn',
  compact = false,
}: PersianDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const today = useMemo(() => getTodayJalali(), []);
  const parsedSelected = useMemo(() => parseJalaliDateLabel(value), [value]);

  const [viewYear, setViewYear] = useState<number>(parsedSelected?.jy ?? today.jy);
  const [viewMonth, setViewMonth] = useState<number>(parsedSelected?.jm ?? today.jm);
  const [position, setPosition] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  useEffect(() => {
    if (!isOpen) return;
    const base = parseJalaliDateLabel(value) ?? getTodayJalali();
    setViewYear(base.jy);
    setViewMonth(base.jm);
  }, [isOpen, value]);

  const updatePopoverPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const actualHeight = popoverRef.current?.offsetHeight || POPOVER_ESTIMATED_HEIGHT;

    let top = rect.bottom + 6;
    if (top + actualHeight > vh - 8 && rect.top - actualHeight - 6 >= 8) {
      top = rect.top - actualHeight - 6;
    } else if (top + actualHeight > vh - 8) {
      top = Math.max(8, vh - actualHeight - 8);
    }

    let left = rect.right - POPOVER_WIDTH;
    if (left < 8) {
      left = Math.min(rect.left, vw - POPOVER_WIDTH - 8);
    }
    if (left + POPOVER_WIDTH > vw - 8) {
      left = vw - POPOVER_WIDTH - 8;
    }
    left = Math.max(8, left);

    setPosition({ top, left });
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();
    const onResizeOrScroll = () => updatePopoverPosition();
    window.addEventListener('resize', onResizeOrScroll);
    window.addEventListener('scroll', onResizeOrScroll, true);
    return () => {
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll, true);
    };
  }, [isOpen, viewYear, viewMonth]);

  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  const cells = useMemo(
    () => buildJalaliMonthCells(viewYear, viewMonth, today),
    [viewYear, viewMonth, today]
  );

  const monthTitle = `${JALALI_MONTH_NAMES[viewMonth - 1]} ${toPersianDigits(viewYear)}`;
  const hasValue = value.trim().length > 0;

  const handleStepMonth = (delta: number) => {
    const next = shiftJalaliMonth(viewYear, viewMonth, delta);
    setViewYear(next.jy);
    setViewMonth(next.jm);
  };

  const handleSelectDay = (label: string) => {
    onChange(label);
    setIsOpen(false);
  };

  const handleSelectToday = () => {
    const current = getTodayJalali();
    onChange(formatJalaliDateLabel(current.jy, current.jm, current.jd));
    setIsOpen(false);
  };

  const handleClear = () => {
    onChange('');
    setIsOpen(false);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={hasValue ? `تاریخ: ${value}` : 'تاریخ'}
        title={hasValue ? `تاریخ انتخاب‌شده: ${value}` : 'انتخاب تاریخ از تقویم شمسی'}
        className={`inline-flex items-center gap-1 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[11px]'
        } font-medium ${
          hasValue
            ? 'border-blue-400/80 dark:border-blue-500/70 bg-blue-50/80 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-900/60'
            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
        }`}
      >
        <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span>{hasValue ? value : 'تاریخ'}</span>
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            data-no-drag="true"
            data-testid="persian-calendar-popover"
            role="dialog"
            aria-label="تقویم شمسی"
            dir="rtl"
            style={{ top: position.top, left: position.left, width: POPOVER_WIDTH }}
            className="fixed z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 text-slate-800 dark:text-slate-100 select-none"
          >
            {/* Calendar Month/Year Header */}
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2 border-b border-slate-100 dark:border-slate-800">
              <button
                type="button"
                data-testid="calendar-prev-month"
                onClick={() => handleStepMonth(-1)}
                aria-label="ماه قبل"
                title="ماه قبل"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <span
                data-testid="calendar-month-title"
                className="text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums"
              >
                {monthTitle}
              </span>

              <button
                type="button"
                data-testid="calendar-next-month"
                onClick={() => handleStepMonth(1)}
                aria-label="ماه بعد"
                title="ماه بعد"
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Headers (شنبه تا جمعه) */}
            <div className="grid grid-cols-7 gap-1 mb-1 text-center">
              {JALALI_WEEKDAY_SHORT.map((dayShort, idx) => (
                <span
                  key={dayShort}
                  title={JALALI_WEEKDAY_FULL[idx]}
                  className={`text-[11px] font-semibold py-1 ${
                    idx === 6
                      ? 'text-rose-500 dark:text-rose-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {dayShort}
                </span>
              ))}
            </div>

            {/* Month Days Grid */}
            <div className="grid grid-cols-7 gap-1 tabular-nums">
              {cells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`empty-${idx}`} className="h-8" aria-hidden="true" />;
                }

                const isSelected =
                  parsedSelected !== null &&
                  parsedSelected.jy === cell.jy &&
                  parsedSelected.jm === cell.jm &&
                  parsedSelected.jd === cell.jd;
                const isFriday = idx % 7 === 6;

                return (
                  <button
                    key={`${cell.jy}-${cell.jm}-${cell.jd}`}
                    type="button"
                    data-testid={`jalali-day-${cell.jy}-${cell.jm}-${cell.jd}`}
                    onClick={() => handleSelectDay(cell.label)}
                    aria-label={cell.label}
                    aria-pressed={isSelected}
                    className={`h-8 rounded-lg text-xs font-medium flex items-center justify-center transition-colors ${
                      isSelected
                        ? 'bg-[#131B2E] dark:bg-blue-600 text-white font-bold shadow-xs'
                        : cell.isToday
                          ? 'border border-blue-500 dark:border-blue-400 text-blue-600 dark:text-blue-400 font-bold hover:bg-blue-50 dark:hover:bg-blue-950/60'
                          : isFriday
                            ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {toPersianDigits(cell.jd)}
                  </button>
                );
              })}
            </div>

            {/* Footer Quick Actions */}
            <div className="flex items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                data-testid="calendar-today-btn"
                onClick={handleSelectToday}
                className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/60 rounded-lg transition-colors"
              >
                امروز
              </button>

              <div className="flex items-center gap-1">
                {hasValue && (
                  <button
                    type="button"
                    data-testid="calendar-clear-btn"
                    onClick={handleClear}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors"
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                    <span>پاک کردن</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  بستن
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

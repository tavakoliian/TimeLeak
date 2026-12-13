import { memo, useEffect, useMemo, useState } from 'react';
import { Calendar, Check, History, X } from 'lucide-react';
import { TaskPriority, WorkspaceState } from '../types/board';
import { toPersianDigits } from '../utils/boardLogic';
import { buildTaskHistoryByDay } from '../utils/historyLogic';

interface TaskHistoryDrawerProps {
  isOpen: boolean;
  workspace: WorkspaceState;
  onClose: () => void;
  onToggleTask: (boardId: string, taskId: string) => void;
}

const PRIORITY_RING: Record<TaskPriority, string> = {
  normal: 'border-slate-400 hover:border-blue-600 dark:border-slate-500 dark:hover:border-blue-400',
  medium: 'border-amber-400 hover:border-amber-500',
  high: 'border-rose-500 hover:border-rose-600',
};

export const TaskHistoryDrawer = memo(function TaskHistoryDrawer({
  isOpen,
  workspace,
  onClose,
  onToggleTask,
}: TaskHistoryDrawerProps) {
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setEntered(false);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      setEntered(true);
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const dayGroups = useMemo(
    () => (isOpen ? buildTaskHistoryByDay(workspace) : []),
    [isOpen, workspace]
  );

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-start"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-history-drawer-title"
      data-testid="task-history-drawer"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 bg-slate-900/50 dark:bg-black/70 transition-opacity duration-200 ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Right Slide-Out Drawer Panel */}
      <aside
        data-testid="task-history-panel"
        className={`relative z-10 h-full w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col transition-transform duration-200 ease-out ${
          entered ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-600 dark:text-blue-400 border border-blue-200/70 dark:border-blue-800/70 flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </span>
            <div>
              <h2
                id="task-history-drawer-title"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                تاریخچه کارها
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                کارهای اضافه‌شده به تفکیک هر روز
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="task-history-close-btn"
            onClick={onClose}
            aria-label="بستن تاریخچه"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto board-scroll px-5 py-5">
          {dayGroups.length === 0 ? (
            <div className="py-16 px-4 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 flex items-center justify-center mx-auto">
                <History className="w-6 h-6" />
              </div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                هنوز کاری ثبت نشده است.
              </p>
            </div>
          ) : (
            <div>
              {dayGroups.map((group) => (
                <section
                  key={group.dateKey}
                  data-testid={`history-day-${group.dateKey}`}
                >
                  {/* Day Date Header: Medium-sized refined badge showing only the date */}
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/85 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs">
                      <span
                        className="w-2 h-2 rounded-full bg-blue-600 dark:bg-blue-400 shrink-0"
                        aria-hidden="true"
                      />
                      <Calendar
                        className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
                        aria-hidden="true"
                      />
                      <h3
                        data-testid={`history-day-title-${group.dateKey}`}
                        className="text-[15px] font-bold text-slate-900 dark:text-slate-100 tabular-nums leading-none"
                      >
                        {group.dateLabel}
                      </h3>
                    </div>
                  </div>

                  {/* Completed Tasks First */}
                  {group.completedTasks.length > 0 && (
                    <div className="mb-3">
                      <div className="flex items-center gap-1.5 mb-2">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400">
                          <Check className="w-2.5 h-2.5 stroke-[2.5]" aria-hidden="true" />
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          کارهای انجام‌شده ({toPersianDigits(group.completedTasks.length)})
                        </span>
                      </div>

                      <ul
                        data-testid={`history-completed-list-${group.dateKey}`}
                        className="space-y-1.5"
                      >
                        {group.completedTasks.map((entry) => (
                          <li
                            key={entry.task.id}
                            data-testid={`history-task-item-${entry.task.id}`}
                            className="flex items-start gap-2.5 rounded-xl px-3 py-2 bg-emerald-50/45 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-900/40"
                          >
                            <button
                              type="button"
                              onClick={() => onToggleTask(entry.boardId, entry.task.id)}
                              aria-label={`علامت‌گذاری «${entry.task.title}» به عنوان انجام نشده`}
                              aria-pressed={true}
                              className="mt-0.5 w-4 h-4 rounded-full border-2 border-emerald-500 flex items-center justify-center bg-white dark:bg-slate-900 shrink-0"
                            >
                              <span className="w-2 h-2 rounded-full bg-emerald-500" />
                            </button>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-slate-500 dark:text-slate-400 line-through break-words">
                                  {entry.task.title}
                                </p>
                                {entry.categoryName && (
                                  <span
                                    data-testid={`history-task-category-${entry.task.id}`}
                                    className="shrink-0 mt-0.5 me-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap border bg-purple-100 dark:bg-purple-950/85 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-700/80"
                                  >
                                    {entry.categoryName}
                                  </span>
                                )}
                              </div>
                              <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 break-words">
                                {entry.boardName}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Uncompleted Tasks Below Completed */}
                  {group.pendingTasks.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1.5 mb-2">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-rose-100 dark:bg-rose-950/80 shrink-0">
                          <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400" aria-hidden="true" />
                        </span>
                        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                          کارهای انجام‌نشده ({toPersianDigits(group.pendingTasks.length)})
                        </span>
                      </div>

                      <ul
                        data-testid={`history-pending-list-${group.dateKey}`}
                        className="space-y-1.5"
                      >
                        {group.pendingTasks.map((entry) => (
                          <li
                            key={entry.task.id}
                            data-testid={`history-task-item-${entry.task.id}`}
                            className="flex items-start gap-2.5 rounded-xl px-3 py-2 bg-slate-50/80 dark:bg-slate-800/55 border border-slate-200/70 dark:border-slate-700/60"
                          >
                            <button
                              type="button"
                              onClick={() => onToggleTask(entry.boardId, entry.task.id)}
                              aria-label={`علامت‌گذاری «${entry.task.title}» به عنوان انجام شده`}
                              aria-pressed={false}
                              className={`mt-0.5 w-4 h-4 rounded-full border-2 bg-white dark:bg-slate-900 transition-colors shrink-0 ${
                                PRIORITY_RING[entry.task.priority]
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-slate-800 dark:text-slate-100 break-words">
                                  {entry.task.title}
                                </p>
                                {entry.categoryName && (
                                  <span
                                    data-testid={`history-task-category-${entry.task.id}`}
                                    className="shrink-0 mt-0.5 me-2 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap border bg-rose-100 dark:bg-rose-950/85 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700/80"
                                  >
                                    {entry.categoryName}
                                  </span>
                                )}
                              </div>
                              <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 break-words">
                                {entry.boardName}
                              </span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Horizontal Colored Separator Separating This Day From the Next Day */}
                  <div
                    data-testid={`history-day-divider-${group.dateKey}`}
                    aria-hidden="true"
                    className="my-6 flex items-center gap-2.5"
                  >
                    <div className="h-[2px] flex-1 rounded-full bg-gradient-to-l from-blue-200/30 via-blue-500/80 to-indigo-500/95 dark:from-slate-700/45 dark:via-blue-400/80 dark:to-indigo-400/95" />
                    <span className="flex items-center gap-1 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500/85 dark:bg-indigo-400/90" />
                      <span className="w-2.5 h-2.5 rotate-45 rounded-[2px] bg-gradient-to-br from-blue-500 to-indigo-500 dark:from-blue-400 dark:to-indigo-400 shadow-[0_0_8px_rgba(59,130,246,0.5)]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500/85 dark:bg-indigo-400/90" />
                    </span>
                    <div className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-blue-200/30 via-blue-500/80 to-indigo-500/95 dark:from-slate-700/45 dark:via-blue-400/80 dark:to-indigo-400/95" />
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
});

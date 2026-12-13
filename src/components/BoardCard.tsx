import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  GripVertical,
  MoreHorizontal,
  Pencil,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import { Board, TaskItem, TaskPriority } from '../types/board';
import {
  filterBoardTasks,
  getBoardCounts,
  TaskViewMode,
  toPersianDigits,
} from '../utils/boardLogic';
import { ProjectIconBadge } from './ProjectIconBadge';
import { PersianDatePicker } from './PersianDatePicker';

interface BoardCardProps {
  board: Board;
  searchQuery?: string;
  canReorder?: boolean;
  isDragging?: boolean;
  isDropTarget?: boolean;
  onCardPointerDown?: (
    boardId: string,
    boardName: string,
    e: React.PointerEvent<HTMLElement>
  ) => void;
  onCardClickCapture?: (e: React.MouseEvent<HTMLElement>) => void;
  onEditBoard: (board: Board) => void;
  onDeleteBoard: (board: Board) => void;
  onOpenNotes: (board: Board) => void;
  onSortTasks: (boardId: string) => void;
  onAddTask: (
    boardId: string,
    title: string,
    priority: TaskPriority,
    dueLabel?: string
  ) => string | undefined;
  onToggleTask: (boardId: string, taskId: string) => void;
  onUpdateTask: (
    boardId: string,
    taskId: string,
    title: string,
    priority: TaskPriority,
    dueLabel?: string
  ) => string | undefined;
  onDeleteTask: (boardId: string, taskId: string) => void;
}

const PRIORITY_RING: Record<TaskPriority, string> = {
  normal: 'border-slate-400 hover:border-blue-600',
  medium: 'border-amber-400 hover:border-amber-500',
  high: 'border-rose-500 hover:border-rose-600',
};

const PRIORITY_LABELS: Record<TaskPriority, string> = {
  normal: 'عادی',
  medium: 'مهم',
  high: 'فوری',
};

export const BoardCard = memo(function BoardCard({
  board,
  searchQuery = '',
  canReorder = false,
  isDragging = false,
  isDropTarget = false,
  onCardPointerDown,
  onCardClickCapture,
  onEditBoard,
  onDeleteBoard,
  onOpenNotes,
  onSortTasks,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
}: BoardCardProps) {
  const [taskView, setTaskView] = useState<TaskViewMode>('pending');
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('normal');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>('normal');
  const [editDue, setEditDue] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const counts = useMemo(() => getBoardCounts(board), [board]);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleTasks = useMemo(
    () => filterBoardTasks(board.tasks, taskView, searchQuery),
    [board.tasks, taskView, searchQuery]
  );

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onAddTask(board.id, newTaskTitle, newTaskPriority, newTaskDue);
    if (err) {
      setAddError(err);
      return;
    }
    setNewTaskTitle('');
    setNewTaskPriority('normal');
    setNewTaskDue('');
    setAddError(null);
    setTaskView('pending');
  };

  const startEditingTask = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setEditTitle(task.title);
    setEditPriority(task.priority);
    setEditDue(task.dueLabel ?? '');
    setEditError(null);
  };

  const handleSaveTaskEdit = (e: React.FormEvent, taskId: string) => {
    e.preventDefault();
    const err = onUpdateTask(board.id, taskId, editTitle, editPriority, editDue);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingTaskId(null);
    setEditError(null);
  };

  return (
    <article
      data-testid={`board-card-${board.id}`}
      data-reorder-id={board.id}
      onPointerDown={
        onCardPointerDown ? (e) => onCardPointerDown(board.id, board.name, e) : undefined
      }
      onClickCapture={onCardClickCapture}
      className={`bg-white dark:bg-slate-900 rounded-2xl flex flex-col overflow-hidden transition-[transform,opacity,box-shadow,border-color] ${
        isDragging
          ? 'opacity-50 scale-[0.985] border border-dashed border-slate-400 dark:border-slate-500 shadow-none'
          : isDropTarget
            ? 'border border-blue-400 dark:border-blue-500 ring-2 ring-blue-500/80 bg-blue-50/20 dark:bg-blue-950/30 shadow-[0_8px_24px_rgba(37,99,235,0.12)]'
            : 'border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] dark:hover:shadow-[0_4px_14px_rgba(0,0,0,0.35)]'
      }`}
    >
      {/* Card Header: Full Title + Counts on right, Note + Menu on left (never truncates title) */}
      <div
        className={`px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-white dark:bg-slate-900 ${
          canReorder ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Right Zone: Grip + Icon + Full Board Title + Counts */}
        <div className="flex-1 flex flex-wrap items-center gap-2 min-w-0">
          {canReorder && (
            <span
              className="text-slate-300 dark:text-slate-600 hover:text-slate-500 dark:hover:text-slate-400 transition-colors shrink-0 touch-none"
              aria-hidden="true"
              title="برای جابجایی بکشید"
            >
              <GripVertical className="w-3.5 h-3.5" />
            </span>
          )}
          <ProjectIconBadge color={board.color} icon={board.icon} size="sm" />
          <h2
            data-testid={`board-title-${board.id}`}
            className="text-[14px] font-bold text-slate-800 dark:text-slate-100 leading-snug break-words"
          >
            {board.name}
          </h2>

          {/* Task Counts: Uncompleted (Red, Right) & Completed (Green, Left) */}
          <div className="flex items-center gap-1 shrink-0 tabular-nums ms-1">
            <button
              type="button"
              onClick={() => setTaskView('pending')}
              data-testid={`board-pending-count-${board.id}`}
              title={`نمایش کارهای انجام نشده (${toPersianDigits(counts.pending)})`}
              aria-label={`نمایش کارهای انجام نشده ${board.name} (${toPersianDigits(counts.pending)})`}
              aria-pressed={taskView === 'pending'}
              className={`inline-flex items-center justify-center min-w-[22px] px-1.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                taskView === 'pending'
                  ? 'bg-rose-100 dark:bg-rose-950/90 text-rose-700 dark:text-rose-200 border border-rose-300 dark:border-rose-700 ring-1 ring-rose-300/60 dark:ring-rose-700/60'
                  : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/60 hover:bg-rose-100/80 dark:hover:bg-rose-900/60'
              }`}
            >
              {toPersianDigits(counts.pending)}
            </button>

            <button
              type="button"
              onClick={() => setTaskView('completed')}
              data-testid={`board-done-count-${board.id}`}
              title={`نمایش کارهای انجام شده (${toPersianDigits(counts.completed)})`}
              aria-label={`نمایش کارهای انجام شده ${board.name} (${toPersianDigits(counts.completed)})`}
              aria-pressed={taskView === 'completed'}
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${
                taskView === 'completed'
                  ? 'bg-emerald-100 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-300/60 dark:ring-emerald-700/60'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/60'
              }`}
            >
              <Check className="w-2.5 h-2.5 stroke-[2.5]" aria-hidden="true" />
              <span>{toPersianDigits(counts.completed)}</span>
            </button>
          </div>
        </div>

        {/* Left Zone: Note Button + Board Options Menu */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onOpenNotes(board)}
            aria-label={`یادداشت برد ${board.name}`}
            title="یادداشت‌های این برد"
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors shrink-0 ${
              board.notes.length > 0
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200/60 dark:border-slate-700'
            }`}
          >
            <StickyNote className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>یادداشت</span>
            {board.notes.length > 0 && (
              <span className="font-bold tabular-nums">
                ({toPersianDigits(board.notes.length)})
              </span>
            )}
          </button>

          <div className="flex items-center justify-end relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={`گزینه‌های برد ${board.name}`}
              aria-expanded={menuOpen}
              title="گزینه‌های برد"
              className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute left-0 top-full mt-1 z-20 w-40 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg py-1 text-xs"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onSortTasks(board.id);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                  <span>مرتب‌سازی کارها</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onEditBoard(board);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-slate-400" />
                  <span>ویرایش برد</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onDeleteBoard(board);
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف برد</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Card Body: Task List */}
      <div className="flex-1 min-h-[250px] max-h-[320px] overflow-y-auto board-scroll px-3.5 py-2.5">
        {visibleTasks.length === 0 ? (
          <div className="h-full min-h-[210px] flex items-center justify-center text-xs text-slate-400 dark:text-slate-500 select-none">
            {normalizedQuery
              ? 'کاری با این عبارت یافت نشد'
              : taskView === 'completed'
                ? 'کار انجام‌شده‌ای نیست'
                : 'کار بازی نیست'}
          </div>
        ) : (
          <ul className="space-y-1.5">
            {visibleTasks.map((task) => {
              const isEditing = editingTaskId === task.id;

              if (isEditing) {
                return (
                  <li
                    key={task.id}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/80 p-2.5 space-y-2"
                  >
                    <form onSubmit={(e) => handleSaveTaskEdit(e, task.id)} className="space-y-2">
                      <input
                        type="text"
                        autoFocus
                        value={editTitle}
                        onChange={(e) => {
                          setEditTitle(e.target.value);
                          if (editError) setEditError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingTaskId(null);
                          }
                        }}
                        aria-label="ویرایش عنوان کار"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-blue-500/30"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          {(['normal', 'medium', 'high'] as TaskPriority[]).map((prio) => (
                            <button
                              key={prio}
                              type="button"
                              onClick={() => setEditPriority(prio)}
                              className={`px-2 py-0.5 text-[11px] rounded-md border transition-colors ${
                                editPriority === prio
                                  ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                              }`}
                            >
                              {PRIORITY_LABELS[prio]}
                            </button>
                          ))}
                        </div>

                        <PersianDatePicker
                          value={editDue}
                          onChange={setEditDue}
                          testId={`edit-task-date-btn-${task.id}`}
                          compact
                        />
                      </div>

                      {editError && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400" role="alert">
                          {editError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingTaskId(null)}
                          className="px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-600"
                        >
                          انصراف
                        </button>
                        <button
                          type="submit"
                          className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
                        >
                          ذخیره
                        </button>
                      </div>
                    </form>
                  </li>
                );
              }

              return (
                <li
                  key={task.id}
                  className="group flex items-start justify-between gap-2 rounded-xl px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleTask(board.id, task.id)}
                      aria-label={
                        task.completed
                          ? `علامت‌گذاری «${task.title}» به عنوان انجام نشده`
                          : `علامت‌گذاری «${task.title}» به عنوان انجام شده`
                      }
                      aria-pressed={task.completed}
                      className="mt-0.5 w-5 h-5 flex items-center justify-center shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-blue-500"
                    >
                      {task.completed ? (
                        <span className="w-4 h-4 rounded-full border-2 border-emerald-500 flex items-center justify-center bg-white dark:bg-slate-900">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        </span>
                      ) : (
                        <span
                          className={`w-4 h-4 rounded-full border-2 transition-colors bg-white dark:bg-slate-900 ${
                            PRIORITY_RING[task.priority]
                          }`}
                        />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[13px] leading-relaxed break-words ${
                          task.completed
                            ? 'text-slate-400 dark:text-slate-500 line-through'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        <span>{task.title}</span>
                        {task.dueLabel && (
                          <span
                            data-testid={`task-due-label-${task.id}`}
                            className={`inline-block ms-2.5 px-2 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap tabular-nums border ${
                              task.completed
                                ? 'bg-rose-50/70 dark:bg-rose-950/40 text-rose-400 dark:text-rose-400/80 border-rose-200/70 dark:border-rose-800/50'
                                : 'bg-rose-100 dark:bg-rose-950/85 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700/80'
                            }`}
                          >
                            {task.dueLabel}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Edit & Delete Task Actions */}
                  <div className="flex items-center gap-0.5 shrink-0 opacity-75 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => startEditingTask(task)}
                      aria-label={`ویرایش کار ${task.title}`}
                      title="ویرایش کار"
                      className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(board.id, task.id)}
                      aria-label={`حذف کار ${task.title}`}
                      title="حذف کار"
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Card Footer: + افزودن کار... */}
      <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 px-3.5 py-2">
        {isAddingTask ? (
          <form onSubmit={handleAddSubmit} className="space-y-2 py-1">
            <input
              type="text"
              autoFocus
              value={newTaskTitle}
              onChange={(e) => {
                setNewTaskTitle(e.target.value);
                if (addError) setAddError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsAddingTask(false);
                  setNewTaskDue('');
                  setAddError(null);
                }
              }}
              placeholder="عنوان کار جدید را بنویسید..."
              aria-label={`عنوان کار جدید در برد ${board.name}`}
              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-900/15 dark:focus:ring-blue-500/30"
            />

            {addError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400" role="alert">
                {addError}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(['normal', 'medium', 'high'] as TaskPriority[]).map((prio) => (
                  <button
                    key={prio}
                    type="button"
                    onClick={() => setNewTaskPriority(prio)}
                    className={`px-2 py-0.5 text-[11px] rounded-md border transition-colors ${
                      newTaskPriority === prio
                        ? 'bg-slate-900 dark:bg-blue-600 text-white border-slate-900 dark:border-blue-600'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {PRIORITY_LABELS[prio]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingTask(false);
                    setNewTaskTitle('');
                    setNewTaskDue('');
                    setAddError(null);
                  }}
                  aria-label="لغو افزودن کار"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <PersianDatePicker
                  value={newTaskDue}
                  onChange={setNewTaskDue}
                  testId={`add-task-date-btn-${board.id}`}
                />
                <button
                  type="submit"
                  className="px-3 py-1 text-[11px] font-semibold text-white bg-[#131B2E] dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors"
                >
                  افزودن
                </button>
              </div>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setIsAddingTask(true)}
            aria-label={`افزودن کار جدید به ${board.name}`}
            className="w-full flex items-center gap-1.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>افزودن کار...</span>
          </button>
        )}
      </div>
    </article>
  );
});

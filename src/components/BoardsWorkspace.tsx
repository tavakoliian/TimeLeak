import { memo, useCallback, useMemo, useState } from 'react';
import { ArrowRight, FolderPlus, GripVertical, Plus, Search } from 'lucide-react';
import { Board, Category, TaskPriority } from '../types/board';
import { getCategoryCounts, toPersianDigits } from '../utils/boardLogic';
import { useDragReorder } from '../utils/useDragReorder';
import { BoardCard } from './BoardCard';
import { ProjectIconBadge } from './ProjectIconBadge';

interface BoardsWorkspaceProps {
  category: Category;
  boards: Board[];
  onBackToCategories: () => void;
  onOpenCreateBoard: () => void;
  onEditBoard: (board: Board) => void;
  onDeleteBoard: (board: Board) => void;
  onOpenNotes: (board: Board) => void;
  onReorderBoards: (categoryId: string, fromBoardId: string, toBoardId: string) => void;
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

export const BoardsWorkspace = memo(function BoardsWorkspace({
  category,
  boards,
  onBackToCategories,
  onOpenCreateBoard,
  onEditBoard,
  onDeleteBoard,
  onOpenNotes,
  onReorderBoards,
  onSortTasks,
  onAddTask,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
}: BoardsWorkspaceProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const categoryStats = useMemo(
    () => getCategoryCounts(category.id, boards),
    [category.id, boards]
  );

  const filteredBoards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return boards;
    return boards.filter(
      (board) =>
        board.name.toLowerCase().includes(q) ||
        board.tasks.some((t) => t.title.toLowerCase().includes(q))
    );
  }, [boards, searchQuery]);

  const canReorder = filteredBoards.length > 1;

  const handleReorder = useCallback(
    (fromBoardId: string, toBoardId: string) => {
      onReorderBoards(category.id, fromBoardId, toBoardId);
    },
    [category.id, onReorderBoards]
  );

  const {
    draggingId,
    draggingLabel,
    overId,
    ghostRef,
    handleItemPointerDown,
    handleItemClickCapture,
  } = useDragReorder({
    onReorder: handleReorder,
    disabled: !canReorder,
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F8]">
      {/* Top Bar matching reference screenshot */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 py-2.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Right Zone: Back button + Category Brand + Column selector (5 4 3 2 1) */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onBackToCategories}
              aria-label="بازگشت به دسته‌بندی‌ها"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>دسته‌بندی‌ها</span>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <ProjectIconBadge color={category.color} icon={category.icon} size="md" />
              <h1 className="text-base font-bold text-slate-900 whitespace-nowrap">
                {category.name}
              </h1>
            </div>
          </div>

          {/* Center Zone: Search */}
          <div className="relative flex-1 max-w-xs min-w-[180px]">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجو در بردها و کارها..."
              aria-label="جستجو در بردها و کارها"
              className="w-full pr-8 pl-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50/70 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          {/* Left Zone: Summary + Primary CTA (+ پروژه جدید) */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 tabular-nums whitespace-nowrap">
              <span>{toPersianDigits(categoryStats.boardCount)} برد</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 font-medium">
                {toPersianDigits(categoryStats.completed)} انجام‌شده
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-rose-600 font-medium">
                {toPersianDigits(categoryStats.pending)} باز
              </span>
            </div>

            <button
              type="button"
              onClick={onOpenCreateBoard}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#131B2E] hover:bg-slate-800 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>پروژه جدید</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Boards Grid */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-4 lg:px-6 py-5">
        {boards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center max-w-md mx-auto mt-10 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
              <FolderPlus className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 mb-1.5">
              هنوز بردی در این دسته‌بندی ساخته نشده است
            </h2>
            <p className="text-xs text-slate-500 mb-5 leading-relaxed">
              برای مدیریت کارهای این بخش، اولین برد یا پروژه خود را ایجاد کنید و لیست کارها و یادداشت‌ها را در آن قرار دهید.
            </p>
            <button
              type="button"
              onClick={onOpenCreateBoard}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#131B2E] hover:bg-slate-800 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>ایجاد اولین پروژه</span>
            </button>
          </div>
        ) : filteredBoards.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center max-w-md mx-auto mt-8">
            <p className="text-sm text-slate-600 mb-3">
              هیچ برد یا کاری مطابق با «{searchQuery}» یافت نشد.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              پاک کردن جستجو
            </button>
          </div>
        ) : (
          <div className="grid gap-4 items-start grid-cols-1 md:grid-cols-2">
            {filteredBoards.map((board) => (
              <BoardCard
                key={board.id}
                board={board}
                searchQuery={searchQuery}
                canReorder={canReorder}
                isDragging={draggingId === board.id}
                isDropTarget={overId === board.id && draggingId !== board.id}
                onCardPointerDown={handleItemPointerDown}
                onCardClickCapture={handleItemClickCapture}
                onEditBoard={onEditBoard}
                onDeleteBoard={onDeleteBoard}
                onOpenNotes={onOpenNotes}
                onSortTasks={onSortTasks}
                onAddTask={onAddTask}
                onToggleTask={onToggleTask}
                onUpdateTask={onUpdateTask}
                onDeleteTask={onDeleteTask}
              />
            ))}
          </div>
        )}
      </main>

      {draggingId && (
        <div
          ref={ghostRef}
          aria-hidden="true"
          className="fixed top-0 left-0 z-50 pointer-events-none flex items-center gap-2 px-3 py-2 rounded-xl bg-[#131B2E] text-white text-xs font-semibold shadow-xl border border-slate-700/80 max-w-[220px]"
        >
          <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="truncate">{draggingLabel}</span>
        </div>
      )}
    </div>
  );
});

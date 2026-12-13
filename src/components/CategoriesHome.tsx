import { memo, useMemo } from 'react';
import {
  ArrowLeft,
  Check,
  FolderKanban,
  GripVertical,
  History,
  Layers,
  Moon,
  Pencil,
  Plus,
  Sun,
  Timer,
  Trash2,
} from 'lucide-react';
import { Board, Category } from '../types/board';
import { getBoardCounts, toPersianDigits } from '../utils/boardLogic';
import { useDragReorder } from '../utils/useDragReorder';
import { ProjectIconBadge, renderIconByKey } from './ProjectIconBadge';

interface CategoriesHomeProps {
  categories: Category[];
  boards: Board[];
  isTimerRunning?: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectCategory: (categoryId: string) => void;
  onOpenCreateCategory: () => void;
  onEditCategory: (category: Category) => void;
  onDeleteCategory: (category: Category) => void;
  onReorderCategories: (fromCategoryId: string, toCategoryId: string) => void;
  onOpenTimer: () => void;
  onOpenHistory: () => void;
}

export const CategoriesHome = memo(function CategoriesHome({
  categories,
  boards,
  isTimerRunning = false,
  theme,
  onToggleTheme,
  onSelectCategory,
  onOpenCreateCategory,
  onEditCategory,
  onDeleteCategory,
  onReorderCategories,
  onOpenTimer,
  onOpenHistory,
}: CategoriesHomeProps) {
  const canReorder = categories.length > 1;
  const { draggingId, draggingLabel, overId, ghostRef, getItemProps } =
    useDragReorder({
      onReorder: onReorderCategories,
      ignoreInteractiveSelector: 'input, textarea, select, [data-no-drag="true"]',
      disabled: !canReorder,
    });

  const { totalCompleted, totalPending, categoryDataMap } = useMemo(() => {
    let completedSum = 0;
    let pendingSum = 0;
    const map = new Map<
      string,
      { boards: Board[]; completed: number; pending: number }
    >();

    for (let i = 0; i < boards.length; i++) {
      const b = boards[i];
      const c = getBoardCounts(b);
      completedSum += c.completed;
      pendingSum += c.pending;

      let entry = map.get(b.categoryId);
      if (!entry) {
        entry = { boards: [], completed: 0, pending: 0 };
        map.set(b.categoryId, entry);
      }
      entry.boards.push(b);
      entry.completed += c.completed;
      entry.pending += c.pending;
    }

    return {
      totalCompleted: completedSum,
      totalPending: pendingSum,
      categoryDataMap: map,
    };
  }, [boards]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F8] dark:bg-slate-950 transition-colors">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 py-2.5">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <span
              className="inline-flex items-center justify-center shrink-0 shadow-xs w-8 h-8 rounded-lg bg-[#131B2E] dark:bg-blue-600 text-white"
              aria-hidden="true"
            >
              {renderIconByKey('grid', 'w-4 h-4')}
            </span>
            <span className="text-base font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              نمای کار
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenTimer}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                isTimerRunning
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100 dark:hover:bg-emerald-900/70'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              <Timer className="w-4 h-4" aria-hidden="true" />
              <span>زمان‌سنج</span>
            </button>

            <button
              type="button"
              data-testid="open-history-btn"
              onClick={onOpenHistory}
              className="relative inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200/80 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700"
            >
              <span
                aria-hidden="true"
                data-testid="history-beacon-ring"
                className="history-beacon-ring pointer-events-none absolute -inset-[2px] rounded-[14px] border-2 border-amber-500 dark:border-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.55)] dark:shadow-[0_0_10px_rgba(251,191,36,0.6)]"
              />
              <History className="w-4 h-4" aria-hidden="true" />
              <span>تاریخچه</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              data-testid="theme-toggle-btn"
              aria-label={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
              title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenCreateCategory}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#131B2E] dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-xl shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>دسته‌بندی جدید</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 lg:px-6 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-1">
              دسته‌بندی پروژه‌ها و بردها
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              روی هر دسته‌بندی کلیک کنید تا بردها و لیست کارهای مربوط به آن را مدیریت کنید.
            </p>
          </div>

          <div className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>{toPersianDigits(categories.length)} دسته‌بندی</span>
            <span aria-hidden="true">·</span>
            <span>{toPersianDigits(boards.length)} برد</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
              {toPersianDigits(totalCompleted)} کار انجام‌شده
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-rose-600 dark:text-rose-400 font-medium">
              {toPersianDigits(totalPending)} کار باز
            </span>
          </div>
        </div>

        {categories.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center max-w-md mx-auto mt-10 shadow-xs">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-3">
              <Layers className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
              هنوز دسته‌بندی‌ای نساخته‌اید
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 leading-relaxed">
              برای شروع، یک دسته‌بندی ایجاد کنید و سپس بردها و لیست کارهای خود را داخل آن بسازید.
            </p>
            <button
              type="button"
              onClick={onOpenCreateCategory}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#131B2E] dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-xl transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>ایجاد اولین دسته‌بندی</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {categories.map((category) => {
              const entry = categoryDataMap.get(category.id);
              const categoryBoards = entry?.boards ?? [];
              const stats = {
                boardCount: categoryBoards.length,
                completed: entry?.completed ?? 0,
                pending: entry?.pending ?? 0,
              };

              const isDragging = draggingId === category.id;
              const isDropTarget = overId === category.id && draggingId !== category.id;

              return (
                <article
                  key={category.id}
                  data-testid={`category-card-${category.id}`}
                  {...getItemProps(category.id, category.name)}
                  className={`group bg-white dark:bg-slate-900 rounded-2xl transition-[transform,opacity,box-shadow,border-color] flex flex-col justify-between overflow-hidden ${
                    canReorder ? 'cursor-grab active:cursor-grabbing' : ''
                  } ${
                    isDragging
                      ? 'opacity-50 scale-[0.98] border border-dashed border-slate-400 dark:border-slate-500 shadow-none'
                      : isDropTarget
                        ? 'border border-blue-400 dark:border-blue-500 ring-2 ring-blue-500/80 bg-blue-50/20 dark:bg-blue-950/30 shadow-[0_8px_24px_rgba(37,99,235,0.12)]'
                        : 'border border-slate-200/90 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:shadow-[0_6px_18px_rgba(15,23,42,0.06)] dark:hover:shadow-[0_6px_18px_rgba(0,0,0,0.35)] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="p-5 pb-4">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {canReorder && (
                          <span
                            className="p-0.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-400 dark:group-hover:text-slate-400 transition-colors shrink-0 touch-none"
                            aria-hidden="true"
                            title="برای جابجایی بکشید"
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectCategory(category.id)}
                          className="flex items-center gap-3 text-right min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 dark:focus-visible:ring-blue-500 rounded-xl"
                        >
                          <ProjectIconBadge color={category.color} icon={category.icon} size="lg" />
                          <div className="min-w-0">
                            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                              {category.name}
                            </h2>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {toPersianDigits(stats.boardCount)} برد / پروژه
                            </span>
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          data-no-drag="true"
                          onClick={() => onEditCategory(category)}
                          aria-label={`ویرایش دسته‌بندی ${category.name}`}
                          title="ویرایش دسته‌بندی"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-no-drag="true"
                          onClick={() => onDeleteCategory(category)}
                          aria-label={`حذف دسته‌بندی ${category.name}`}
                          title="حذف دسته‌بندی"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {category.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed mb-4">
                        {category.description}
                      </p>
                    )}

                    {/* Mini preview of board names */}
                    {categoryBoards.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                        <FolderKanban className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {categoryBoards
                            .slice(0, 4)
                            .map((b) => b.name)
                            .join(' · ')}
                          {categoryBoards.length > 4
                            ? ` و ${toPersianDigits(categoryBoards.length - 4)} برد دیگر`
                            : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300 border border-rose-200/70 dark:border-rose-800/70">
                        {toPersianDigits(stats.pending)} انجام‌نشده
                      </span>

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70">
                        <Check className="w-3 h-3 stroke-[2.5]" aria-hidden="true" />
                        <span>{toPersianDigits(stats.completed)} انجام‌شده</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      data-no-drag="true"
                      onClick={() => onSelectCategory(category.id)}
                      aria-label={`ورود به دسته‌بندی ${category.name}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 transition-colors shrink-0"
                    >
                      <span>مشاهده بردها</span>
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {draggingId && (
        <div
          ref={ghostRef}
          aria-hidden="true"
          className="fixed top-0 left-0 z-50 pointer-events-none flex items-center gap-2 px-3 py-2 rounded-xl bg-[#131B2E] dark:bg-blue-600 text-white text-xs font-semibold shadow-xl border border-slate-700/80 dark:border-blue-400/40 max-w-[220px]"
        >
          <GripVertical className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="truncate">{draggingLabel}</span>
        </div>
      )}
    </div>
  );
});

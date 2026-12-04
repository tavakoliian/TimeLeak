import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board, Category, ColorTheme, IconKey, TaskPriority, WorkspaceState } from './types/board';
import { FocusSession } from './types/timer';
import {
  addBoardNote,
  addTask,
  createBoard,
  createCategory,
  deleteBoard,
  deleteBoardNote,
  deleteCategory,
  deleteTask,
  reorderBoardsInCategory,
  reorderCategories,
  sortBoardTasks,
  toggleTask,
  updateBoard,
  updateBoardNote,
  updateCategory,
  updateTask,
} from './utils/boardLogic';
import {
  loadActiveTimerState,
  loadFocusSessions,
  loadWorkspaceState,
  saveActiveTimerState,
  saveFocusSessions,
  saveWorkspaceState,
} from './utils/storage';
import {
  clampTimeInputs,
  deleteFocusSession,
  formatDurationPersian,
  recordFocusSession,
} from './utils/timerLogic';
import { CategoriesHome } from './components/CategoriesHome';
import { BoardsWorkspace } from './components/BoardsWorkspace';
import { EntityFormModal } from './components/EntityFormModal';
import { ConfirmModal } from './components/ConfirmModal';
import { BoardNotesModal } from './components/BoardNotesModal';
import { ActiveTimerState, TimerPage } from './components/TimerPage';

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.14;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.18, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.42);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio errors if autoplay blocked
  }
}

function triggerBrowserNotification(durationLabel: string) {
  try {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      new Notification('زمان تمرکز به پایان رسید', {
        body: `نشست ${durationLabel} با موفقیت ثبت شد.`,
      });
    }
  } catch {
    // Ignore notification restrictions inside iframes
  }
}

const INITIAL_TIMER_STATE: ActiveTimerState = {
  status: 'idle',
  inputHours: 0,
  inputMinutes: 25,
  inputSeconds: 0,
  plannedSeconds: 1500,
  remainingSeconds: 1500,
  startedAtMs: null,
  accumulatedFocusedMs: 0,
  lastResumeMs: null,
  focusedSegments: [],
  currentSegmentStartMs: null,
  label: '',
};

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => loadWorkspaceState());
  const workspaceRef = useRef<WorkspaceState>(workspace);
  workspaceRef.current = workspace;

  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() => loadFocusSessions());
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [isTimerOpen, setIsTimerOpen] = useState(false);

  const [timerState, setTimerState] = useState<ActiveTimerState>(() =>
    loadActiveTimerState(INITIAL_TIMER_STATE)
  );
  const timerStateRef = useRef<ActiveTimerState>(timerState);
  timerStateRef.current = timerState;
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);

  // Category modal state
  const [categoryModal, setCategoryModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    target?: Category;
  }>({ isOpen: false, mode: 'create' });

  // Board modal state
  const [boardModal, setBoardModal] = useState<{
    isOpen: boolean;
    mode: 'create' | 'edit';
    target?: Board;
  }>({ isOpen: false, mode: 'create' });

  // Delete confirmation modal
  const [confirmDelete, setConfirmDelete] = useState<{
    type: 'category' | 'board';
    id: string;
    name: string;
  } | null>(null);

  // Notes modal active board id
  const [notesBoardId, setNotesBoardId] = useState<string | null>(null);

  useEffect(() => {
    saveWorkspaceState(workspace);
  }, [workspace]);

  useEffect(() => {
    saveFocusSessions(focusSessions);
  }, [focusSessions]);

  // Persist active/paused timer state without writing on every 1s remainingSeconds tick
  useEffect(() => {
    saveActiveTimerState(timerStateRef.current);
  }, [
    timerState.status,
    timerState.inputHours,
    timerState.inputMinutes,
    timerState.inputSeconds,
    timerState.plannedSeconds,
    timerState.startedAtMs,
    timerState.accumulatedFocusedMs,
    timerState.lastResumeMs,
    timerState.focusedSegments,
    timerState.currentSegmentStartMs,
    timerState.label,
  ]);

  // Adaptive countdown timer:
  // - Ticks 1/sec aligned to second boundaries ONLY when TimerPage is open and tab is visible
  // - When TimerPage is closed or tab is hidden, schedules a single completion timeout (0 idle wakeups)
  useEffect(() => {
    if (timerState.status !== 'running' || timerState.lastResumeMs === null) {
      return;
    }

    let timeoutId: number | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const current = timerStateRef.current;
      if (current.status !== 'running' || current.lastResumeMs === null) return;

      const now = Date.now();
      const totalFocusedMs = current.accumulatedFocusedMs + (now - current.lastResumeMs);
      const remainingMs = current.plannedSeconds * 1000 - totalFocusedMs;
      const remaining = Math.max(0, current.plannedSeconds - Math.floor(totalFocusedMs / 1000));

      if (remaining <= 0 || remainingMs <= 0) {
        const remainingAtSegmentStartMs = Math.max(
          0,
          current.plannedSeconds * 1000 - current.accumulatedFocusedMs
        );
        const segmentsToSave: [number, number][] = [...current.focusedSegments];
        if (current.currentSegmentStartMs !== null) {
          const exactCompletionMs = Math.min(
            now,
            current.currentSegmentStartMs + remainingAtSegmentStartMs
          );
          segmentsToSave.push([
            current.currentSegmentStartMs,
            Math.max(current.currentSegmentStartMs + 1000, exactCompletionMs),
          ]);
        } else if (segmentsToSave.length === 0) {
          const fallbackStart = current.startedAtMs ?? now - current.plannedSeconds * 1000;
          segmentsToSave.push([
            fallbackStart,
            Math.max(fallbackStart + 1000, fallbackStart + current.plannedSeconds * 1000),
          ]);
        }

        setFocusSessions((oldSessions) => {
          let next = oldSessions;
          for (const [segStart, segEnd] of segmentsToSave) {
            next = recordFocusSession(next, {
              startedAtMs: segStart,
              endedAtMs: segEnd,
              plannedSeconds: current.plannedSeconds,
              status: 'completed',
              label: current.label,
            });
          }
          return next;
        });

        const durationText = formatDurationPersian(current.plannedSeconds);
        setCompletionNotice(
          `زمان تمرکز (${durationText}) به پایان رسید و در جدول تمرکز ذخیره شد.`
        );
        playCompletionChime();
        triggerBrowserNotification(durationText);

        setTimerState((prev) => ({
          ...prev,
          status: 'idle',
          remainingSeconds: prev.plannedSeconds,
          startedAtMs: null,
          accumulatedFocusedMs: 0,
          lastResumeMs: null,
          focusedSegments: [],
          currentSegmentStartMs: null,
        }));
        return;
      }

      const isVisible = typeof document === 'undefined' || !document.hidden;
      if (isTimerOpen && isVisible && remaining !== current.remainingSeconds) {
        setTimerState((prev) =>
          prev.status === 'running'
            ? {
                ...prev,
                remainingSeconds: remaining,
              }
            : prev
        );
      }

      const nextDelay =
        isTimerOpen && isVisible
          ? Math.min(
              remainingMs + 20,
              Math.max(50, 1000 - (totalFocusedMs % 1000) + 15)
            )
          : Math.min(2147483647, Math.max(50, remainingMs + 20));

      timeoutId = window.setTimeout(tick, nextDelay);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && isTimerOpen) {
        if (timeoutId !== null) window.clearTimeout(timeoutId);
        tick();
      }
    };

    tick();
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [timerState.status, timerState.lastResumeMs, isTimerOpen]);

  const activeCategory = useMemo(
    () =>
      activeCategoryId
        ? workspace.categories.find((c) => c.id === activeCategoryId) ?? null
        : null,
    [activeCategoryId, workspace.categories]
  );

  const activeCategoryBoards = useMemo(
    () =>
      activeCategory
        ? workspace.boards.filter((b) => b.categoryId === activeCategory.id)
        : [],
    [activeCategory, workspace.boards]
  );

  const notesBoard = useMemo(
    () =>
      notesBoardId ? workspace.boards.find((b) => b.id === notesBoardId) ?? null : null,
    [notesBoardId, workspace.boards]
  );

  // Timer handlers (stable references via timerStateRef)
  const handleUpdateTimerInputs = useCallback(
    (hours: number, minutes: number, seconds: number, label: string) => {
      const clamped = clampTimeInputs(hours, minutes, seconds);
      setTimerState((prev) => ({
        ...prev,
        inputHours: clamped.hours,
        inputMinutes: clamped.minutes,
        inputSeconds: clamped.seconds,
        plannedSeconds: clamped.totalSeconds,
        remainingSeconds: clamped.totalSeconds,
        label,
      }));
    },
    []
  );

  const handleStartTimer = useCallback(() => {
    const current = timerStateRef.current;
    const clamped = clampTimeInputs(
      current.inputHours,
      current.inputMinutes,
      current.inputSeconds
    );
    if (clamped.totalSeconds <= 0) return;

    if (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      Notification.requestPermission().catch(() => {});
    }

    const now = Date.now();
    setCompletionNotice(null);
    setTimerState((prev) => ({
      ...prev,
      status: 'running',
      plannedSeconds: clamped.totalSeconds,
      remainingSeconds: clamped.totalSeconds,
      startedAtMs: now,
      accumulatedFocusedMs: 0,
      lastResumeMs: now,
      focusedSegments: [],
      currentSegmentStartMs: now,
    }));
  }, []);

  const handlePauseTimer = useCallback(() => {
    const now = Date.now();
    setTimerState((prev) => {
      if (prev.status !== 'running' || prev.lastResumeMs === null) return prev;
      const accumulated = prev.accumulatedFocusedMs + (now - prev.lastResumeMs);
      const remaining = Math.max(0, prev.plannedSeconds - Math.floor(accumulated / 1000));
      const nextSegments: [number, number][] =
        prev.currentSegmentStartMs !== null && now > prev.currentSegmentStartMs
          ? [...prev.focusedSegments, [prev.currentSegmentStartMs, now]]
          : prev.focusedSegments;
      return {
        ...prev,
        status: 'paused',
        accumulatedFocusedMs: accumulated,
        lastResumeMs: null,
        focusedSegments: nextSegments,
        currentSegmentStartMs: null,
        remainingSeconds: remaining,
      };
    });
  }, []);

  const handleResumeTimer = useCallback(() => {
    const now = Date.now();
    setTimerState((prev) => {
      if (prev.status !== 'paused') return prev;
      return {
        ...prev,
        status: 'running',
        lastResumeMs: now,
        currentSegmentStartMs: now,
      };
    });
  }, []);

  const handleStopAndSaveTimer = useCallback(() => {
    const current = timerStateRef.current;
    const now = Date.now();
    const segmentsToSave: [number, number][] = [...current.focusedSegments];
    if (current.status === 'running' && current.currentSegmentStartMs !== null) {
      segmentsToSave.push([
        current.currentSegmentStartMs,
        Math.max(current.currentSegmentStartMs + 1000, now),
      ]);
    } else if (segmentsToSave.length === 0) {
      const fallbackStart = current.startedAtMs ?? now - 1000;
      segmentsToSave.push([fallbackStart, Math.max(fallbackStart + 1000, now)]);
    }

    setFocusSessions((prev) => {
      let next = prev;
      for (const [segStart, segEnd] of segmentsToSave) {
        next = recordFocusSession(next, {
          startedAtMs: segStart,
          endedAtMs: segEnd,
          plannedSeconds: current.plannedSeconds,
          status: 'stopped',
          label: current.label,
        });
      }
      return next;
    });

    const clamped = clampTimeInputs(
      current.inputHours,
      current.inputMinutes,
      current.inputSeconds
    );
    setTimerState((prev) => ({
      ...prev,
      status: 'idle',
      plannedSeconds: clamped.totalSeconds,
      remainingSeconds: clamped.totalSeconds,
      startedAtMs: null,
      accumulatedFocusedMs: 0,
      lastResumeMs: null,
      focusedSegments: [],
      currentSegmentStartMs: null,
    }));
  }, []);

  const handleResetTimer = useCallback(() => {
    const current = timerStateRef.current;
    const clamped = clampTimeInputs(
      current.inputHours,
      current.inputMinutes,
      current.inputSeconds
    );
    setTimerState((prev) => ({
      ...prev,
      status: 'idle',
      plannedSeconds: clamped.totalSeconds,
      remainingSeconds: clamped.totalSeconds,
      startedAtMs: null,
      accumulatedFocusedMs: 0,
      lastResumeMs: null,
      focusedSegments: [],
      currentSegmentStartMs: null,
    }));
  }, []);

  const handleDismissNotice = useCallback(() => setCompletionNotice(null), []);
  const handleDeleteSession = useCallback(
    (id: string) => setFocusSessions((prev) => deleteFocusSession(prev, id)),
    []
  );
  const handleCloseTimer = useCallback(() => setIsTimerOpen(false), []);
  const handleOpenTimer = useCallback(() => setIsTimerOpen(true), []);

  // Category handlers
  const handleSubmitCategory = useCallback(
    (values: {
      name: string;
      description?: string;
      color: ColorTheme;
      icon: IconKey;
    }) => {
      if (categoryModal.mode === 'create') {
        const result = createCategory(workspaceRef.current, values);
        if (result.error) return result.error;
        workspaceRef.current = result.state;
        setWorkspace(result.state);
        return undefined;
      } else if (categoryModal.target) {
        const result = updateCategory(workspaceRef.current, categoryModal.target.id, values);
        if (result.error) return result.error;
        workspaceRef.current = result.state;
        setWorkspace(result.state);
        return undefined;
      }
      return undefined;
    },
    [categoryModal]
  );

  // Board handlers
  const handleSubmitBoard = useCallback(
    (values: {
      name: string;
      color: ColorTheme;
      icon: IconKey;
    }) => {
      if (boardModal.mode === 'create' && activeCategory) {
        const result = createBoard(workspaceRef.current, {
          categoryId: activeCategory.id,
          name: values.name,
          color: values.color,
          icon: values.icon,
        });
        if (result.error) return result.error;
        workspaceRef.current = result.state;
        setWorkspace(result.state);
        return undefined;
      } else if (boardModal.mode === 'edit' && boardModal.target) {
        const result = updateBoard(workspaceRef.current, boardModal.target.id, {
          name: values.name,
          color: values.color,
          icon: values.icon,
        });
        if (result.error) return result.error;
        workspaceRef.current = result.state;
        setWorkspace(result.state);
        return undefined;
      }
      return undefined;
    },
    [boardModal, activeCategory]
  );

  // Confirm deletion handler
  const handleConfirmDelete = useCallback(() => {
    if (!confirmDelete) return;
    if (confirmDelete.type === 'category') {
      setWorkspace((prev) => deleteCategory(prev, confirmDelete.id));
      if (activeCategoryId === confirmDelete.id) {
        setActiveCategoryId(null);
      }
    } else {
      setWorkspace((prev) => deleteBoard(prev, confirmDelete.id));
      if (notesBoardId === confirmDelete.id) {
        setNotesBoardId(null);
      }
    }
    setConfirmDelete(null);
  }, [confirmDelete, activeCategoryId, notesBoardId]);

  // Task handlers (stable via workspaceRef)
  const handleAddTask = useCallback(
    (boardId: string, title: string, priority: TaskPriority, dueLabel?: string) => {
      const result = addTask(workspaceRef.current, boardId, { title, priority, dueLabel });
      if (result.error) return result.error;
      workspaceRef.current = result.state;
      setWorkspace(result.state);
      return undefined;
    },
    []
  );

  const handleToggleTask = useCallback((boardId: string, taskId: string) => {
    setWorkspace((prev) => toggleTask(prev, boardId, taskId));
  }, []);

  const handleUpdateTask = useCallback(
    (
      boardId: string,
      taskId: string,
      title: string,
      priority: TaskPriority,
      dueLabel?: string
    ) => {
      const result = updateTask(workspaceRef.current, boardId, taskId, {
        title,
        priority,
        dueLabel,
      });
      if (result.error) return result.error;
      workspaceRef.current = result.state;
      setWorkspace(result.state);
      return undefined;
    },
    []
  );

  const handleDeleteTask = useCallback((boardId: string, taskId: string) => {
    setWorkspace((prev) => deleteTask(prev, boardId, taskId));
  }, []);

  const handleSortTasks = useCallback((boardId: string) => {
    setWorkspace((prev) => sortBoardTasks(prev, boardId));
  }, []);

  // Note handlers (stable via workspaceRef)
  const handleAddNote = useCallback((boardId: string, title: string, content: string) => {
    const result = addBoardNote(workspaceRef.current, boardId, { title, content });
    if (result.error) return result.error;
    workspaceRef.current = result.state;
    setWorkspace(result.state);
    return undefined;
  }, []);

  const handleUpdateNote = useCallback(
    (boardId: string, noteId: string, title: string, content: string) => {
      const result = updateBoardNote(workspaceRef.current, boardId, noteId, {
        title,
        content,
      });
      if (result.error) return result.error;
      workspaceRef.current = result.state;
      setWorkspace(result.state);
      return undefined;
    },
    []
  );

  const handleDeleteNote = useCallback((boardId: string, noteId: string) => {
    setWorkspace((prev) => deleteBoardNote(prev, boardId, noteId));
  }, []);

  const handleBackToCategories = useCallback(() => setActiveCategoryId(null), []);
  const handleOpenCreateBoard = useCallback(
    () => setBoardModal({ isOpen: true, mode: 'create' }),
    []
  );
  const handleEditBoard = useCallback(
    (board: Board) => setBoardModal({ isOpen: true, mode: 'edit', target: board }),
    []
  );
  const handleDeleteBoard = useCallback(
    (board: Board) => setConfirmDelete({ type: 'board', id: board.id, name: board.name }),
    []
  );
  const handleOpenNotes = useCallback((board: Board) => setNotesBoardId(board.id), []);
  const handleCloseNotes = useCallback(() => setNotesBoardId(null), []);

  const handleSelectCategory = useCallback((id: string) => setActiveCategoryId(id), []);
  const handleOpenCreateCategory = useCallback(
    () => setCategoryModal({ isOpen: true, mode: 'create' }),
    []
  );
  const handleEditCategory = useCallback(
    (category: Category) => setCategoryModal({ isOpen: true, mode: 'edit', target: category }),
    []
  );
  const handleDeleteCategory = useCallback(
    (category: Category) =>
      setConfirmDelete({ type: 'category', id: category.id, name: category.name }),
    []
  );

  const handleReorderCategories = useCallback(
    (fromCategoryId: string, toCategoryId: string) => {
      setWorkspace((prev) => reorderCategories(prev, fromCategoryId, toCategoryId));
    },
    []
  );

  const handleReorderBoards = useCallback(
    (categoryId: string, fromBoardId: string, toBoardId: string) => {
      setWorkspace((prev) =>
        reorderBoardsInCategory(prev, categoryId, fromBoardId, toBoardId)
      );
    },
    []
  );

  return (
    <>
      {isTimerOpen ? (
        <TimerPage
          sessions={focusSessions}
          timerState={timerState}
          completionNotice={completionNotice}
          onDismissNotice={handleDismissNotice}
          onUpdateInputs={handleUpdateTimerInputs}
          onStartTimer={handleStartTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onStopAndSaveTimer={handleStopAndSaveTimer}
          onResetTimer={handleResetTimer}
          onDeleteSession={handleDeleteSession}
          onBackToCategories={handleCloseTimer}
        />
      ) : activeCategory ? (
        <BoardsWorkspace
          category={activeCategory}
          boards={activeCategoryBoards}
          onBackToCategories={handleBackToCategories}
          onOpenCreateBoard={handleOpenCreateBoard}
          onEditBoard={handleEditBoard}
          onDeleteBoard={handleDeleteBoard}
          onOpenNotes={handleOpenNotes}
          onReorderBoards={handleReorderBoards}
          onSortTasks={handleSortTasks}
          onAddTask={handleAddTask}
          onToggleTask={handleToggleTask}
          onUpdateTask={handleUpdateTask}
          onDeleteTask={handleDeleteTask}
        />
      ) : (
        <CategoriesHome
          categories={workspace.categories}
          boards={workspace.boards}
          isTimerRunning={timerState.status === 'running'}
          onSelectCategory={handleSelectCategory}
          onOpenCreateCategory={handleOpenCreateCategory}
          onEditCategory={handleEditCategory}
          onDeleteCategory={handleDeleteCategory}
          onReorderCategories={handleReorderCategories}
          onOpenTimer={handleOpenTimer}
        />
      )}

      {/* Category Create / Edit Modal */}
      <EntityFormModal
        isOpen={categoryModal.isOpen}
        mode={categoryModal.mode}
        entityType="category"
        initialName={categoryModal.target?.name ?? ''}
        initialDescription={categoryModal.target?.description ?? ''}
        initialColor={categoryModal.target?.color ?? 'slate'}
        initialIcon={categoryModal.target?.icon ?? 'layers'}
        onClose={() => setCategoryModal({ isOpen: false, mode: 'create' })}
        onSubmit={handleSubmitCategory}
      />

      {/* Board Create / Edit Modal */}
      <EntityFormModal
        isOpen={boardModal.isOpen}
        mode={boardModal.mode}
        entityType="board"
        initialName={boardModal.target?.name ?? ''}
        initialColor={boardModal.target?.color ?? 'blue'}
        initialIcon={boardModal.target?.icon ?? 'grid'}
        onClose={() => setBoardModal({ isOpen: false, mode: 'create' })}
        onSubmit={handleSubmitBoard}
      />

      {/* Board Notes Modal */}
      <BoardNotesModal
        board={notesBoard}
        onClose={handleCloseNotes}
        onAddNote={handleAddNote}
        onUpdateNote={handleUpdateNote}
        onDeleteNote={handleDeleteNote}
      />

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDelete)}
        title={confirmDelete?.type === 'category' ? 'حذف دسته‌بندی' : 'حذف برد / پروژه'}
        message={
          confirmDelete?.type === 'category'
            ? `آیا از حذف دسته‌بندی «${confirmDelete?.name}» مطمئن هستید؟ تمامی بردها و کارهای داخل این دسته‌بندی نیز حذف خواهند شد.`
            : `آیا از حذف برد «${confirmDelete?.name}» و تمامی کارها و یادداشت‌های آن مطمئن هستید؟`
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

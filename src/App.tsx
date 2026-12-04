import { useEffect, useRef, useState } from 'react';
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
  sortBoardTasks,
  toggleTask,
  updateBoard,
  updateBoardNote,
  updateCategory,
  updateTask,
} from './utils/boardLogic';
import {
  loadFocusSessions,
  loadWorkspaceState,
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
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() => loadFocusSessions());
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [isTimerOpen, setIsTimerOpen] = useState(false);

  const [timerState, setTimerState] = useState<ActiveTimerState>(INITIAL_TIMER_STATE);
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

  // Countdown tick effect
  useEffect(() => {
    if (timerState.status !== 'running' || timerState.lastResumeMs === null) {
      return;
    }

    const intervalId = window.setInterval(() => {
      const current = timerStateRef.current;
      if (current.status !== 'running' || current.lastResumeMs === null) return;

      const now = Date.now();
      const totalFocusedMs = current.accumulatedFocusedMs + (now - current.lastResumeMs);
      const remaining = Math.max(0, current.plannedSeconds - Math.floor(totalFocusedMs / 1000));

      if (remaining <= 0) {
        const segmentsToSave: [number, number][] = [...current.focusedSegments];
        if (current.currentSegmentStartMs !== null) {
          segmentsToSave.push([
            current.currentSegmentStartMs,
            Math.max(current.currentSegmentStartMs + 1000, now),
          ]);
        } else if (segmentsToSave.length === 0) {
          const fallbackStart = current.startedAtMs ?? now - current.plannedSeconds * 1000;
          segmentsToSave.push([fallbackStart, Math.max(fallbackStart + 1000, now)]);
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

      if (remaining !== current.remainingSeconds) {
        setTimerState((prev) =>
          prev.status === 'running'
            ? {
                ...prev,
                remainingSeconds: remaining,
              }
            : prev
        );
      }
    }, 250);

    return () => window.clearInterval(intervalId);
  }, [timerState.status, timerState.lastResumeMs]);

  const activeCategory = activeCategoryId
    ? workspace.categories.find((c) => c.id === activeCategoryId) ?? null
    : null;

  const activeCategoryBoards = activeCategory
    ? workspace.boards.filter((b) => b.categoryId === activeCategory.id)
    : [];

  const notesBoard = notesBoardId
    ? workspace.boards.find((b) => b.id === notesBoardId) ?? null
    : null;

  // Timer handlers
  const handleUpdateTimerInputs = (
    hours: number,
    minutes: number,
    seconds: number,
    label: string
  ) => {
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
  };

  const handleStartTimer = () => {
    const clamped = clampTimeInputs(
      timerState.inputHours,
      timerState.inputMinutes,
      timerState.inputSeconds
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
  };

  const handlePauseTimer = () => {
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
  };

  const handleResumeTimer = () => {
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
  };

  const handleStopAndSaveTimer = () => {
    const now = Date.now();
    const segmentsToSave: [number, number][] = [...timerState.focusedSegments];
    if (timerState.status === 'running' && timerState.currentSegmentStartMs !== null) {
      segmentsToSave.push([
        timerState.currentSegmentStartMs,
        Math.max(timerState.currentSegmentStartMs + 1000, now),
      ]);
    } else if (segmentsToSave.length === 0) {
      const fallbackStart = timerState.startedAtMs ?? now - 1000;
      segmentsToSave.push([fallbackStart, Math.max(fallbackStart + 1000, now)]);
    }

    setFocusSessions((prev) => {
      let next = prev;
      for (const [segStart, segEnd] of segmentsToSave) {
        next = recordFocusSession(next, {
          startedAtMs: segStart,
          endedAtMs: segEnd,
          plannedSeconds: timerState.plannedSeconds,
          status: 'stopped',
          label: timerState.label,
        });
      }
      return next;
    });

    const clamped = clampTimeInputs(
      timerState.inputHours,
      timerState.inputMinutes,
      timerState.inputSeconds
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
  };

  const handleResetTimer = () => {
    const clamped = clampTimeInputs(
      timerState.inputHours,
      timerState.inputMinutes,
      timerState.inputSeconds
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
  };

  // Category handlers
  const handleSubmitCategory = (values: {
    name: string;
    description?: string;
    color: ColorTheme;
    icon: IconKey;
  }) => {
    if (categoryModal.mode === 'create') {
      const result = createCategory(workspace, values);
      if (result.error) return result.error;
      setWorkspace(result.state);
      return undefined;
    } else if (categoryModal.target) {
      const result = updateCategory(workspace, categoryModal.target.id, values);
      if (result.error) return result.error;
      setWorkspace(result.state);
      return undefined;
    }
    return undefined;
  };

  // Board handlers
  const handleSubmitBoard = (values: {
    name: string;
    color: ColorTheme;
    icon: IconKey;
  }) => {
    if (boardModal.mode === 'create' && activeCategory) {
      const result = createBoard(workspace, {
        categoryId: activeCategory.id,
        name: values.name,
        color: values.color,
        icon: values.icon,
      });
      if (result.error) return result.error;
      setWorkspace(result.state);
      return undefined;
    } else if (boardModal.mode === 'edit' && boardModal.target) {
      const result = updateBoard(workspace, boardModal.target.id, {
        name: values.name,
        color: values.color,
        icon: values.icon,
      });
      if (result.error) return result.error;
      setWorkspace(result.state);
      return undefined;
    }
    return undefined;
  };

  // Confirm deletion handler
  const handleConfirmDelete = () => {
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
  };

  // Task handlers
  const handleAddTask = (
    boardId: string,
    title: string,
    priority: TaskPriority,
    dueLabel?: string
  ) => {
    const result = addTask(workspace, boardId, { title, priority, dueLabel });
    if (result.error) return result.error;
    setWorkspace(result.state);
    return undefined;
  };

  const handleToggleTask = (boardId: string, taskId: string) => {
    setWorkspace((prev) => toggleTask(prev, boardId, taskId));
  };

  const handleUpdateTask = (
    boardId: string,
    taskId: string,
    title: string,
    priority: TaskPriority,
    dueLabel?: string
  ) => {
    const result = updateTask(workspace, boardId, taskId, { title, priority, dueLabel });
    if (result.error) return result.error;
    setWorkspace(result.state);
    return undefined;
  };

  const handleDeleteTask = (boardId: string, taskId: string) => {
    setWorkspace((prev) => deleteTask(prev, boardId, taskId));
  };

  // Note handlers
  const handleAddNote = (boardId: string, title: string, content: string) => {
    const result = addBoardNote(workspace, boardId, { title, content });
    if (result.error) return result.error;
    setWorkspace(result.state);
    return undefined;
  };

  const handleUpdateNote = (boardId: string, noteId: string, title: string, content: string) => {
    const result = updateBoardNote(workspace, boardId, noteId, { title, content });
    if (result.error) return result.error;
    setWorkspace(result.state);
    return undefined;
  };

  const handleDeleteNote = (boardId: string, noteId: string) => {
    setWorkspace((prev) => deleteBoardNote(prev, boardId, noteId));
  };

  return (
    <>
      {isTimerOpen ? (
        <TimerPage
          sessions={focusSessions}
          timerState={timerState}
          completionNotice={completionNotice}
          onDismissNotice={() => setCompletionNotice(null)}
          onUpdateInputs={handleUpdateTimerInputs}
          onStartTimer={handleStartTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onStopAndSaveTimer={handleStopAndSaveTimer}
          onResetTimer={handleResetTimer}
          onDeleteSession={(id) => setFocusSessions((prev) => deleteFocusSession(prev, id))}
          onBackToCategories={() => setIsTimerOpen(false)}
        />
      ) : activeCategory ? (
        <BoardsWorkspace
          category={activeCategory}
          boards={activeCategoryBoards}
          onBackToCategories={() => setActiveCategoryId(null)}
          onOpenCreateBoard={() => setBoardModal({ isOpen: true, mode: 'create' })}
          onEditBoard={(board) => setBoardModal({ isOpen: true, mode: 'edit', target: board })}
          onDeleteBoard={(board) =>
            setConfirmDelete({ type: 'board', id: board.id, name: board.name })
          }
          onOpenNotes={(board) => setNotesBoardId(board.id)}
          onSortTasks={(boardId) =>
            setWorkspace((prev) => sortBoardTasks(prev, boardId))
          }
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
          onSelectCategory={(id) => setActiveCategoryId(id)}
          onOpenCreateCategory={() => setCategoryModal({ isOpen: true, mode: 'create' })}
          onEditCategory={(category) =>
            setCategoryModal({ isOpen: true, mode: 'edit', target: category })
          }
          onDeleteCategory={(category) =>
            setConfirmDelete({ type: 'category', id: category.id, name: category.name })
          }
          onOpenTimer={() => setIsTimerOpen(true)}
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
        onClose={() => setNotesBoardId(null)}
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

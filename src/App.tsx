import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board, Category, ColorTheme, IconKey, TaskPriority, WorkspaceState } from './types/board';
import { DailyFocusSummary, FocusSession } from './types/timer';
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
  fetchDatabaseSnapshot,
  loadActiveTimerState,
  loadDailySummaries,
  loadDismissedFocusDays,
  loadFocusSessions,
  loadWorkspaceState,
  persistActiveTimerToServer,
  persistDailySummariesToServer,
  persistFocusSessionsToServer,
  persistWorkspaceToServer,
  saveDismissedFocusDays,
} from './utils/storage';
import {
  addManualFocusRange,
  clampTimeInputs,
  deleteSessionsForDay,
  formatDurationPersian,
  formatPersianDate,
  reconcileDailySummaries,
  recordFocusSession,
  toLocalDateKey,
} from './utils/timerLogic';
import { CategoriesHome } from './components/CategoriesHome';
import { BoardsWorkspace } from './components/BoardsWorkspace';
import { EntityFormModal } from './components/EntityFormModal';
import { ConfirmModal } from './components/ConfirmModal';
import { BoardNotesModal } from './components/BoardNotesModal';
import { ActiveTimerState, ManualRangeParams, TimerPage } from './components/TimerPage';
import { TaskHistoryDrawer } from './components/TaskHistoryDrawer';

const THEME_STORAGE_KEY = 'nema_theme_v1';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (document.documentElement.classList.contains('dark')) return 'dark';
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

function getActiveFocusedIntervals(
  state: ActiveTimerState,
  nowMs: number
): [number, number][] {
  if (
    state.status === 'running' &&
    state.currentSegmentStartMs !== null &&
    nowMs > state.currentSegmentStartMs
  ) {
    return [...state.focusedSegments, [state.currentSegmentStartMs, nowMs]];
  }
  return state.focusedSegments;
}

function areDailySummariesEqual(
  a: DailyFocusSummary[],
  b: DailyFocusSummary[]
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].dateKey !== b[i].dateKey ||
      a[i].focusedSeconds !== b[i].focusedSeconds ||
      a[i].unfocusedSeconds !== b[i].unfocusedSeconds ||
      a[i].sessionCount !== b[i].sessionCount
    ) {
      return false;
    }
    const ah = a[i].hourlyBreakdown;
    const bh = b[i].hourlyBreakdown;
    if ((ah?.length ?? 0) !== (bh?.length ?? 0)) return false;
    if (ah && bh) {
      for (let h = 0; h < ah.length; h++) {
        if (ah[h].focusedSeconds !== bh[h].focusedSeconds) return false;
      }
    }
  }
  return true;
}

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
  inputHours: 1,
  inputMinutes: 5,
  inputSeconds: 20,
  plannedSeconds: 3920,
  remainingSeconds: 3920,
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

  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);

  const [focusSessions, setFocusSessions] = useState<FocusSession[]>(() => loadFocusSessions());
  const focusSessionsRef = useRef<FocusSession[]>(focusSessions);
  focusSessionsRef.current = focusSessions;

  const [dailySummaries, setDailySummaries] = useState<DailyFocusSummary[]>(() =>
    loadDailySummaries()
  );
  const dailySummariesRef = useRef<DailyFocusSummary[]>(dailySummaries);
  dailySummariesRef.current = dailySummaries;

  const dismissedDateKeysRef = useRef<string[]>(loadDismissedFocusDays());

  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null);
  const [isTimerOpen, setIsTimerOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const [timerState, setTimerState] = useState<ActiveTimerState>(() =>
    loadActiveTimerState(INITIAL_TIMER_STATE)
  );
  const timerStateRef = useRef<ActiveTimerState>(timerState);
  timerStateRef.current = timerState;
  const [completionNotice, setCompletionNotice] = useState<string | null>(null);
  const [isDbLoaded, setIsDbLoaded] = useState(false);

  const lastPersistedWorkspaceRef = useRef<WorkspaceState | null>(null);
  const lastPersistedFocusRef = useRef<FocusSession[] | null>(null);
  const lastPersistedDailySummariesRef = useRef<DailyFocusSummary[] | null>(null);
  const hydratedTimerRef = useRef<ActiveTimerState | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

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

  // Delete confirmation modal across all entities
  type ConfirmDeleteTarget =
    | { type: 'category'; id: string; name: string }
    | { type: 'board'; id: string; name: string }
    | { type: 'task'; boardId: string; taskId: string; name: string }
    | { type: 'note'; boardId: string; noteId: string; name: string }
    | { type: 'focus-day'; dateKey: string; name: string };

  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteTarget | null>(null);

  // Notes modal active board id
  const [notesBoardId, setNotesBoardId] = useState<string | null>(null);

  // Hydrate initial state from server-side JSON database files
  useEffect(() => {
    let active = true;
    fetchDatabaseSnapshot(INITIAL_TIMER_STATE)
      .then((snapshot) => {
        if (!active) return;
        const now = Date.now();
        const todayKey = toLocalDateKey(new Date(now));
        const activeIntervals = getActiveFocusedIntervals(snapshot.activeTimer, now);
        const reconciledSummaries = reconcileDailySummaries(
          snapshot.dailySummaries,
          snapshot.focusSessions,
          todayKey,
          now,
          activeIntervals,
          dismissedDateKeysRef.current
        );

        lastPersistedWorkspaceRef.current = snapshot.workspace;
        lastPersistedFocusRef.current = snapshot.focusSessions;
        lastPersistedDailySummariesRef.current = areDailySummariesEqual(
          snapshot.dailySummaries,
          reconciledSummaries
        )
          ? reconciledSummaries
          : snapshot.dailySummaries;
        hydratedTimerRef.current = snapshot.activeTimer;

        workspaceRef.current = snapshot.workspace;
        focusSessionsRef.current = snapshot.focusSessions;
        dailySummariesRef.current = reconciledSummaries;
        timerStateRef.current = snapshot.activeTimer;

        setWorkspace(snapshot.workspace);
        setFocusSessions(snapshot.focusSessions);
        setDailySummaries(reconciledSummaries);
        setTimerState(snapshot.activeTimer);
        setIsDbLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setIsDbLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isDbLoaded || workspace === lastPersistedWorkspaceRef.current) return;
    lastPersistedWorkspaceRef.current = workspace;
    persistWorkspaceToServer(workspace);
  }, [workspace, isDbLoaded]);

  useEffect(() => {
    if (!isDbLoaded || focusSessions === lastPersistedFocusRef.current) return;
    lastPersistedFocusRef.current = focusSessions;
    persistFocusSessionsToServer(focusSessions);
  }, [focusSessions, isDbLoaded]);

  useEffect(() => {
    if (!isDbLoaded || dailySummaries === lastPersistedDailySummariesRef.current) return;
    lastPersistedDailySummariesRef.current = dailySummaries;
    persistDailySummariesToServer(dailySummaries);
  }, [dailySummaries, isDbLoaded]);

  // Persist active/paused timer state without writing on every 1s remainingSeconds tick
  useEffect(() => {
    if (!isDbLoaded) return;
    if (hydratedTimerRef.current === timerStateRef.current) {
      hydratedTimerRef.current = null;
      return;
    }
    hydratedTimerRef.current = null;
    persistActiveTimerToServer(timerStateRef.current);
  }, [
    isDbLoaded,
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

        let nextSessions = focusSessionsRef.current;
        for (const [segStart, segEnd] of segmentsToSave) {
          nextSessions = recordFocusSession(nextSessions, {
            startedAtMs: segStart,
            endedAtMs: segEnd,
            plannedSeconds: current.plannedSeconds,
            status: 'completed',
            label: current.label,
          });
        }
        const todayKey = toLocalDateKey(new Date(now));
        const affectedKeys = new Set<string>([todayKey]);
        for (const [segStart, segEnd] of segmentsToSave) {
          affectedKeys.add(toLocalDateKey(new Date(segStart)));
          affectedKeys.add(toLocalDateKey(new Date(segEnd)));
        }
        dismissedDateKeysRef.current = dismissedDateKeysRef.current.filter(
          (k) => !affectedKeys.has(k)
        );
        saveDismissedFocusDays(dismissedDateKeysRef.current);

        focusSessionsRef.current = nextSessions;
        setFocusSessions(nextSessions);

        const nextSummaries = reconcileDailySummaries(
          dailySummariesRef.current,
          nextSessions,
          todayKey,
          now,
          [],
          dismissedDateKeysRef.current
        );
        dailySummariesRef.current = nextSummaries;
        setDailySummaries(nextSummaries);

        const durationText = formatDurationPersian(current.plannedSeconds);
        setCompletionNotice(
          `زمان تمرکز (${durationText}) به پایان رسید و در گزارش تمرکز ذخیره شد.`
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
    const todayKey = toLocalDateKey(new Date(now));
    if (dismissedDateKeysRef.current.includes(todayKey)) {
      dismissedDateKeysRef.current = dismissedDateKeysRef.current.filter((k) => k !== todayKey);
      saveDismissedFocusDays(dismissedDateKeysRef.current);
      const nextSummaries = reconcileDailySummaries(
        dailySummariesRef.current,
        focusSessionsRef.current,
        todayKey,
        now,
        [],
        dismissedDateKeysRef.current
      );
      dailySummariesRef.current = nextSummaries;
      setDailySummaries(nextSummaries);
    }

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

    let nextSessions = focusSessionsRef.current;
    for (const [segStart, segEnd] of segmentsToSave) {
      nextSessions = recordFocusSession(nextSessions, {
        startedAtMs: segStart,
        endedAtMs: segEnd,
        plannedSeconds: current.plannedSeconds,
        status: 'stopped',
        label: current.label,
      });
    }

    const todayKey = toLocalDateKey(new Date(now));
    const affectedKeys = new Set<string>([todayKey]);
    for (const [segStart, segEnd] of segmentsToSave) {
      affectedKeys.add(toLocalDateKey(new Date(segStart)));
      affectedKeys.add(toLocalDateKey(new Date(segEnd)));
    }
    dismissedDateKeysRef.current = dismissedDateKeysRef.current.filter(
      (k) => !affectedKeys.has(k)
    );
    saveDismissedFocusDays(dismissedDateKeysRef.current);

    focusSessionsRef.current = nextSessions;
    setFocusSessions(nextSessions);

    const nextSummaries = reconcileDailySummaries(
      dailySummariesRef.current,
      nextSessions,
      todayKey,
      now,
      [],
      dismissedDateKeysRef.current
    );
    dailySummariesRef.current = nextSummaries;
    setDailySummaries(nextSummaries);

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

  const handleAddManualRange = useCallback((params: ManualRangeParams) => {
    const result = addManualFocusRange(focusSessionsRef.current, params);
    if (result.error) return result.error;

    dismissedDateKeysRef.current = dismissedDateKeysRef.current.filter(
      (k) => k !== params.dateKey
    );
    saveDismissedFocusDays(dismissedDateKeysRef.current);

    focusSessionsRef.current = result.sessions;
    setFocusSessions(result.sessions);

    const now = Date.now();
    const todayKey = toLocalDateKey(new Date(now));
    const activeIntervals = getActiveFocusedIntervals(timerStateRef.current, now);
    const nextSummaries = reconcileDailySummaries(
      dailySummariesRef.current,
      result.sessions,
      todayKey,
      now,
      activeIntervals,
      dismissedDateKeysRef.current
    );
    dailySummariesRef.current = nextSummaries;
    setDailySummaries(nextSummaries);
    return undefined;
  }, []);

  const performDeleteFocusDay = useCallback((dateKey: string) => {
    if (!dismissedDateKeysRef.current.includes(dateKey)) {
      dismissedDateKeysRef.current = [...dismissedDateKeysRef.current, dateKey];
      saveDismissedFocusDays(dismissedDateKeysRef.current);
    }

    const nextSessions = deleteSessionsForDay(focusSessionsRef.current, dateKey);
    focusSessionsRef.current = nextSessions;
    setFocusSessions(nextSessions);

    const now = Date.now();
    const todayKey = toLocalDateKey(new Date(now));
    const activeIntervals = getActiveFocusedIntervals(timerStateRef.current, now);
    const filteredSummaries = dailySummariesRef.current.filter(
      (d) => d.dateKey !== dateKey
    );
    const nextSummaries = reconcileDailySummaries(
      filteredSummaries,
      nextSessions,
      todayKey,
      now,
      activeIntervals,
      dismissedDateKeysRef.current
    );
    dailySummariesRef.current = nextSummaries;
    setDailySummaries(nextSummaries);
  }, []);

  const handleRequestDeleteFocusDay = useCallback((dateKey: string) => {
    setConfirmDelete({
      type: 'focus-day',
      dateKey,
      name: formatPersianDate(dateKey),
    });
  }, []);

  const handleSyncDailySummaries = useCallback(
    (nowMs: number, activeIntervals: [number, number][]) => {
      const todayKey = toLocalDateKey(new Date(nowMs));
      const nextSummaries = reconcileDailySummaries(
        dailySummariesRef.current,
        focusSessionsRef.current,
        todayKey,
        nowMs,
        activeIntervals,
        dismissedDateKeysRef.current
      );
      if (!areDailySummariesEqual(dailySummariesRef.current, nextSummaries)) {
        dailySummariesRef.current = nextSummaries;
        setDailySummaries(nextSummaries);
      }
    },
    []
  );

  const handleCloseTimer = useCallback(() => setIsTimerOpen(false), []);
  const handleOpenTimer = useCallback(() => setIsTimerOpen(true), []);
  const handleOpenHistory = useCallback(() => setIsHistoryOpen(true), []);
  const handleCloseHistory = useCallback(() => setIsHistoryOpen(false), []);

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
    switch (confirmDelete.type) {
      case 'category':
        setWorkspace((prev) => deleteCategory(prev, confirmDelete.id));
        if (activeCategoryId === confirmDelete.id) {
          setActiveCategoryId(null);
        }
        break;
      case 'board':
        setWorkspace((prev) => deleteBoard(prev, confirmDelete.id));
        if (notesBoardId === confirmDelete.id) {
          setNotesBoardId(null);
        }
        break;
      case 'task':
        setWorkspace((prev) => deleteTask(prev, confirmDelete.boardId, confirmDelete.taskId));
        break;
      case 'note':
        setWorkspace((prev) =>
          deleteBoardNote(prev, confirmDelete.boardId, confirmDelete.noteId)
        );
        break;
      case 'focus-day':
        performDeleteFocusDay(confirmDelete.dateKey);
        break;
    }
    setConfirmDelete(null);
  }, [confirmDelete, activeCategoryId, notesBoardId, performDeleteFocusDay]);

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
    const board = workspaceRef.current.boards.find((b) => b.id === boardId);
    const task = board?.tasks.find((t) => t.id === taskId);
    setConfirmDelete({
      type: 'task',
      boardId,
      taskId,
      name: task?.title || 'این کار',
    });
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
    const board = workspaceRef.current.boards.find((b) => b.id === boardId);
    const note = board?.notes.find((n) => n.id === noteId);
    const noteLabel =
      note?.title?.trim() ||
      (note?.content ? note.content.slice(0, 30) : '') ||
      'این یادداشت';
    setConfirmDelete({
      type: 'note',
      boardId,
      noteId,
      name: noteLabel,
    });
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

  if (!isDbLoaded) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F5F8] dark:bg-slate-950">
        <div className="flex items-center gap-3 px-5 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs text-xs font-medium text-slate-600 dark:text-slate-300">
          <span className="w-4 h-4 rounded-full border-2 border-slate-300 dark:border-slate-700 border-t-slate-800 dark:border-t-slate-200 animate-spin" />
          <span>در حال بارگذاری اطلاعات...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {isTimerOpen ? (
        <TimerPage
          sessions={focusSessions}
          dailySummaries={dailySummaries}
          timerState={timerState}
          completionNotice={completionNotice}
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onDismissNotice={handleDismissNotice}
          onUpdateInputs={handleUpdateTimerInputs}
          onStartTimer={handleStartTimer}
          onPauseTimer={handlePauseTimer}
          onResumeTimer={handleResumeTimer}
          onStopAndSaveTimer={handleStopAndSaveTimer}
          onResetTimer={handleResetTimer}
          onAddManualRange={handleAddManualRange}
          onDeleteFocusDay={handleRequestDeleteFocusDay}
          onSyncDailySummaries={handleSyncDailySummaries}
          onBackToCategories={handleCloseTimer}
        />
      ) : activeCategory ? (
        <BoardsWorkspace
          category={activeCategory}
          boards={activeCategoryBoards}
          theme={theme}
          onToggleTheme={handleToggleTheme}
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
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onSelectCategory={handleSelectCategory}
          onOpenCreateCategory={handleOpenCreateCategory}
          onEditCategory={handleEditCategory}
          onDeleteCategory={handleDeleteCategory}
          onReorderCategories={handleReorderCategories}
          onOpenTimer={handleOpenTimer}
          onOpenHistory={handleOpenHistory}
        />
      )}

      {/* Category Create / Edit Modal */}
      <EntityFormModal
        isOpen={categoryModal.isOpen}
        mode={categoryModal.mode}
        entityType="category"
        initialName={categoryModal.target?.name ?? ''}
        initialDescription={categoryModal.target?.description ?? ''}
        initialColor={categoryModal.target?.color ?? 'blue'}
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

      {/* Right-Side Task History Drawer */}
      <TaskHistoryDrawer
        isOpen={isHistoryOpen}
        workspace={workspace}
        onClose={handleCloseHistory}
        onToggleTask={handleToggleTask}
      />

      {/* Confirm Delete Modal */}
      <ConfirmModal
        isOpen={Boolean(confirmDelete)}
        title={
          confirmDelete?.type === 'category'
            ? 'حذف دسته‌بندی'
            : confirmDelete?.type === 'board'
              ? 'حذف برد / پروژه'
              : confirmDelete?.type === 'task'
                ? 'حذف کار'
                : confirmDelete?.type === 'note'
                  ? 'حذف یادداشت'
                  : 'حذف گزارش روز'
        }
        message={
          confirmDelete?.type === 'category'
            ? `آیا از حذف دسته‌بندی «${confirmDelete.name}» مطمئن هستید؟ تمامی بردها و کارهای داخل این دسته‌بندی نیز حذف خواهند شد.`
            : confirmDelete?.type === 'board'
              ? `آیا از حذف برد «${confirmDelete.name}» و تمامی کارها و یادداشت‌های آن مطمئن هستید؟`
              : confirmDelete?.type === 'task'
                ? `آیا از حذف کار «${confirmDelete.name}» مطمئن هستید؟`
                : confirmDelete?.type === 'note'
                  ? `آیا از حذف یادداشت «${confirmDelete.name}» مطمئن هستید؟`
                  : `آیا از حذف گزارش و نشست‌های تمرکز روز «${confirmDelete?.name ?? ''}» مطمئن هستید؟`
        }
        confirmLabel="بله"
        cancelLabel="خیر"
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

import { WorkspaceState } from '../types/board';
import { DailyFocusSummary, FocusSession } from '../types/timer';
import { createInitialWorkspaceState } from './boardLogic';
import type { ActiveTimerState } from '../components/TimerPage';

const STORAGE_KEY = 'nema_workspace_clean_v1';
const FOCUS_STORAGE_KEY = 'nema_focus_sessions_v1';
const DAILY_SUMMARIES_STORAGE_KEY = 'nema_daily_summaries_v1';
const DISMISSED_DAYS_STORAGE_KEY = 'nema_dismissed_focus_days_v1';
const ACTIVE_TIMER_STORAGE_KEY = 'nema_active_timer_v1';

interface ServerDbSnapshotResponse {
  workspace?: Partial<WorkspaceState>;
  focusSessions?: FocusSession[];
  dailySummaries?: DailyFocusSummary[];
  activeTimer?: Partial<ActiveTimerState>;
  meta?: {
    workspaceInitializedFresh?: boolean;
    focusInitializedFresh?: boolean;
    dailySummariesInitializedFresh?: boolean;
    timerInitializedFresh?: boolean;
  };
}

function normalizeWorkspaceState(
  raw: Partial<WorkspaceState> | null | undefined
): WorkspaceState {
  if (!raw || !Array.isArray(raw.categories) || !Array.isArray(raw.boards)) {
    return createInitialWorkspaceState();
  }
  return {
    categories: raw.categories,
    boards: raw.boards,
    columnCount: 2,
  };
}

export function normalizeActiveTimerState(
  parsed: Partial<ActiveTimerState> | null | undefined,
  fallback: ActiveTimerState
): ActiveTimerState {
  if (
    !parsed ||
    (parsed.status !== 'idle' &&
      parsed.status !== 'running' &&
      parsed.status !== 'paused')
  ) {
    return fallback;
  }

  const plannedSeconds =
    typeof parsed.plannedSeconds === 'number' && Number.isFinite(parsed.plannedSeconds)
      ? Math.max(0, parsed.plannedSeconds)
      : fallback.plannedSeconds;
  const accumulatedFocusedMs =
    typeof parsed.accumulatedFocusedMs === 'number' &&
    Number.isFinite(parsed.accumulatedFocusedMs)
      ? Math.max(0, parsed.accumulatedFocusedMs)
      : 0;
  const lastResumeMs =
    typeof parsed.lastResumeMs === 'number' && Number.isFinite(parsed.lastResumeMs)
      ? parsed.lastResumeMs
      : null;

  let remainingSeconds =
    typeof parsed.remainingSeconds === 'number' && Number.isFinite(parsed.remainingSeconds)
      ? Math.max(0, parsed.remainingSeconds)
      : plannedSeconds;

  if (parsed.status === 'running' && lastResumeMs !== null) {
    const totalFocusedMs = accumulatedFocusedMs + Math.max(0, Date.now() - lastResumeMs);
    remainingSeconds = Math.max(0, plannedSeconds - Math.floor(totalFocusedMs / 1000));
  }

  return {
    status: parsed.status,
    inputHours:
      typeof parsed.inputHours === 'number' ? parsed.inputHours : fallback.inputHours,
    inputMinutes:
      typeof parsed.inputMinutes === 'number' ? parsed.inputMinutes : fallback.inputMinutes,
    inputSeconds:
      typeof parsed.inputSeconds === 'number' ? parsed.inputSeconds : fallback.inputSeconds,
    plannedSeconds,
    remainingSeconds,
    startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
    accumulatedFocusedMs,
    lastResumeMs,
    focusedSegments: Array.isArray(parsed.focusedSegments) ? parsed.focusedSegments : [],
    currentSegmentStartMs:
      typeof parsed.currentSegmentStartMs === 'number'
        ? parsed.currentSegmentStartMs
        : null,
    label: typeof parsed.label === 'string' ? parsed.label : '',
  };
}

export function loadWorkspaceState(): WorkspaceState {
  try {
    window.localStorage.removeItem('nema_workspace_state_v1');
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialWorkspaceState();
    }
    return normalizeWorkspaceState(JSON.parse(raw) as Partial<WorkspaceState>);
  } catch {
    return createInitialWorkspaceState();
  }
}

export function saveWorkspaceState(state: WorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadFocusSessions(): FocusSession[] {
  try {
    const raw = window.localStorage.getItem(FOCUS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FocusSession[]) : [];
  } catch {
    return [];
  }
}

export function saveFocusSessions(sessions: FocusSession[]): void {
  try {
    window.localStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadDailySummaries(): DailyFocusSummary[] {
  try {
    const raw = window.localStorage.getItem(DAILY_SUMMARIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailyFocusSummary[]) : [];
  } catch {
    return [];
  }
}

export function saveDailySummaries(summaries: DailyFocusSummary[]): void {
  try {
    window.localStorage.setItem(DAILY_SUMMARIES_STORAGE_KEY, JSON.stringify(summaries));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadDismissedFocusDays(): string[] {
  try {
    const raw = window.localStorage.getItem(DISMISSED_DAYS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveDismissedFocusDays(dateKeys: string[]): void {
  try {
    window.localStorage.setItem(DISMISSED_DAYS_STORAGE_KEY, JSON.stringify(dateKeys));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadActiveTimerState(fallback: ActiveTimerState): ActiveTimerState {
  try {
    const raw = window.localStorage.getItem(ACTIVE_TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    return normalizeActiveTimerState(
      JSON.parse(raw) as Partial<ActiveTimerState>,
      fallback
    );
  } catch {
    return fallback;
  }
}

export function saveActiveTimerState(state: ActiveTimerState): void {
  try {
    window.localStorage.setItem(ACTIVE_TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors gracefully
  }
}

async function putSerializedJson(endpoint: string, body: string): Promise<void> {
  await fetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: body.length < 60_000,
  });
}

async function putJson(endpoint: string, payload: unknown): Promise<void> {
  await putSerializedJson(endpoint, JSON.stringify(payload));
}

function writeStorageRaw(key: string, serialized: string): void {
  try {
    window.localStorage.setItem(key, serialized);
  } catch {
    // Ignore quota errors gracefully
  }
}

export function persistWorkspaceToServer(state: WorkspaceState): void {
  const serialized = JSON.stringify(state);
  writeStorageRaw(STORAGE_KEY, serialized);
  putSerializedJson('/api/workspace', serialized).catch(() => {});
}

export function persistFocusSessionsToServer(sessions: FocusSession[]): void {
  const serialized = JSON.stringify(sessions);
  writeStorageRaw(FOCUS_STORAGE_KEY, serialized);
  putSerializedJson('/api/focus-sessions', serialized).catch(() => {});
}

export function persistDailySummariesToServer(summaries: DailyFocusSummary[]): void {
  const serialized = JSON.stringify(summaries);
  writeStorageRaw(DAILY_SUMMARIES_STORAGE_KEY, serialized);
  putSerializedJson('/api/daily-summaries', serialized).catch(() => {});
}

export function persistActiveTimerToServer(state: ActiveTimerState): void {
  const serialized = JSON.stringify(state);
  writeStorageRaw(ACTIVE_TIMER_STORAGE_KEY, serialized);
  putSerializedJson('/api/active-timer', serialized).catch(() => {});
}

export async function fetchDatabaseSnapshot(fallbackTimer: ActiveTimerState): Promise<{
  workspace: WorkspaceState;
  focusSessions: FocusSession[];
  dailySummaries: DailyFocusSummary[];
  activeTimer: ActiveTimerState;
}> {
  const localWorkspace = loadWorkspaceState();
  const localFocusSessions = loadFocusSessions();
  const localDailySummaries = loadDailySummaries();
  const localActiveTimer = loadActiveTimerState(fallbackTimer);

  try {
    const res = await fetch('/api/db', { cache: 'no-store' });
    if (!res.ok) {
      return {
        workspace: localWorkspace,
        focusSessions: localFocusSessions,
        dailySummaries: localDailySummaries,
        activeTimer: localActiveTimer,
      };
    }

    const data = (await res.json()) as ServerDbSnapshotResponse;
    let workspace = normalizeWorkspaceState(data.workspace);
    let focusSessions = Array.isArray(data.focusSessions) ? data.focusSessions : [];
    let dailySummaries = Array.isArray(data.dailySummaries) ? data.dailySummaries : [];
    let activeTimer = normalizeActiveTimerState(data.activeTimer, fallbackTimer);

    if (
      data.meta?.workspaceInitializedFresh &&
      workspace.categories.length === 0 &&
      workspace.boards.length === 0 &&
      (localWorkspace.categories.length > 0 || localWorkspace.boards.length > 0)
    ) {
      workspace = localWorkspace;
      await putJson('/api/workspace', workspace).catch(() => {});
    }

    if (
      data.meta?.focusInitializedFresh &&
      focusSessions.length === 0 &&
      localFocusSessions.length > 0
    ) {
      focusSessions = localFocusSessions;
      await putJson('/api/focus-sessions', focusSessions).catch(() => {});
    }

    if (
      data.meta?.dailySummariesInitializedFresh &&
      dailySummaries.length === 0 &&
      localDailySummaries.length > 0
    ) {
      dailySummaries = localDailySummaries;
      await putJson('/api/daily-summaries', dailySummaries).catch(() => {});
    }

    const hasLocalTimerChanges =
      localActiveTimer.status !== 'idle' ||
      localActiveTimer.label !== '' ||
      localActiveTimer.plannedSeconds !== fallbackTimer.plannedSeconds;
    if (
      data.meta?.timerInitializedFresh &&
      activeTimer.status === 'idle' &&
      hasLocalTimerChanges
    ) {
      activeTimer = localActiveTimer;
      await putJson('/api/active-timer', activeTimer).catch(() => {});
    }

    saveWorkspaceState(workspace);
    saveFocusSessions(focusSessions);
    saveDailySummaries(dailySummaries);
    saveActiveTimerState(activeTimer);

    return { workspace, focusSessions, dailySummaries, activeTimer };
  } catch {
    return {
      workspace: localWorkspace,
      focusSessions: localFocusSessions,
      dailySummaries: localDailySummaries,
      activeTimer: localActiveTimer,
    };
  }
}

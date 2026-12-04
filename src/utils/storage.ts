import { WorkspaceState } from '../types/board';
import { FocusSession } from '../types/timer';
import { createInitialWorkspaceState } from './boardLogic';
import type { ActiveTimerState } from '../components/TimerPage';

const STORAGE_KEY = 'nema_workspace_clean_v1';
const FOCUS_STORAGE_KEY = 'nema_focus_sessions_v1';
const ACTIVE_TIMER_STORAGE_KEY = 'nema_active_timer_v1';

export function loadWorkspaceState(): WorkspaceState {
  try {
    window.localStorage.removeItem('nema_workspace_state_v1');
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialWorkspaceState();
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    if (
      !parsed ||
      !Array.isArray(parsed.categories) ||
      !Array.isArray(parsed.boards)
    ) {
      return createInitialWorkspaceState();
    }
    return {
      categories: parsed.categories,
      boards: parsed.boards,
      columnCount: 2,
    };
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

export function loadActiveTimerState(fallback: ActiveTimerState): ActiveTimerState {
  try {
    const raw = window.localStorage.getItem(ACTIVE_TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ActiveTimerState>;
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

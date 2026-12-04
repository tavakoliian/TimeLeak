import { WorkspaceState } from '../types/board';
import { FocusSession } from '../types/timer';
import { createInitialWorkspaceState } from './boardLogic';

const STORAGE_KEY = 'nema_workspace_clean_v1';
const FOCUS_STORAGE_KEY = 'nema_focus_sessions_v1';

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

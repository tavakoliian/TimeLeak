import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Board, Category, ColorTheme, IconKey, TaskPriority, WorkspaceState } from '../src/types/board.ts';
import type { DailyFocusSummary, FocusSession, HourlyBreakdown, HourSegment } from '../src/types/timer.ts';

export interface ActiveTimerRecord {
  status: 'idle' | 'running' | 'paused';
  inputHours: number;
  inputMinutes: number;
  inputSeconds: number;
  plannedSeconds: number;
  remainingSeconds: number;
  startedAtMs: number | null;
  accumulatedFocusedMs: number;
  lastResumeMs: number | null;
  focusedSegments: [number, number][];
  currentSegmentStartMs: number | null;
  label: string;
}

export interface DatabaseSnapshot {
  workspace: WorkspaceState;
  focusSessions: FocusSession[];
  dailySummaries: DailyFocusSummary[];
  activeTimer: ActiveTimerRecord;
  meta: {
    workspaceInitializedFresh: boolean;
    focusInitializedFresh: boolean;
    dailySummariesInitializedFresh: boolean;
    timerInitializedFresh: boolean;
  };
}

export const DEFAULT_WORKSPACE: WorkspaceState = {
  columnCount: 2,
  categories: [],
  boards: [],
};

export const DEFAULT_ACTIVE_TIMER: ActiveTimerRecord = {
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

const VALID_PRIORITIES = new Set<TaskPriority>(['normal', 'medium', 'high']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asNullableFiniteNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined) return null;
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export function validateWorkspacePayload(raw: unknown): WorkspaceState | null {
  if (!isPlainObject(raw)) return null;
  if (!Array.isArray(raw.categories) || !Array.isArray(raw.boards)) return null;

  const categories: Category[] = [];
  for (const item of raw.categories) {
    if (!isPlainObject(item)) return null;
    const id = asNonEmptyString(item.id);
    const name = asNonEmptyString(item.name);
    if (!id || !name) return null;

    categories.push({
      id,
      name,
      description: typeof item.description === 'string' ? item.description : '',
      color: (typeof item.color === 'string' ? item.color : 'blue') as ColorTheme,
      icon: (typeof item.icon === 'string' ? item.icon : 'layers') as IconKey,
      createdAt:
        typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    });
  }

  const boards: Board[] = [];
  for (const item of raw.boards) {
    if (!isPlainObject(item)) return null;
    const id = asNonEmptyString(item.id);
    const categoryId = asNonEmptyString(item.categoryId);
    const name = asNonEmptyString(item.name);
    if (!id || !categoryId || !name) return null;
    if (!Array.isArray(item.tasks) || !Array.isArray(item.notes)) return null;

    const tasks = [];
    for (const task of item.tasks) {
      if (!isPlainObject(task)) return null;
      const taskId = asNonEmptyString(task.id);
      const title = asNonEmptyString(task.title);
      if (!taskId || !title) return null;
      const priority =
        typeof task.priority === 'string' &&
        VALID_PRIORITIES.has(task.priority as TaskPriority)
          ? (task.priority as TaskPriority)
          : 'normal';

      tasks.push({
        id: taskId,
        title,
        completed: Boolean(task.completed),
        priority,
        dueLabel: typeof task.dueLabel === 'string' ? task.dueLabel : undefined,
        createdAt:
          typeof task.createdAt === 'string' ? task.createdAt : new Date().toISOString(),
      });
    }

    const notes = [];
    for (const note of item.notes) {
      if (!isPlainObject(note)) return null;
      const noteId = asNonEmptyString(note.id);
      const content = typeof note.content === 'string' ? note.content : null;
      if (!noteId || content === null) return null;
      notes.push({
        id: noteId,
        title: typeof note.title === 'string' ? note.title : undefined,
        content,
        updatedAt:
          typeof note.updatedAt === 'string' ? note.updatedAt : new Date().toISOString(),
      });
    }

    boards.push({
      id,
      categoryId,
      name,
      color: (typeof item.color === 'string' ? item.color : 'blue') as ColorTheme,
      icon: (typeof item.icon === 'string' ? item.icon : 'grid') as IconKey,
      tasks,
      notes,
      hideCompleted: Boolean(item.hideCompleted),
      createdAt:
        typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    });
  }

  return {
    columnCount: 2,
    categories,
    boards,
  };
}

export function validateFocusSessionsPayload(raw: unknown): FocusSession[] | null {
  if (!Array.isArray(raw)) return null;
  const sessions: FocusSession[] = [];

  for (const item of raw) {
    if (!isPlainObject(item)) return null;
    const id = asNonEmptyString(item.id);
    const dateKey = asNonEmptyString(item.dateKey);
    const startTimeIso = asNonEmptyString(item.startTimeIso);
    const endTimeIso = asNonEmptyString(item.endTimeIso);
    const durationSeconds = asFiniteNumber(item.durationSeconds);
    const plannedSeconds = asFiniteNumber(item.plannedSeconds);

    if (
      !id ||
      !dateKey ||
      !startTimeIso ||
      !endTimeIso ||
      durationSeconds === null ||
      plannedSeconds === null ||
      durationSeconds < 0 ||
      plannedSeconds < 0
    ) {
      return null;
    }

    const startMs = Date.parse(startTimeIso);
    const endMs = Date.parse(endTimeIso);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
      return null;
    }

    const status =
      item.status === 'completed' || item.status === 'stopped' ? item.status : null;
    if (!status) return null;

    sessions.push({
      id,
      dateKey,
      startTimeIso,
      endTimeIso,
      durationSeconds,
      plannedSeconds,
      status,
      label: typeof item.label === 'string' && item.label.length > 0 ? item.label : undefined,
    });
  }

  return sessions;
}

function validateHourlyBreakdownArray(raw: unknown): HourlyBreakdown[] | null | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length !== 24) return null;

  const list: HourlyBreakdown[] = [];
  for (let expectedHour = 0; expectedHour < 24; expectedHour++) {
    const item = raw[expectedHour];
    if (!isPlainObject(item)) return null;
    const hour = asFiniteNumber(item.hour);
    const focusedSeconds = asFiniteNumber(item.focusedSeconds);
    const unfocusedSeconds = asFiniteNumber(item.unfocusedSeconds);
    const fillPercent = asFiniteNumber(item.fillPercent);

    if (
      hour !== expectedHour ||
      focusedSeconds === null ||
      unfocusedSeconds === null ||
      fillPercent === null ||
      focusedSeconds < 0 ||
      focusedSeconds > 3600 ||
      unfocusedSeconds < 0 ||
      unfocusedSeconds > 3600 ||
      fillPercent < 0 ||
      fillPercent > 100 ||
      !Array.isArray(item.segments)
    ) {
      return null;
    }

    const segments: HourSegment[] = [];
    for (const seg of item.segments) {
      if (!isPlainObject(seg)) return null;
      const startMinute = asFiniteNumber(seg.startMinute);
      const endMinute = asFiniteNumber(seg.endMinute);
      if (
        startMinute === null ||
        endMinute === null ||
        startMinute < 0 ||
        endMinute > 60 ||
        endMinute < startMinute
      ) {
        return null;
      }
      segments.push({ startMinute, endMinute });
    }

    list.push({
      hour: expectedHour,
      focusedSeconds: Math.round(focusedSeconds),
      unfocusedSeconds: Math.round(unfocusedSeconds),
      fillPercent,
      segments,
    });
  }

  return list;
}

export function validateDailySummariesPayload(raw: unknown): DailyFocusSummary[] | null {
  if (!Array.isArray(raw)) return null;
  const summaries: DailyFocusSummary[] = [];
  const seen = new Set<string>();

  for (const item of raw) {
    if (!isPlainObject(item)) return null;
    const dateKey = asNonEmptyString(item.dateKey);
    const focusedSeconds = asFiniteNumber(item.focusedSeconds);
    const unfocusedSeconds = asFiniteNumber(item.unfocusedSeconds);
    const sessionCount = asFiniteNumber(item.sessionCount);
    const hourlyBreakdown = validateHourlyBreakdownArray(item.hourlyBreakdown);

    if (
      !dateKey ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
      seen.has(dateKey) ||
      focusedSeconds === null ||
      unfocusedSeconds === null ||
      sessionCount === null ||
      focusedSeconds < 0 ||
      unfocusedSeconds < 0 ||
      sessionCount < 0 ||
      hourlyBreakdown === null
    ) {
      return null;
    }

    seen.add(dateKey);
    summaries.push({
      dateKey,
      focusedSeconds: Math.round(focusedSeconds),
      unfocusedSeconds: Math.round(unfocusedSeconds),
      sessionCount: Math.trunc(sessionCount),
      ...(hourlyBreakdown ? { hourlyBreakdown } : {}),
    });
  }

  return summaries;
}

export function validateActiveTimerPayload(raw: unknown): ActiveTimerRecord | null {
  if (!isPlainObject(raw)) return null;

  const status =
    raw.status === 'idle' || raw.status === 'running' || raw.status === 'paused'
      ? raw.status
      : null;
  if (!status) return null;

  const inputHours = asFiniteNumber(raw.inputHours);
  const inputMinutes = asFiniteNumber(raw.inputMinutes);
  const inputSeconds = asFiniteNumber(raw.inputSeconds);
  const plannedSeconds = asFiniteNumber(raw.plannedSeconds);
  const remainingSeconds = asFiniteNumber(raw.remainingSeconds);
  const accumulatedFocusedMs = asFiniteNumber(raw.accumulatedFocusedMs);

  const startedAtMs = asNullableFiniteNumber(raw.startedAtMs);
  const lastResumeMs = asNullableFiniteNumber(raw.lastResumeMs);
  const currentSegmentStartMs = asNullableFiniteNumber(raw.currentSegmentStartMs);

  if (
    inputHours === null ||
    inputMinutes === null ||
    inputSeconds === null ||
    plannedSeconds === null ||
    remainingSeconds === null ||
    accumulatedFocusedMs === null ||
    startedAtMs === undefined ||
    lastResumeMs === undefined ||
    currentSegmentStartMs === undefined ||
    !Array.isArray(raw.focusedSegments)
  ) {
    return null;
  }

  const focusedSegments: [number, number][] = [];
  for (const seg of raw.focusedSegments) {
    if (!Array.isArray(seg) || seg.length !== 2) return null;
    const s = asFiniteNumber(seg[0]);
    const e = asFiniteNumber(seg[1]);
    if (s === null || e === null || e < s) return null;
    focusedSegments.push([s, e]);
  }

  return {
    status,
    inputHours: Math.max(0, Math.min(23, Math.trunc(inputHours))),
    inputMinutes: Math.max(0, Math.min(59, Math.trunc(inputMinutes))),
    inputSeconds: Math.max(0, Math.min(59, Math.trunc(inputSeconds))),
    plannedSeconds: Math.max(0, Math.trunc(plannedSeconds)),
    remainingSeconds: Math.max(0, Math.trunc(remainingSeconds)),
    startedAtMs,
    accumulatedFocusedMs: Math.max(0, accumulatedFocusedMs),
    lastResumeMs,
    focusedSegments,
    currentSegmentStartMs,
    label: typeof raw.label === 'string' ? raw.label : '',
  };
}

export function createJsonDatabase(dataDir: string) {
  const baseDir = path.resolve(dataDir);

  function resolveSafeFile(
    filename:
      | 'workspace.json'
      | 'focus-sessions.json'
      | 'daily-summaries.json'
      | 'active-timer.json'
  ) {
    const resolved = path.resolve(baseDir, filename);
    if (!resolved.startsWith(baseDir + path.sep)) {
      throw new Error(`Invalid database path: ${filename}`);
    }
    return resolved;
  }

  const paths = {
    workspace: resolveSafeFile('workspace.json'),
    focusSessions: resolveSafeFile('focus-sessions.json'),
    dailySummaries: resolveSafeFile('daily-summaries.json'),
    activeTimer: resolveSafeFile('active-timer.json'),
  };

  let workspaceInitializedFresh = false;
  let focusInitializedFresh = false;
  let dailySummariesInitializedFresh = false;
  let timerInitializedFresh = false;

  const writeQueues = new Map<string, Promise<void>>();

  async function writeAtomic(filePath: string, payload: unknown): Promise<void> {
    await fs.mkdir(baseDir, { recursive: true });
    const content = JSON.stringify(payload, null, 2) + '\n';
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2, 8)}.tmp`;

    try {
      await fs.writeFile(tmpPath, content, 'utf8');
      await fs.rename(tmpPath, filePath);
    } catch (err) {
      await fs.unlink(tmpPath).catch(() => {});
      throw err;
    }
  }

  function enqueueWrite(key: string, filePath: string, payload: unknown): Promise<void> {
    const prev = writeQueues.get(key) ?? Promise.resolve();
    const next = prev.catch(() => {}).then(() => writeAtomic(filePath, payload));
    writeQueues.set(key, next);
    return next;
  }

  async function readOrInit<T>(
    filePath: string,
    defaultValue: T,
    validator: (raw: unknown) => T | null,
    onFreshInit: () => void
  ): Promise<T> {
    if (!fsSync.existsSync(filePath)) {
      onFreshInit();
      await writeAtomic(filePath, defaultValue);
      return structuredClone(defaultValue);
    }

    try {
      const text = await fs.readFile(filePath, 'utf8');
      if (!text.trim()) {
        onFreshInit();
        await writeAtomic(filePath, defaultValue);
        return structuredClone(defaultValue);
      }
      const parsed = JSON.parse(text) as unknown;
      const validated = validator(parsed);
      if (validated !== null) {
        return validated;
      }
    } catch {
      // Recover with default state if corrupted
    }

    return structuredClone(defaultValue);
  }

  async function init(): Promise<void> {
    await fs.mkdir(baseDir, { recursive: true });
    await readOrInit(
      paths.workspace,
      DEFAULT_WORKSPACE,
      validateWorkspacePayload,
      () => {
        workspaceInitializedFresh = true;
      }
    );
    await readOrInit(
      paths.focusSessions,
      [] as FocusSession[],
      validateFocusSessionsPayload,
      () => {
        focusInitializedFresh = true;
      }
    );
    await readOrInit(
      paths.dailySummaries,
      [] as DailyFocusSummary[],
      validateDailySummariesPayload,
      () => {
        dailySummariesInitializedFresh = true;
      }
    );
    await readOrInit(
      paths.activeTimer,
      DEFAULT_ACTIVE_TIMER,
      validateActiveTimerPayload,
      () => {
        timerInitializedFresh = true;
      }
    );
  }

  async function getSnapshot(): Promise<DatabaseSnapshot> {
    const [workspace, focusSessions, dailySummaries, activeTimer] = await Promise.all([
      readOrInit(paths.workspace, DEFAULT_WORKSPACE, validateWorkspacePayload, () => {
        workspaceInitializedFresh = true;
      }),
      readOrInit(
        paths.focusSessions,
        [] as FocusSession[],
        validateFocusSessionsPayload,
        () => {
          focusInitializedFresh = true;
        }
      ),
      readOrInit(
        paths.dailySummaries,
        [] as DailyFocusSummary[],
        validateDailySummariesPayload,
        () => {
          dailySummariesInitializedFresh = true;
        }
      ),
      readOrInit(
        paths.activeTimer,
        DEFAULT_ACTIVE_TIMER,
        validateActiveTimerPayload,
        () => {
          timerInitializedFresh = true;
        }
      ),
    ]);

    return {
      workspace,
      focusSessions,
      dailySummaries,
      activeTimer,
      meta: {
        workspaceInitializedFresh,
        focusInitializedFresh,
        dailySummariesInitializedFresh,
        timerInitializedFresh,
      },
    };
  }

  async function saveWorkspace(raw: unknown): Promise<WorkspaceState> {
    const validated = validateWorkspacePayload(raw);
    if (!validated) {
      throw new Error('INVALID_WORKSPACE_PAYLOAD');
    }
    workspaceInitializedFresh = false;
    await enqueueWrite('workspace', paths.workspace, validated);
    return validated;
  }

  async function saveFocusSessions(raw: unknown): Promise<FocusSession[]> {
    const validated = validateFocusSessionsPayload(raw);
    if (!validated) {
      throw new Error('INVALID_FOCUS_SESSIONS_PAYLOAD');
    }
    focusInitializedFresh = false;
    await enqueueWrite('focusSessions', paths.focusSessions, validated);
    return validated;
  }

  async function saveDailySummaries(raw: unknown): Promise<DailyFocusSummary[]> {
    const validated = validateDailySummariesPayload(raw);
    if (!validated) {
      throw new Error('INVALID_DAILY_SUMMARIES_PAYLOAD');
    }
    dailySummariesInitializedFresh = false;
    await enqueueWrite('dailySummaries', paths.dailySummaries, validated);
    return validated;
  }

  async function saveActiveTimer(raw: unknown): Promise<ActiveTimerRecord> {
    const validated = validateActiveTimerPayload(raw);
    if (!validated) {
      throw new Error('INVALID_ACTIVE_TIMER_PAYLOAD');
    }
    timerInitializedFresh = false;
    await enqueueWrite('activeTimer', paths.activeTimer, validated);
    return validated;
  }

  async function flush(): Promise<void> {
    await Promise.all(Array.from(writeQueues.values()).map((p) => p.catch(() => {})));
  }

  return {
    dataDir: baseDir,
    paths,
    init,
    getSnapshot,
    saveWorkspace,
    saveFocusSessions,
    saveDailySummaries,
    saveActiveTimer,
    flush,
  };
}

import {
  Board,
  BoardNote,
  Category,
  ColorTheme,
  IconKey,
  TaskCounts,
  TaskItem,
  TaskPriority,
  WorkspaceState,
} from '../types/board';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const PERSIAN_INT_CACHE: string[] = Array.from({ length: 121 }, (_, n) =>
  String(n).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit)
);

export function toPersianDigits(value: number | string): string {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 120) {
    return PERSIAN_INT_CACHE[value];
  }
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

export function generateId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}

export function getBoardCounts(board: Pick<Board, 'tasks'>): TaskCounts {
  let completed = 0;
  let pending = 0;
  for (const task of board.tasks) {
    if (task.completed) {
      completed += 1;
    } else {
      pending += 1;
    }
  }
  return {
    completed,
    pending,
    total: board.tasks.length,
  };
}

export type TaskViewMode = 'pending' | 'completed';

export function filterBoardTasks(
  tasks: TaskItem[],
  viewMode: TaskViewMode,
  searchQuery = ''
): TaskItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return tasks.filter((task) => {
    if (viewMode === 'pending' && task.completed) return false;
    if (viewMode === 'completed' && !task.completed) return false;
    if (normalizedQuery && !task.title.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });
}

export function getCategoryCounts(
  categoryId: string,
  boards: Pick<Board, 'categoryId' | 'tasks'>[]
): TaskCounts & { boardCount: number } {
  let completed = 0;
  let pending = 0;
  let boardCount = 0;

  for (const board of boards) {
    if (board.categoryId !== categoryId) continue;
    boardCount += 1;
    const counts = getBoardCounts(board);
    completed += counts.completed;
    pending += counts.pending;
  }

  return {
    boardCount,
    completed,
    pending,
    total: completed + pending,
  };
}

export function createCategory(
  state: WorkspaceState,
  input: { name: string; description?: string; color?: ColorTheme; icon?: IconKey }
): { state: WorkspaceState; error?: string; created?: Category } {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { state, error: 'نام دسته‌بندی نمی‌تواند خالی باشد.' };
  }

  const newCategory: Category = {
    id: generateId('cat'),
    name: trimmedName,
    description: (input.description ?? '').trim(),
    color: input.color ?? 'blue',
    icon: input.icon ?? 'layers',
    createdAt: new Date().toISOString(),
  };

  return {
    state: {
      ...state,
      categories: [...state.categories, newCategory],
    },
    created: newCategory,
  };
}

export function updateCategory(
  state: WorkspaceState,
  categoryId: string,
  input: { name: string; description?: string; color?: ColorTheme; icon?: IconKey }
): { state: WorkspaceState; error?: string } {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { state, error: 'نام دسته‌بندی نمی‌تواند خالی باشد.' };
  }

  return {
    state: {
      ...state,
      categories: state.categories.map((cat) =>
        cat.id === categoryId
          ? {
              ...cat,
              name: trimmedName,
              description: (input.description ?? '').trim(),
              color: input.color ?? cat.color,
              icon: input.icon ?? cat.icon,
            }
          : cat
      ),
    },
  };
}

export function deleteCategory(state: WorkspaceState, categoryId: string): WorkspaceState {
  return {
    ...state,
    categories: state.categories.filter((cat) => cat.id !== categoryId),
    boards: state.boards.filter((board) => board.categoryId !== categoryId),
  };
}

export function createBoard(
  state: WorkspaceState,
  input: { categoryId: string; name: string; color?: ColorTheme; icon?: IconKey }
): { state: WorkspaceState; error?: string; created?: Board } {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { state, error: 'نام برد نمی‌تواند خالی باشد.' };
  }

  const categoryExists = state.categories.some((c) => c.id === input.categoryId);
  if (!categoryExists) {
    return { state, error: 'دسته‌بندی انتخاب‌شده معتبر نیست.' };
  }

  const newBoard: Board = {
    id: generateId('brd'),
    categoryId: input.categoryId,
    name: trimmedName,
    color: input.color ?? 'blue',
    icon: input.icon ?? 'grid',
    tasks: [],
    notes: [],
    hideCompleted: false,
    createdAt: new Date().toISOString(),
  };

  return {
    state: {
      ...state,
      boards: [...state.boards, newBoard],
    },
    created: newBoard,
  };
}

export function updateBoard(
  state: WorkspaceState,
  boardId: string,
  input: { name: string; color?: ColorTheme; icon?: IconKey }
): { state: WorkspaceState; error?: string } {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    return { state, error: 'نام برد نمی‌تواند خالی باشد.' };
  }

  return {
    state: {
      ...state,
      boards: state.boards.map((board) =>
        board.id === boardId
          ? {
              ...board,
              name: trimmedName,
              color: input.color ?? board.color,
              icon: input.icon ?? board.icon,
            }
          : board
      ),
    },
  };
}

export function deleteBoard(state: WorkspaceState, boardId: string): WorkspaceState {
  return {
    ...state,
    boards: state.boards.filter((board) => board.id !== boardId),
  };
}

export function toggleBoardHideCompleted(state: WorkspaceState, boardId: string): WorkspaceState {
  return {
    ...state,
    boards: state.boards.map((board) =>
      board.id === boardId ? { ...board, hideCompleted: !board.hideCompleted } : board
    ),
  };
}

export function addTask(
  state: WorkspaceState,
  boardId: string,
  input: { title: string; priority?: TaskPriority; dueLabel?: string }
): { state: WorkspaceState; error?: string; created?: TaskItem } {
  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    return { state, error: 'عنوان کار نمی‌تواند خالی باشد.' };
  }

  const newTask: TaskItem = {
    id: generateId('tsk'),
    title: trimmedTitle,
    completed: false,
    priority: input.priority ?? 'normal',
    dueLabel: input.dueLabel?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  return {
    state: {
      ...state,
      boards: state.boards.map((board) =>
        board.id === boardId
          ? { ...board, tasks: [...board.tasks, newTask] }
          : board
      ),
    },
    created: newTask,
  };
}

export function toggleTask(state: WorkspaceState, boardId: string, taskId: string): WorkspaceState {
  return {
    ...state,
    boards: state.boards.map((board) =>
      board.id === boardId
        ? {
            ...board,
            tasks: board.tasks.map((task) =>
              task.id === taskId ? { ...task, completed: !task.completed } : task
            ),
          }
        : board
    ),
  };
}

export function updateTask(
  state: WorkspaceState,
  boardId: string,
  taskId: string,
  input: { title: string; priority?: TaskPriority; dueLabel?: string }
): { state: WorkspaceState; error?: string } {
  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    return { state, error: 'عنوان کار نمی‌تواند خالی باشد.' };
  }

  return {
    state: {
      ...state,
      boards: state.boards.map((board) =>
        board.id === boardId
          ? {
              ...board,
              tasks: board.tasks.map((task) =>
                task.id === taskId
                  ? {
                      ...task,
                      title: trimmedTitle,
                      priority: input.priority ?? task.priority,
                      dueLabel: input.dueLabel !== undefined ? input.dueLabel.trim() || undefined : task.dueLabel,
                    }
                  : task
              ),
            }
          : board
      ),
    },
  };
}

export function deleteTask(state: WorkspaceState, boardId: string, taskId: string): WorkspaceState {
  return {
    ...state,
    boards: state.boards.map((board) =>
      board.id === boardId
        ? {
            ...board,
            tasks: board.tasks.filter((task) => task.id !== taskId),
          }
        : board
    ),
  };
}

export function sortBoardTasks(state: WorkspaceState, boardId: string): WorkspaceState {
  const priorityRank: Record<TaskPriority, number> = {
    high: 0,
    medium: 1,
    normal: 2,
  };

  return {
    ...state,
    boards: state.boards.map((board) => {
      if (board.id !== boardId) return board;
      const sorted = [...board.tasks].sort((a, b) => {
        if (a.completed !== b.completed) {
          return a.completed ? 1 : -1;
        }
        return priorityRank[a.priority] - priorityRank[b.priority];
      });
      return { ...board, tasks: sorted };
    }),
  };
}

export function addBoardNote(
  state: WorkspaceState,
  boardId: string,
  input: { title?: string; content: string }
): { state: WorkspaceState; error?: string; created?: BoardNote } {
  const trimmedContent = input.content.trim();
  if (!trimmedContent) {
    return { state, error: 'متن یادداشت نمی‌تواند خالی باشد.' };
  }

  const newNote: BoardNote = {
    id: generateId('note'),
    title: input.title?.trim() || undefined,
    content: trimmedContent,
    updatedAt: new Date().toISOString(),
  };

  return {
    state: {
      ...state,
      boards: state.boards.map((board) =>
        board.id === boardId
          ? { ...board, notes: [newNote, ...board.notes] }
          : board
      ),
    },
    created: newNote,
  };
}

export function updateBoardNote(
  state: WorkspaceState,
  boardId: string,
  noteId: string,
  input: { title?: string; content: string }
): { state: WorkspaceState; error?: string } {
  const trimmedContent = input.content.trim();
  if (!trimmedContent) {
    return { state, error: 'متن یادداشت نمی‌تواند خالی باشد.' };
  }

  return {
    state: {
      ...state,
      boards: state.boards.map((board) =>
        board.id === boardId
          ? {
              ...board,
              notes: board.notes.map((note) =>
                note.id === noteId
                  ? {
                      ...note,
                      title: input.title?.trim() || undefined,
                      content: trimmedContent,
                      updatedAt: new Date().toISOString(),
                    }
                  : note
              ),
            }
          : board
      ),
    },
  };
}

export function deleteBoardNote(state: WorkspaceState, boardId: string, noteId: string): WorkspaceState {
  return {
    ...state,
    boards: state.boards.map((board) =>
      board.id === boardId
        ? {
            ...board,
            notes: board.notes.filter((note) => note.id !== noteId),
          }
        : board
    ),
  };
}

export function reorderCategories(
  state: WorkspaceState,
  fromCategoryId: string,
  toCategoryId: string
): WorkspaceState {
  if (fromCategoryId === toCategoryId) return state;
  const fromIndex = state.categories.findIndex((c) => c.id === fromCategoryId);
  const toIndex = state.categories.findIndex((c) => c.id === toCategoryId);
  if (fromIndex === -1 || toIndex === -1) return state;

  const nextCategories = [...state.categories];
  const [moved] = nextCategories.splice(fromIndex, 1);
  nextCategories.splice(toIndex, 0, moved);

  return {
    ...state,
    categories: nextCategories,
  };
}

export function reorderBoardsInCategory(
  state: WorkspaceState,
  categoryId: string,
  fromBoardId: string,
  toBoardId: string
): WorkspaceState {
  if (fromBoardId === toBoardId) return state;

  const categoryBoardIndices: number[] = [];
  const categoryBoards: Board[] = [];
  for (let i = 0; i < state.boards.length; i++) {
    const board = state.boards[i];
    if (board.categoryId === categoryId) {
      categoryBoardIndices.push(i);
      categoryBoards.push(board);
    }
  }

  const fromPos = categoryBoards.findIndex((b) => b.id === fromBoardId);
  const toPos = categoryBoards.findIndex((b) => b.id === toBoardId);
  if (fromPos === -1 || toPos === -1) return state;

  const reorderedCategoryBoards = [...categoryBoards];
  const [moved] = reorderedCategoryBoards.splice(fromPos, 1);
  reorderedCategoryBoards.splice(toPos, 0, moved);

  const nextBoards = [...state.boards];
  for (let i = 0; i < categoryBoardIndices.length; i++) {
    nextBoards[categoryBoardIndices[i]] = reorderedCategoryBoards[i];
  }

  return {
    ...state,
    boards: nextBoards,
  };
}

export function createInitialWorkspaceState(): WorkspaceState {
  return {
    columnCount: 2,
    categories: [],
    boards: [],
  };
}

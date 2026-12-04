export type ColorTheme =
  | 'red'
  | 'rose'
  | 'pink'
  | 'fuchsia'
  | 'purple'
  | 'violet'
  | 'indigo'
  | 'cobalt'
  | 'blue'
  | 'sky'
  | 'cyan'
  | 'teal'
  | 'mint'
  | 'emerald'
  | 'green'
  | 'lime'
  | 'yellow'
  | 'amber'
  | 'orange'
  | 'brown';

export type IconKey =
  | 'layers'
  | 'code'
  | 'megaphone'
  | 'rocket'
  | 'briefcase'
  | 'sparkles'
  | 'cpu'
  | 'grid';

export type TaskPriority = 'normal' | 'medium' | 'high';

export interface TaskItem {
  id: string;
  title: string;
  completed: boolean;
  priority: TaskPriority;
  dueLabel?: string;
  createdAt: string;
}

export interface BoardNote {
  id: string;
  title?: string;
  content: string;
  updatedAt: string;
}

export interface Board {
  id: string;
  categoryId: string;
  name: string;
  color: ColorTheme;
  icon: IconKey;
  tasks: TaskItem[];
  notes: BoardNote[];
  hideCompleted: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  description: string;
  color: ColorTheme;
  icon: IconKey;
  createdAt: string;
}

export interface WorkspaceState {
  categories: Category[];
  boards: Board[];
  columnCount: 1 | 2 | 3 | 4 | 5;
}

export interface TaskCounts {
  completed: number;
  pending: number;
  total: number;
}

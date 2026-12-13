import { ColorTheme, TaskItem, WorkspaceState } from '../types/board';
import { formatJalaliDateLabel, gregorianToJalali } from './jalali';
import { toLocalDateKey } from './timerLogic';

export interface TaskHistoryEntry {
  task: TaskItem;
  boardId: string;
  boardName: string;
  boardColor: ColorTheme;
  categoryId: string;
  categoryName: string;
}

export interface TaskHistoryDayGroup {
  dateKey: string;
  dateLabel: string;
  completedTasks: TaskHistoryEntry[];
  pendingTasks: TaskHistoryEntry[];
}

export function buildTaskHistoryByDay(workspace: WorkspaceState): TaskHistoryDayGroup[] {
  const categoryNameMap = new Map<string, string>();
  for (const cat of workspace.categories) {
    categoryNameMap.set(cat.id, cat.name);
  }

  const groupMap = new Map<
    string,
    {
      dateKey: string;
      dateLabel: string;
      completedTasks: TaskHistoryEntry[];
      pendingTasks: TaskHistoryEntry[];
    }
  >();

  for (const board of workspace.boards) {
    const categoryName = categoryNameMap.get(board.categoryId) ?? '';
    for (const task of board.tasks) {
      const createdDate = new Date(task.createdAt);
      if (Number.isNaN(createdDate.getTime())) continue;

      const dateKey = toLocalDateKey(createdDate);
      let group = groupMap.get(dateKey);
      if (!group) {
        const jalali = gregorianToJalali(
          createdDate.getFullYear(),
          createdDate.getMonth() + 1,
          createdDate.getDate()
        );
        group = {
          dateKey,
          dateLabel: formatJalaliDateLabel(jalali.jy, jalali.jm, jalali.jd),
          completedTasks: [],
          pendingTasks: [],
        };
        groupMap.set(dateKey, group);
      }

      const entry: TaskHistoryEntry = {
        task,
        boardId: board.id,
        boardName: board.name,
        boardColor: board.color,
        categoryId: board.categoryId,
        categoryName,
      };

      if (task.completed) {
        group.completedTasks.push(entry);
      } else {
        group.pendingTasks.push(entry);
      }
    }
  }

  return Array.from(groupMap.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );
}

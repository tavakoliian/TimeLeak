import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkspaceState } from '../types/board';
import { buildTaskHistoryByDay } from './historyLogic';

test('buildTaskHistoryByDay groups tasks by local creation day descending and puts completed before pending', () => {
  const day1Morning = new Date(2026, 11, 13, 9, 15, 0).toISOString();
  const day1Evening = new Date(2026, 11, 13, 20, 45, 0).toISOString();
  const day0Noon = new Date(2026, 11, 12, 12, 0, 0).toISOString();

  const workspace: WorkspaceState = {
    columnCount: 2,
    categories: [
      {
        id: 'cat1',
        name: 'Ai',
        description: '',
        color: 'blue',
        icon: 'rocket',
        createdAt: day0Noon,
      },
    ],
    boards: [
      {
        id: 'brd1',
        categoryId: 'cat1',
        name: 'Context Engineering Muse',
        color: 'red',
        icon: 'rocket',
        hideCompleted: false,
        createdAt: day0Noon,
        notes: [],
        tasks: [
          {
            id: 't1',
            title: 'کار باز امروز',
            completed: false,
            priority: 'high',
            createdAt: day1Morning,
          },
          {
            id: 't2',
            title: 'کار انجام‌شده امروز',
            completed: true,
            priority: 'normal',
            createdAt: day1Evening,
          },
          {
            id: 't3',
            title: 'کار دیروز',
            completed: true,
            priority: 'medium',
            createdAt: day0Noon,
          },
        ],
      },
    ],
  };

  const groups = buildTaskHistoryByDay(workspace);
  assert.equal(groups.length, 2);

  // Most recent day first
  assert.equal(groups[0].dateKey, '2026-12-13');
  assert.equal(groups[0].dateLabel, '۲۲ آذر ۱۴۰۵');
  assert.deepEqual(
    groups[0].completedTasks.map((e) => e.task.id),
    ['t2']
  );
  assert.equal(groups[0].completedTasks[0].categoryName, 'Ai');
  assert.deepEqual(
    groups[0].pendingTasks.map((e) => e.task.id),
    ['t1']
  );
  assert.equal(groups[0].pendingTasks[0].categoryName, 'Ai');

  assert.equal(groups[1].dateKey, '2026-12-12');
  assert.equal(groups[1].dateLabel, '۲۱ آذر ۱۴۰۵');
  assert.deepEqual(
    groups[1].completedTasks.map((e) => e.task.id),
    ['t3']
  );
  assert.equal(groups[1].pendingTasks.length, 0);
});

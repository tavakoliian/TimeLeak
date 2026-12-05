import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  createJsonDatabase,
  DEFAULT_ACTIVE_TIMER,
  validateActiveTimerPayload,
  validateDailySummariesPayload,
  validateFocusSessionsPayload,
  validateWorkspacePayload,
} from './jsonDb.ts';

test('createJsonDatabase initializes JSON files and persists data across fresh instances', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'nema-db-test-'));

  try {
    const db1 = createJsonDatabase(tempDir);
    await db1.init();

    const initial = await db1.getSnapshot();
    assert.equal(initial.workspace.categories.length, 0);
    assert.equal(initial.workspace.boards.length, 0);
    assert.equal(initial.focusSessions.length, 0);
    assert.equal(initial.activeTimer.status, 'idle');
    assert.equal(initial.meta.workspaceInitializedFresh, true);

    await db1.saveWorkspace({
      columnCount: 2,
      categories: [
        {
          id: 'cat_1',
          name: 'پروژه تست',
          description: 'توضیح',
          color: 'blue',
          icon: 'layers',
          createdAt: '2026-12-05T00:00:00.000Z',
        },
      ],
      boards: [
        {
          id: 'brd_1',
          categoryId: 'cat_1',
          name: 'برد اول',
          color: 'emerald',
          icon: 'grid',
          tasks: [
            {
              id: 'tsk_1',
              title: 'تسک ماندگار',
              completed: false,
              priority: 'high',
              createdAt: '2026-12-05T00:00:00.000Z',
            },
          ],
          notes: [],
          hideCompleted: false,
          createdAt: '2026-12-05T00:00:00.000Z',
        },
      ],
    });

    await db1.saveFocusSessions([
      {
        id: 'foc_1',
        dateKey: '2026-12-05',
        startTimeIso: '2026-12-05T08:00:00.000Z',
        endTimeIso: '2026-12-05T08:10:00.000Z',
        durationSeconds: 600,
        plannedSeconds: 600,
        status: 'completed',
        label: 'تمرکز کدنویسی',
      },
    ]);

    const hourly = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      focusedSeconds: hour === 8 ? 600 : 0,
      unfocusedSeconds: hour === 8 ? 3000 : 3600,
      fillPercent: hour === 8 ? (600 / 3600) * 100 : 0,
      segments: hour === 8 ? [{ startMinute: 0, endMinute: 10 }] : [],
    }));

    await db1.saveDailySummaries([
      {
        dateKey: '2026-12-05',
        sessionCount: 1,
        focusedSeconds: 600,
        unfocusedSeconds: 85800,
        hourlyBreakdown: hourly,
      },
    ]);

    await db1.saveActiveTimer({
      ...DEFAULT_ACTIVE_TIMER,
      status: 'running',
      startedAtMs: 1700001000000,
      lastResumeMs: 1700001000000,
      currentSegmentStartMs: 1700001000000,
      label: 'کار عمیق',
    });

    await db1.flush();

    // Simulate closing npm run dev and starting a brand new server instance
    const db2 = createJsonDatabase(tempDir);
    await db2.init();
    const reopened = await db2.getSnapshot();

    assert.equal(reopened.meta.workspaceInitializedFresh, false);
    assert.equal(reopened.workspace.categories.length, 1);
    assert.equal(reopened.workspace.categories[0].name, 'پروژه تست');
    assert.equal(reopened.workspace.boards[0].tasks[0].title, 'تسک ماندگار');
    assert.equal(reopened.focusSessions.length, 1);
    assert.equal(reopened.focusSessions[0].label, 'تمرکز کدنویسی');
    assert.equal(reopened.dailySummaries.length, 1);
    assert.equal(reopened.dailySummaries[0].focusedSeconds, 600);
    assert.equal(reopened.dailySummaries[0].hourlyBreakdown?.length, 24);
    assert.equal(reopened.dailySummaries[0].hourlyBreakdown?.[8].focusedSeconds, 600);
    assert.equal(reopened.activeTimer.status, 'running');
    assert.equal(reopened.activeTimer.label, 'کار عمیق');
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('payload validators reject malformed workspace, focus session, and timer inputs', () => {
  assert.equal(validateWorkspacePayload(null), null);
  assert.equal(validateWorkspacePayload({ categories: 'bad', boards: [] }), null);
  assert.equal(
    validateWorkspacePayload({ categories: [{ id: '1', name: '' }], boards: [] }),
    null
  );

  assert.equal(validateFocusSessionsPayload('not-array'), null);
  assert.equal(
    validateFocusSessionsPayload([
      {
        id: 'f1',
        dateKey: '2026-12-05',
        startTimeIso: '2026-12-05T09:00:00.000Z',
        endTimeIso: '2026-12-05T08:00:00.000Z',
        durationSeconds: 10,
        plannedSeconds: 10,
        status: 'completed',
      },
    ]),
    null
  );

  assert.equal(
    validateDailySummariesPayload([
      {
        dateKey: 'bad-date',
        sessionCount: 1,
        focusedSeconds: 100,
        unfocusedSeconds: 100,
      },
    ]),
    null
  );

  assert.equal(
    validateDailySummariesPayload([
      {
        dateKey: '2026-12-05',
        sessionCount: 1,
        focusedSeconds: 100,
        unfocusedSeconds: 100,
        hourlyBreakdown: [{ hour: 0 }],
      },
    ]),
    null
  );

  assert.equal(validateActiveTimerPayload({ status: 'bogus' }), null);
});

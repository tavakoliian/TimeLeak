import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBoardNote,
  addTask,
  createBoard,
  createCategory,
  createInitialWorkspaceState,
  deleteBoard,
  deleteBoardNote,
  deleteCategory,
  deleteTask,
  filterBoardTasks,
  getBoardCounts,
  getCategoryCounts,
  reorderBoardsInCategory,
  reorderCategories,
  sortBoardTasks,
  toPersianDigits,
  toggleTask,
  updateBoard,
  updateBoardNote,
  updateCategory,
  updateTask,
} from './boardLogic';

test('createInitialWorkspaceState starts empty without sample data', () => {
  const initial = createInitialWorkspaceState();
  assert.equal(initial.categories.length, 0);
  assert.equal(initial.boards.length, 0);
});

test('toPersianDigits converts Latin digits to Persian digits', () => {
  assert.equal(toPersianDigits(1403), '۱۴۰۳');
  assert.equal(toPersianDigits('0912'), '۰۹۱۲');
});

test('category CRUD validates empty names and deletes associated boards', () => {
  const initial = createInitialWorkspaceState();
  const emptyAttempt = createCategory(initial, { name: '   ' });
  assert.ok(emptyAttempt.error);
  assert.equal(emptyAttempt.state.categories.length, 0);

  const created = createCategory(initial, { name: 'پروژه‌های جدید', description: 'توضیحات' });
  assert.equal(created.error, undefined);
  assert.ok(created.created);
  assert.equal(created.state.categories.length, 1);

  const updated = updateCategory(created.state, created.created.id, { name: 'پروژه‌های به‌روزشده' });
  assert.equal(updated.error, undefined);
  assert.equal(
    updated.state.categories.find((c) => c.id === created.created!.id)?.name,
    'پروژه‌های به‌روزشده'
  );

  const withBoard = createBoard(updated.state, {
    categoryId: created.created.id,
    name: 'برد تست',
  });
  assert.ok(withBoard.created);
  const afterDelete = deleteCategory(withBoard.state, created.created.id);
  assert.equal(afterDelete.categories.some((c) => c.id === created.created!.id), false);
  assert.equal(afterDelete.boards.some((b) => b.id === withBoard.created!.id), false);
});

test('board CRUD and task count calculations track completed (green) and pending (red)', () => {
  const catResult = createCategory(createInitialWorkspaceState(), { name: 'دسته اول' });
  const catId = catResult.created!.id;

  const created = createBoard(catResult.state, { categoryId: catId, name: 'برد نمونه' });
  assert.ok(created.created);
  const boardId = created.created.id;

  let state = created.state;
  const emptyTask = addTask(state, boardId, { title: '  ' });
  assert.ok(emptyTask.error);

  const t1 = addTask(state, boardId, { title: 'کار اول', priority: 'normal' });
  state = t1.state;
  const t2 = addTask(state, boardId, { title: 'کار دوم', priority: 'high' });
  state = t2.state;
  const t3 = addTask(state, boardId, { title: 'کار سوم', priority: 'medium' });
  state = t3.state;

  let board = state.boards.find((b) => b.id === boardId)!;
  assert.deepEqual(getBoardCounts(board), { completed: 0, pending: 3, total: 3 });

  state = toggleTask(state, boardId, t1.created!.id);
  board = state.boards.find((b) => b.id === boardId)!;
  assert.deepEqual(getBoardCounts(board), { completed: 1, pending: 2, total: 3 });

  const edited = updateTask(state, boardId, t2.created!.id, { title: 'کار دوم ویرایش‌شده' });
  state = edited.state;
  assert.equal(
    state.boards.find((b) => b.id === boardId)!.tasks.find((t) => t.id === t2.created!.id)?.title,
    'کار دوم ویرایش‌شده'
  );

  state = sortBoardTasks(state, boardId);
  const sortedTitles = state.boards.find((b) => b.id === boardId)!.tasks.map((t) => t.title);
  assert.deepEqual(sortedTitles, ['کار دوم ویرایش‌شده', 'کار سوم', 'کار اول']);

  state = deleteTask(state, boardId, t3.created!.id);
  board = state.boards.find((b) => b.id === boardId)!;
  assert.deepEqual(getBoardCounts(board), { completed: 1, pending: 1, total: 2 });

  const renamed = updateBoard(state, boardId, { name: 'برد تغییرنام‌یافته' });
  assert.equal(
    renamed.state.boards.find((b) => b.id === boardId)?.name,
    'برد تغییرنام‌یافته'
  );
  const removed = deleteBoard(renamed.state, boardId);
  assert.equal(removed.boards.some((b) => b.id === boardId), false);
});

test('getCategoryCounts aggregates boards, completed, and pending tasks accurately', () => {
  const cat = createCategory(createInitialWorkspaceState(), { name: 'دسته تست' });
  const catId = cat.created!.id;
  const b1 = createBoard(cat.state, { categoryId: catId, name: 'برد یک' });
  const b2 = createBoard(b1.state, { categoryId: catId, name: 'برد دو' });

  let state = addTask(b2.state, b1.created!.id, { title: 'تکمیل‌شده' }).state;
  const doneTaskId = state.boards.find((b) => b.id === b1.created!.id)!.tasks[0].id;
  state = toggleTask(state, b1.created!.id, doneTaskId);
  state = addTask(state, b1.created!.id, { title: 'باز ۱' }).state;
  state = addTask(state, b2.created!.id, { title: 'باز ۲' }).state;

  const counts = getCategoryCounts(catId, state.boards);
  assert.equal(counts.boardCount, 2);
  assert.equal(counts.completed, 1);
  assert.equal(counts.pending, 2);
  assert.equal(counts.total, 3);
});

test('board notes CRUD validates content and updates board notes list', () => {
  const cat = createCategory(createInitialWorkspaceState(), { name: 'دسته یادداشت' });
  const brd = createBoard(cat.state, { categoryId: cat.created!.id, name: 'برد یادداشت' });
  const boardId = brd.created!.id;

  const emptyNote = addBoardNote(brd.state, boardId, { content: '   ' });
  assert.ok(emptyNote.error);

  const added = addBoardNote(brd.state, boardId, {
    title: 'یادداشت جلسه',
    content: 'محتوای تست یادداشت',
  });
  assert.equal(added.error, undefined);
  assert.ok(added.created);

  const updated = updateBoardNote(added.state, boardId, added.created.id, {
    title: 'یادداشت جلسه ویرایش‌شده',
    content: 'بررسی نهایی انجام شد.',
  });
  assert.equal(updated.error, undefined);
  const note = updated.state.boards
    .find((b) => b.id === boardId)!
    .notes.find((n) => n.id === added.created!.id)!;
  assert.equal(note.content, 'بررسی نهایی انجام شد.');

  const deleted = deleteBoardNote(updated.state, boardId, added.created.id);
  assert.equal(deleted.boards.find((b) => b.id === boardId)!.notes.length, 0);
});

test('filterBoardTasks shows only pending by default and moves checked tasks to completed list', () => {
  const cat = createCategory(createInitialWorkspaceState(), { name: 'دسته فیلتر' });
  const brd = createBoard(cat.state, { categoryId: cat.created!.id, name: 'برد فیلتر' });
  const boardId = brd.created!.id;

  let state = addTask(brd.state, boardId, { title: 'کار اول' }).state;
  state = addTask(state, boardId, { title: 'کار دوم' }).state;
  const firstTaskId = state.boards[0].tasks[0].id;

  assert.equal(filterBoardTasks(state.boards[0].tasks, 'pending').length, 2);
  assert.equal(filterBoardTasks(state.boards[0].tasks, 'completed').length, 0);

  state = toggleTask(state, boardId, firstTaskId);
  assert.equal(filterBoardTasks(state.boards[0].tasks, 'pending').length, 1);
  assert.equal(filterBoardTasks(state.boards[0].tasks, 'completed').length, 1);
  assert.equal(filterBoardTasks(state.boards[0].tasks, 'completed')[0].id, firstTaskId);
});

test('createCategory and createBoard append new items to the end of existing items', () => {
  let state = createInitialWorkspaceState();
  const c1 = createCategory(state, { name: 'دسته ۱' });
  state = c1.state;
  const c2 = createCategory(state, { name: 'دسته ۲' });
  state = c2.state;
  const c3 = createCategory(state, { name: 'دسته ۳' });
  state = c3.state;

  assert.deepEqual(
    state.categories.map((c) => c.name),
    ['دسته ۱', 'دسته ۲', 'دسته ۳']
  );

  const b1 = createBoard(state, { categoryId: c1.created!.id, name: 'برد ۱' });
  state = b1.state;
  const b2 = createBoard(state, { categoryId: c1.created!.id, name: 'برد ۲' });
  state = b2.state;
  const b3 = createBoard(state, { categoryId: c1.created!.id, name: 'برد ۳' });
  state = b3.state;

  assert.deepEqual(
    state.boards.filter((b) => b.categoryId === c1.created!.id).map((b) => b.name),
    ['برد ۱', 'برد ۲', 'برد ۳']
  );
});

test('reorderCategories moves categories forward and backward accurately', () => {
  let state = createInitialWorkspaceState();
  const c1 = createCategory(state, { name: 'اول' });
  state = c1.state;
  const c2 = createCategory(state, { name: 'دوم' });
  state = c2.state;
  const c3 = createCategory(state, { name: 'سوم' });
  state = c3.state;

  // createCategory appends, so order is [اول, دوم, سوم]
  assert.deepEqual(
    state.categories.map((c) => c.name),
    ['اول', 'دوم', 'سوم']
  );

  // Move 'اول' (index 0) to 'سوم' (index 2) -> [دوم, سوم, اول]
  state = reorderCategories(state, c1.created!.id, c3.created!.id);
  assert.deepEqual(
    state.categories.map((c) => c.name),
    ['دوم', 'سوم', 'اول']
  );

  // Move 'اول' (index 2) back to 'دوم' (index 0) -> [اول, دوم, سوم]
  state = reorderCategories(state, c1.created!.id, c2.created!.id);
  assert.deepEqual(
    state.categories.map((c) => c.name),
    ['اول', 'دوم', 'سوم']
  );
});

test('reorderBoardsInCategory reorders boards in target category without affecting other categories', () => {
  let state = createInitialWorkspaceState();
  const catA = createCategory(state, { name: 'دسته الف' });
  state = catA.state;
  const catB = createCategory(state, { name: 'دسته ب' });
  state = catB.state;

  const a1 = createBoard(state, { categoryId: catA.created!.id, name: 'الف-۱' });
  state = a1.state;
  const b1 = createBoard(state, { categoryId: catB.created!.id, name: 'ب-۱' });
  state = b1.state;
  const a2 = createBoard(state, { categoryId: catA.created!.id, name: 'الف-۲' });
  state = a2.state;
  const a3 = createBoard(state, { categoryId: catA.created!.id, name: 'الف-۳' });
  state = a3.state;

  // Reorder الف-۱ to الف-۳ position inside دسته الف
  state = reorderBoardsInCategory(state, catA.created!.id, a1.created!.id, a3.created!.id);

  assert.deepEqual(
    state.boards.filter((b) => b.categoryId === catA.created!.id).map((b) => b.name),
    ['الف-۲', 'الف-۳', 'الف-۱']
  );
  // Board in دسته ب stays untouched at index 1
  assert.equal(state.boards[1].id, b1.created!.id);
});

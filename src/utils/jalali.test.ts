import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildJalaliMonthCells,
  formatJalaliDateLabel,
  getJalaliMonthLength,
  getJalaliWeekdayIndex,
  gregorianToJalali,
  isJalaliLeapYear,
  jalaliToGregorian,
  parseJalaliDateLabel,
  shiftJalaliMonth,
} from './jalali';

test('gregorianToJalali matches Intl Persian calendar across key dates and 2026-12-13', () => {
  assert.deepEqual(gregorianToJalali(2026, 12, 13), { jy: 1405, jm: 9, jd: 22 });
  assert.deepEqual(gregorianToJalali(2025, 3, 21), { jy: 1404, jm: 1, jd: 1 });
  assert.deepEqual(gregorianToJalali(2025, 3, 20), { jy: 1403, jm: 12, jd: 30 });
  assert.deepEqual(gregorianToJalali(2026, 3, 20), { jy: 1404, jm: 12, jd: 29 });

  const fmt = new Intl.DateTimeFormat('en-US-u-ca-persian', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  });

  // Verify 400 consecutive days starting 2026-01-01 match ICU Persian calendar
  for (let offset = 0; offset < 400; offset++) {
    const d = new Date(2026, 0, 1 + offset);
    const parts = fmt.formatToParts(d);
    const intlYear = Number(parts.find((p) => p.type === 'year')?.value);
    const intlMonth = Number(parts.find((p) => p.type === 'month')?.value);
    const intlDay = Number(parts.find((p) => p.type === 'day')?.value);
    const computed = gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate());
    assert.deepEqual(computed, { jy: intlYear, jm: intlMonth, jd: intlDay });

    const back = jalaliToGregorian(computed.jy, computed.jm, computed.jd);
    assert.deepEqual(back, {
      gy: d.getFullYear(),
      gm: d.getMonth() + 1,
      gd: d.getDate(),
    });
  }
});

test('isJalaliLeapYear and getJalaliMonthLength calculate Esfand properly', () => {
  assert.equal(isJalaliLeapYear(1403), true);
  assert.equal(getJalaliMonthLength(1403, 12), 30);
  assert.equal(isJalaliLeapYear(1404), false);
  assert.equal(getJalaliMonthLength(1404, 12), 29);
  assert.equal(isJalaliLeapYear(1405), false);
  assert.equal(getJalaliMonthLength(1405, 9), 30);
  assert.equal(getJalaliMonthLength(1405, 1), 31);
});

test('getJalaliWeekdayIndex maps Saturday=0..Friday=6', () => {
  // 2026-12-13 is Sunday => 1405/09/22 => weekday index 1
  assert.equal(getJalaliWeekdayIndex(1405, 9, 22), 1);
  // 2026-12-12 is Saturday => 1405/09/21 => weekday index 0
  assert.equal(getJalaliWeekdayIndex(1405, 9, 21), 0);
});

test('shiftJalaliMonth wraps across year boundaries cleanly', () => {
  assert.deepEqual(shiftJalaliMonth(1405, 1, -1), { jy: 1404, jm: 12 });
  assert.deepEqual(shiftJalaliMonth(1405, 12, 1), { jy: 1406, jm: 1 });
  assert.deepEqual(shiftJalaliMonth(1405, 9, 1), { jy: 1405, jm: 10 });
});

test('formatJalaliDateLabel and parseJalaliDateLabel round-trip cleanly', () => {
  const formatted = formatJalaliDateLabel(1405, 9, 22);
  assert.equal(formatted, '۲۲ آذر ۱۴۰۵');
  assert.deepEqual(parseJalaliDateLabel(formatted), { jy: 1405, jm: 9, jd: 22 });
  assert.deepEqual(parseJalaliDateLabel('۱۴۰۵/۰۹/۲۲'), { jy: 1405, jm: 9, jd: 22 });
  assert.equal(parseJalaliDateLabel('فردا'), null);
});

test('buildJalaliMonthCells creates complete 7-column calendar grids with today flag', () => {
  const cells = buildJalaliMonthCells(1405, 9, { jy: 1405, jm: 9, jd: 22 });
  assert.equal(cells.length % 7, 0);
  const nonNull = cells.filter((c) => c !== null);
  assert.equal(nonNull.length, 30);
  const todayCell = nonNull.find((c) => c?.isToday);
  assert.equal(todayCell?.jd, 22);
  assert.equal(todayCell?.label, '۲۲ آذر ۱۴۰۵');
});

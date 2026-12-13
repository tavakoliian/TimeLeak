import { toPersianDigits } from './boardLogic';

export interface JalaliDate {
  jy: number;
  jm: number;
  jd: number;
}

export interface JalaliDayCell {
  jy: number;
  jm: number;
  jd: number;
  label: string;
  isToday: boolean;
}

export const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const JALALI_WEEKDAY_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const;

export const JALALI_WEEKDAY_FULL = [
  'شنبه',
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
] as const;

const PERSIAN_TO_LATIN_DIGITS: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
};

export function toLatinDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (ch) => PERSIAN_TO_LATIN_DIGITS[ch] ?? ch);
}

export function gregorianToJalali(gy: number, gm: number, gd: number): JalaliDate {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];

  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;

  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);

  return { jy, jm, jd };
}

export function jalaliToGregorian(
  jyInput: number,
  jm: number,
  jd: number
): { gy: number; gm: number; gd: number } {
  const jy = jyInput + 1595;
  let days =
    -355668 +
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);

  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;

  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }

  gy += 4 * Math.floor(days / 1461);
  days %= 1461;

  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }

  let gd = days + 1;
  const isGregLeap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const salA = [0, 31, isGregLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 0; gm < 13 && gd > salA[gm]; gm++) {
    gd -= salA[gm];
  }

  return { gy, gm, gd };
}

export function isJalaliLeapYear(jy: number): boolean {
  const g = jalaliToGregorian(jy, 12, 30);
  const back = gregorianToJalali(g.gy, g.gm, g.gd);
  return back.jy === jy && back.jm === 12 && back.jd === 30;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

/**
 * Returns weekday index starting Saturday = 0 .. Friday = 6.
 */
export function getJalaliWeekdayIndex(jy: number, jm: number, jd: number): number {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  const jsDay = new Date(gy, gm - 1, gd).getDay(); // 0=Sun..6=Sat
  return (jsDay + 1) % 7;
}

export function getTodayJalali(now: Date = new Date()): JalaliDate {
  return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function shiftJalaliMonth(jy: number, jm: number, delta: number): { jy: number; jm: number } {
  const zeroIndexed = jy * 12 + (jm - 1) + delta;
  const nextYear = Math.floor(zeroIndexed / 12);
  const nextMonth = ((zeroIndexed % 12) + 12) % 12 + 1;
  return { jy: nextYear, jm: nextMonth };
}

export function formatJalaliDateLabel(jy: number, jm: number, jd: number): string {
  const monthName = JALALI_MONTH_NAMES[jm - 1] ?? '';
  return `${toPersianDigits(jd)} ${monthName} ${toPersianDigits(jy)}`;
}

export function parseJalaliDateLabel(label?: string): JalaliDate | null {
  if (!label) return null;
  const normalized = toLatinDigits(label.trim());
  if (!normalized) return null;

  // Match "22 آذر 1405" or "22 آذر"
  const parts = normalized.split(/\s+/);
  if (parts.length >= 2) {
    const jd = Number(parts[0]);
    const jmIndex = JALALI_MONTH_NAMES.indexOf(
      parts[1] as (typeof JALALI_MONTH_NAMES)[number]
    );
    if (Number.isInteger(jd) && jd >= 1 && jd <= 31 && jmIndex !== -1) {
      const jy = parts[2] ? Number(parts[2]) : getTodayJalali().jy;
      if (Number.isInteger(jy) && jy >= 1300 && jy <= 1600) {
        return { jy, jm: jmIndex + 1, jd };
      }
    }
  }

  // Match "1405/09/22" or "1405-09-22"
  const slashMatch = normalized.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (slashMatch) {
    const jy = Number(slashMatch[1]);
    const jm = Number(slashMatch[2]);
    const jd = Number(slashMatch[3]);
    if (jy >= 1300 && jy <= 1600 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= 31) {
      return { jy, jm, jd };
    }
  }

  return null;
}

export function buildJalaliMonthCells(
  jy: number,
  jm: number,
  today: JalaliDate = getTodayJalali()
): (JalaliDayCell | null)[] {
  const firstWeekday = getJalaliWeekdayIndex(jy, jm, 1);
  const monthLength = getJalaliMonthLength(jy, jm);
  const cells: (JalaliDayCell | null)[] = [];

  for (let i = 0; i < firstWeekday; i++) {
    cells.push(null);
  }
  for (let jd = 1; jd <= monthLength; jd++) {
    cells.push({
      jy,
      jm,
      jd,
      label: formatJalaliDateLabel(jy, jm, jd),
      isToday: today.jy === jy && today.jm === jm && today.jd === jd,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

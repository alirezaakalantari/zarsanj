// Pure JS Gregorian <-> Jalali (Solar Hijri) conversion and Tehran (UTC+3:30) helpers.
// Zero external dependencies. API parameters always use Gregorian YYYY-MM-DD.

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
];

export const JALALI_WEEKDAY_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

// Fixed Iran Standard Time offset: UTC+03:30 (no DST since 2022).
const TEHRAN_OFFSET_MS = (3 * 60 + 30) * 60 * 1000;

function div(a, b) {
  return ~~(a / b);
}

function mod(a, b) {
  return a - ~~(a / b) * b;
}

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
];

function jalCal(jy) {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp = BREAKS[0];
  let jm;
  let jump = 0;

  if (jy < jp || jy >= BREAKS[bl - 1]) {
    throw new Error(`Invalid Jalali year: ${jy}`);
  }

  for (let i = 1; i < bl; i += 1) {
    jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

function g2d(gy, gm, gd) {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn) {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function j2d(jy, jm, jd) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function d2j(jdn) {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  let jd;
  let jm;

  if (k >= 0) {
    if (k <= 185) {
      jm = 1 + div(k, 31);
      jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    }
    k -= 186;
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  jm = 7 + div(k, 30);
  jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

export function gregorianToJalali(gy, gm, gd) {
  return d2j(g2d(gy, gm, gd));
}

export function jalaliToGregorian(jy, jm, jd) {
  return d2g(j2d(jy, jm, jd));
}

export function isJalaliLeapYear(jy) {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy, jm) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

/**
 * Returns 0 for Saturday (شنبه) through 6 for Friday (جمعه).
 */
export function jalaliWeekdayIndex(jy, jm, jd) {
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, jd);
  const jsDay = new Date(Date.UTC(gy, gm - 1, gd)).getUTCDay(); // 0=Sun..6=Sat
  return (jsDay + 1) % 7;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatISODate(gy, gm, gd) {
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

export function parseISODate(iso) {
  if (!iso || typeof iso !== 'string') return null;
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const gy = Number(match[1]);
  const gm = Number(match[2]);
  const gd = Number(match[3]);
  if (gm < 1 || gm > 12 || gd < 1 || gd > 31) return null;
  return { gy, gm, gd };
}

export function formatJalaliString(jy, jm, jd) {
  return `${jy}/${pad2(jm)}/${pad2(jd)}`;
}

export function todayTehranDateParts(now = new Date()) {
  const tehran = new Date(now.getTime() + TEHRAN_OFFSET_MS);
  return {
    gy: tehran.getUTCFullYear(),
    gm: tehran.getUTCMonth() + 1,
    gd: tehran.getUTCDate(),
    hh: tehran.getUTCHours(),
    mm: tehran.getUTCMinutes(),
  };
}

export function todayTehranISO(now = new Date()) {
  const { gy, gm, gd } = todayTehranDateParts(now);
  return formatISODate(gy, gm, gd);
}

export function addDaysISO(iso, days) {
  const { gy, gm, gd } = parseISODate(iso);
  return new Date(Date.UTC(gy, gm - 1, gd + days)).toISOString().slice(0, 10);
}

/**
 * Returns the Gregorian YYYY-MM-DD range for the current Jalali month so far (Tehran time).
 */
export function currentTehranMonthRange(now = new Date()) {
  const { gy, gm, gd } = todayTehranDateParts(now);
  const { jy, jm } = gregorianToJalali(gy, gm, gd);
  const first = jalaliToGregorian(jy, jm, 1);
  return {
    from: formatISODate(first.gy, first.gm, first.gd),
    to: formatISODate(gy, gm, gd),
  };
}

/**
 * Converts a Gregorian YYYY-MM-DD string to a Latin-digit Jalali string like "1405/10/03".
 */
export function isoToJalaliDisplay(iso) {
  const parsed = parseISODate(iso);
  if (!parsed) return '';
  const { jy, jm, jd } = gregorianToJalali(parsed.gy, parsed.gm, parsed.gd);
  return formatJalaliString(jy, jm, jd);
}

/**
 * Merges daily sales rows into Jalali months; the API can only group by Gregorian month.
 */
export function groupSalesByJalaliMonth(rows) {
  const months = new Map();
  for (const row of rows) {
    const { gy, gm, gd } = todayTehranDateParts(new Date(row.period));
    const { jy, jm } = gregorianToJalali(gy, gm, gd);
    const first = jalaliToGregorian(jy, jm, 1);
    const period = `${formatISODate(first.gy, first.gm, first.gd)}T00:00:00+03:30`;
    const sum = months.get(period) || { period };
    for (const key of ['invoice_count', 'sales_total', 'returns_total', 'net_total']) {
      sum[key] = (sum[key] || 0) + row[key];
    }
    months.set(period, sum);
  }
  return [...months.values()];
}

/**
 * Converts an RFC 3339 timestamp to a Jalali date in Tehran time (Latin digits).
 */
export function formatJalaliDate(timestamp) {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  const { gy, gm, gd } = todayTehranDateParts(date);
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  return formatJalaliString(jy, jm, jd);
}

/**
 * Converts an RFC 3339 timestamp to a Jalali date + HH:mm time in Tehran time (Latin digits).
 */
export function formatJalaliDateTime(timestamp) {
  if (!timestamp) return '—';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '—';
  const { gy, gm, gd, hh, mm } = todayTehranDateParts(date);
  const { jy, jm, jd } = gregorianToJalali(gy, gm, gd);
  return `${formatJalaliString(jy, jm, jd)} ${pad2(hh)}:${pad2(mm)}`;
}

/**
 * Returns an RFC 3339 timestamp string representing Tehran midnight of the given YYYY-MM-DD date.
 */
export function isoDateToTehranRFC3339(iso) {
  const parsed = parseISODate(iso);
  if (!parsed) return null;
  return `${formatISODate(parsed.gy, parsed.gm, parsed.gd)}T12:00:00+03:30`;
}

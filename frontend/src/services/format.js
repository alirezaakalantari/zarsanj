import { formatBpsToPercent, formatMgToGrams } from './calc';
import { formatJalaliDate, formatJalaliDateTime, isoToJalaliDisplay } from './jalali';

const intFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

export function formatNumber(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return intFormatter.format(Math.trunc(num));
}

export function formatRial(value, { showUnit = true, signed = false } = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return showUnit ? '0 ریال' : '0';
  const absFormatted = intFormatter.format(Math.abs(Math.trunc(num)));
  let sign = '';
  if (num < 0) sign = '-';
  else if (signed && num > 0) sign = '+';
  // An LTR isolate (U+2066..U+2069) keeps +/- left of the digits without deciding the
  // direction of the whole "amount + unit" string (a plain LRM would).
  const result = sign ? `\u2066${sign}${absFormatted}\u2069` : absFormatted;
  return showUnit ? `${result} ریال` : result;
}

export function formatWeight(mg, { showUnit = true } = {}) {
  const formatted = formatMgToGrams(mg);
  return showUnit ? `${formatted} گرم` : formatted;
}

export function formatPercent(bps, { showUnit = true } = {}) {
  const formatted = formatBpsToPercent(bps);
  return showUnit ? `${formatted}%` : formatted;
}

export function formatKarat(karat) {
  return `${Number(karat) || 0} عیار`;
}

export { formatJalaliDate, formatJalaliDateTime, isoToJalaliDisplay };

export const CATEGORY_LABELS = {
  jewelry: 'زیورآلات',
  coin: 'سکه',
  bar: 'شمش',
  melted: 'آبشده',
  used: 'دست‌دوم',
};

export const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

export const CUSTOMER_KIND_LABELS = {
  customer: 'مشتری',
  supplier: 'تأمین‌کننده',
};

export const ROLE_LABELS = {
  owner: 'مدیر',
  cashier: 'فروشنده / صندوقدار',
};

export const WAGE_TYPE_LABELS = {
  percent: 'درصدی',
  fixed_per_gram: 'مبلغ ثابت (به ازای گرم)',
};

export const INVOICE_KIND_LABELS = {
  sale: 'فروش',
  purchase: 'خرید',
  sale_return: 'برگشت از فروش',
};

export const PAYMENT_DIRECTION_LABELS = {
  receive: 'دریافت از طرف‌حساب',
  pay: 'پرداخت به طرف‌حساب',
};

export const PAYMENT_DIRECTION_SHORT = {
  receive: 'دریافت',
  pay: 'پرداخت',
};

export const PAYMENT_METHOD_LABELS = {
  cash: 'نقدی',
  card: 'کارت‌خوان / انتقال',
  cheque: 'چک',
  gold: 'طلا',
};

export const CHEQUE_STATUS_LABELS = {
  pending: 'در انتظار وصول',
  cleared: 'وصول شده',
  bounced: 'برگشتی',
};

export const MOVEMENT_DIR_LABELS = {
  in: 'ورود',
  out: 'خروج',
};

export const REF_TYPE_LABELS = {
  opening: 'موجودی اول دوره',
  invoice: 'فاکتور',
  adjustment: 'تعدیل',
};

export const LEDGER_TYPE_LABELS = {
  sale: 'فاکتور فروش',
  purchase: 'فاکتور خرید',
  sale_return: 'برگشت از فروش',
  receive: 'دریافت',
  pay: 'پرداخت',
  cheque_bounced: 'برگشت چک',
  opening: 'مانده اول دوره',
};

export const EXPENSE_CATEGORY_LABELS = {
  rent: 'اجاره',
  salary: 'حقوق و دستمزد',
  utilities: 'قبض‌ها',
  supplies: 'ملزومات',
  tax: 'مالیات و عوارض',
  other: 'سایر',
};

/**
 * Translates common English backend validation messages into clear Persian where recognized,
 * falling back to the original message so no context is ever lost.
 */
const ERROR_PATTERNS = [
  [/not enough stock for item (\d+) \((.+)\)/i, (_, id, name) => `موجودی کالای «${name}» (کد ${id}) کافی نیست.`],
  [/return exceeds what this customer bought of item (\d+) \((.+)\)/i, (_, id, name) => `مقدار برگشتی «${name}» (کد ${id}) از خرید این مشتری بیشتر است.`],
  [/payment exceeds the unpaid amount of the invoice \((\d+)\)/i, (_, rem) => `مبلغ پرداخت از مانده فاکتور (${formatRial(rem)}) بیشتر است.`],
  [/gold price \(record one first\) not found/i, () => 'هنوز قیمت روز طلا ثبت نشده است. ابتدا قیمت 18 عیار را ثبت کنید.'],
  [/opening stock was already recorded for this item/i, () => 'موجودی اول دوره قبلاً برای این کالا ثبت شده است.'],
  [/username already exists/i, () => 'این نام کاربری قبلاً ثبت شده است.'],
  [/market price is unavailable/i, () => 'دریافت قیمت بازار ممکن نشد. اینترنت را بررسی کنید یا قیمت را دستی ثبت کنید.'],
  [/mobile must look like 09123456789/i, () => 'شماره موبایل باید با 09 شروع شود و 11 رقم باشد.'],
  [/national_id must be 10 digits/i, () => 'کد ملی باید دقیقاً 10 رقم باشد.'],
  [/a purchase has no seller profit/i, () => 'فاکتور خرید سود فروشنده ندارد.'],
  [/only a pending cheque can be settled/i, () => 'وضعیت این چک قبلاً ثبت شده است.'],
  [/invoice belongs to another customer/i, () => 'این فاکتور متعلق به طرف‌حساب دیگری است.'],
  [/a sale invoice is settled with direction receive/i, () => 'تسویه فاکتور فروش باید با نوع «دریافت» ثبت شود.'],
  [/a purchase invoice is settled with direction pay/i, () => 'تسویه فاکتور خرید باید با نوع «پرداخت» ثبت شود.'],
  [/a sale_return invoice is settled with direction pay/i, () => 'تسویه برگشت از فروش باید با نوع «پرداخت» ثبت شود.'],
  [/'to' must not be before 'from'/i, () => 'تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.'],
  [/date range is too large/i, () => 'بازه زمانی انتخاب‌شده بیش از حد طولانی است (حداکثر 5 سال).'],
  [/unauthorized|invalid or missing credentials/i, () => 'نام کاربری یا رمز عبور نادرست است یا نشست شما منقضی شده است.'],
  [/forbidden|do not have permission/i, () => 'شما مجوز دسترسی به این بخش را ندارید.'],
  [/^not found$/i, () => 'مورد درخواستی یافت نشد.'],
  [/conflict/i, () => 'این عملیات به دلیل وجود سوابق مرتبط یا مقدار تکراری قابل انجام نیست.'],
];

export function localizeErrorMessage(error) {
  const raw = typeof error === 'string' ? error : error?.message || 'خطایی رخ داد.';
  for (const [pattern, formatter] of ERROR_PATTERNS) {
    const match = raw.match(pattern);
    if (match) return formatter(...match);
  }
  return raw;
}

/**
 * Decodes JWT exp claim (ms since epoch) without verifying signature. Returns null if invalid.
 */
export function parseJwtExpMs(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const payload = JSON.parse(window.atob(padded));
    if (typeof payload.exp === 'number') return payload.exp * 1000;
    return null;
  } catch {
    return null;
  }
}

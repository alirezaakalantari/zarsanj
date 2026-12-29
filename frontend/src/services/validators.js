import { parseGramsToMg, parseIntegerInput, parsePercentToBps } from './calc';

const MOBILE_RE = /^09\d{9}$/;
const NATIONAL_ID_RE = /^\d{10}$/;

export const ALLOWED_CATEGORIES = ['jewelry', 'coin', 'bar', 'melted', 'used'];
export const MAX_WEIGHT_MG = 1_000_000_000; // 1 tonne
export const MAX_AMOUNT = 10_000_000_000; // rials per gram (price/fixed wage)
export const MAX_PAYMENT = 10_000_000_000_000_000;

export function validateLogin({ username, password }) {
  const errors = {};
  if (!String(username || '').trim()) errors.username = 'نام کاربری را وارد کنید.';
  if (!String(password || '')) errors.password = 'رمز عبور را وارد کنید.';
  return errors;
}

export function validateUserForm({ name, username, password, role }) {
  const errors = {};
  const trimmedName = String(name || '').trim();
  const trimmedUser = String(username || '').trim();
  const pwd = String(password || '');

  if (!trimmedName) errors.name = 'نام و نام خانوادگی الزامی است.';
  if (trimmedUser.length < 3 || trimmedUser.length > 50) {
    errors.username = 'نام کاربری باید بین 3 تا 50 کاراکتر باشد.';
  }
  if (pwd.length < 8 || pwd.length > 72) {
    errors.password = 'رمز عبور باید بین 8 تا 72 کاراکتر باشد.';
  }
  if (role !== 'owner' && role !== 'cashier') {
    errors.role = 'نقش کاربر را انتخاب کنید.';
  }
  return errors;
}

export function validateSignup({ shop_name, name, username, password, password2 }) {
  const errors = validateUserForm({ name, username, password, role: 'owner' });
  const shop = String(shop_name || '').trim();
  if (!shop) errors.shop_name = 'نام فروشگاه الزامی است.';
  else if (shop.length > 80) errors.shop_name = 'نام فروشگاه حداکثر 80 کاراکتر می‌تواند باشد.';
  if (!errors.password && password !== password2) errors.password2 = 'تکرار رمز عبور یکسان نیست.';
  return errors;
}

export function validateCustomerForm({ name, mobile, national_id, kind, opening_amount, credit_limit }) {
  const errors = {};
  const trimmedName = String(name || '').trim();
  const trimmedMobile = String(mobile || '').trim();
  const trimmedNationalId = String(national_id || '').trim();

  if (!trimmedName) errors.name = 'نام طرف‌حساب الزامی است.';
  else if (trimmedName.length > 200) errors.name = 'نام حداکثر 200 کاراکتر می‌تواند باشد.';

  if (trimmedMobile && !MOBILE_RE.test(trimmedMobile)) {
    errors.mobile = 'شماره موبایل باید به شکل 09123456789 باشد.';
  }
  if (trimmedNationalId && !NATIONAL_ID_RE.test(trimmedNationalId)) {
    errors.national_id = 'کد ملی باید دقیقاً 10 رقم باشد.';
  }
  if (kind && kind !== 'customer' && kind !== 'supplier') {
    errors.kind = 'نوع طرف‌حساب نامعتبر است.';
  }
  for (const [key, value] of Object.entries({ opening_amount, credit_limit })) {
    if (parseIntegerInput(value || '') === null) errors[key] = 'مبلغ باید عدد صحیح و بدون علامت (ریال) باشد.';
  }
  return errors;
}

export function validateExpenseForm({ amount, spent_on }) {
  const errors = {};
  const amt = parseIntegerInput(amount);
  if (!amt || amt > MAX_PAYMENT) errors.amount = 'مبلغ باید عدد صحیح مثبت (ریال) باشد.';
  if (!spent_on) errors.spent_on = 'تاریخ هزینه را انتخاب کنید.';
  return errors;
}

export function validateItemForm({ name, category, karat, weight_grams, wage_type, wage_input }) {
  const errors = {};
  if (!String(name || '').trim()) errors.name = 'نام کالا الزامی است.';
  if (!ALLOWED_CATEGORIES.includes(category)) errors.category = 'دسته‌بندی معتبر انتخاب کنید.';

  const karatNum = parseIntegerInput(karat);
  if (karatNum === null || karatNum < 1 || karatNum > 24) {
    errors.karat = 'عیار باید عدد صحیح بین 1 تا 24 باشد.';
  }

  if (String(weight_grams || '').trim()) {
    const mg = parseGramsToMg(weight_grams);
    if (mg === null || mg < 0 || mg > MAX_WEIGHT_MG) {
      errors.weight_grams = 'وزن معتبر وارد کنید (حداکثر 3 رقم اعشار).';
    }
  }

  if (wage_type === 'percent') {
    const bps = parsePercentToBps(wage_input || '0');
    if (bps === null || bps < 0 || bps > 10000) {
      errors.wage_input = 'درصد اجرت باید بین 0 تا 100 (حداکثر 2 رقم اعشار) باشد.';
    }
  } else if (wage_type === 'fixed_per_gram') {
    const amt = parseIntegerInput(wage_input || '0');
    if (amt === null || amt < 0 || amt > MAX_AMOUNT) {
      errors.wage_input = 'اجرت ثابت باید عدد صحیح غیرمنفی (ریال بر گرم) باشد.';
    }
  } else {
    errors.wage_type = 'نوع اجرت نامعتبر است.';
  }

  return errors;
}

export function validatePriceForm(priceInput) {
  const price = parseIntegerInput(priceInput);
  if (!price || price <= 0 || price > MAX_AMOUNT) {
    return 'قیمت هر گرم 18 عیار باید عدد صحیح مثبت (ریال) باشد.';
  }
  return '';
}

export function validateOpeningStock({ item_id, weight_grams, quantity }) {
  const errors = {};
  if (!item_id) errors.item_id = 'کالا را انتخاب کنید.';
  const mg = parseGramsToMg(weight_grams);
  if (mg === null || mg <= 0 || mg > MAX_WEIGHT_MG) {
    errors.weight_grams = 'وزن مثبت معتبر وارد کنید (حداکثر 3 رقم اعشار).';
  }
  const qty = parseIntegerInput(quantity);
  if (qty === null || qty <= 0 || qty > 1_000_000) {
    errors.quantity = 'تعداد باید عدد صحیح مثبت باشد.';
  }
  return errors;
}

export function validatePaymentForm({
  customer_id,
  method,
  amount,
  weight_grams,
  karat,
  cheque_number,
  cheque_due_date,
}) {
  const errors = {};
  if (!customer_id) errors.customer_id = 'طرف‌حساب را انتخاب کنید.';
  if (method === 'gold') {
    const mg = parseGramsToMg(weight_grams);
    if (mg === null || mg <= 0 || mg > MAX_WEIGHT_MG) {
      errors.weight_grams = 'وزن طلای مثبت معتبر وارد کنید.';
    }
    const k = parseIntegerInput(karat);
    if (k === null || k < 1 || k > 24) {
      errors.karat = 'عیار باید بین 1 تا 24 باشد.';
    }
  } else {
    const amt = parseIntegerInput(amount);
    if (amt === null || amt <= 0 || amt > MAX_PAYMENT) {
      errors.amount = 'مبلغ باید عدد صحیح مثبت (ریال) باشد.';
    }
  }
  if (method === 'cheque') {
    if (!String(cheque_number || '').trim()) errors.cheque_number = 'شماره چک را وارد کنید.';
    if (!cheque_due_date) errors.cheque_due_date = 'تاریخ سررسید چک را انتخاب کنید.';
  }
  return errors;
}

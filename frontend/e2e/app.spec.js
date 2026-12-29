import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { addDaysISO, isoToJalaliDisplay, todayTehranISO } from '../src/services/jalali.js';

// One shop, one story: every step uses the data made by the steps before it.
test.describe.configure({ mode: 'serial' });

const OWNER = { username: 'admin', password: 'e2e-owner-pass' };
const SECOND = { username: 'second', password: 'second-pass-1' };
const CASHIER = { username: 'cashier1', password: 'cashier-pass-1' };
const CUSTOMER = 'مشتری آزمایشی';
const ITEM = 'انگشتر آزمایشی';
// 2.5 g 18k at 100,000,000/g = 250,000,000 gold; wage 7% + profit 7% = 35,000,000; VAT 10% of that.
const INVOICE_TOTAL = '288,500,000 ریال';

let page;
let token;
let customerId;
const pageErrors = [];

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));
});
test.afterAll(() => page.close());
test.afterEach(() => expect(pageErrors, 'uncaught browser errors').toEqual([]));

async function login({ username, password }) {
  await page.goto('/login');
  await page.fill('#login-username', username);
  await page.fill('#login-password', password);
  await page.getByRole('button', { name: 'ورود به سامانه' }).click();
}

async function api(method, url, data) {
  const res = await page.request.fetch(`/api${url}`, {
    method,
    data,
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(res.ok(), `${method} ${url} -> ${res.status()}`).toBeTruthy();
  return res.status() === 204 ? null : res.json();
}

// Persian reads right to left: the number comes first, so "ریال" sits to its left.
const unitIsLeft = (locator) =>
  locator.evaluate((el) => {
    const x = (word) => {
      const range = document.createRange();
      const start = el.textContent.indexOf(word);
      range.setStart(el.firstChild, start);
      range.setEnd(el.firstChild, start + word.length);
      return range.getBoundingClientRect().left;
    };
    return x('ریال') < x(el.textContent.match(/\d[\d,]*/)[0]);
  });

const button = (name) => page.getByRole('button', { name, exact: true });

test('wrong password shows a Persian error', async () => {
  await login({ username: OWNER.username, password: 'wrong-password' });
  await expect(page.getByRole('alert')).toContainText('نام کاربری یا رمز عبور نادرست است');
});

test('owner logs in', async () => {
  await login(OWNER);
  await expect(page.getByRole('heading', { name: /سلام/ })).toBeVisible();
  token = await page.evaluate(() => localStorage.getItem('zarsanj_token'));
});

test('record gold price typed with Persian digits', async () => {
  await page.goto('/prices');
  await page.fill('#price18-input', '۱۰۰۰۰۰۰۰۰');
  await button('ثبت قیمت روز').click();
  await expect(page.getByRole('cell', { name: '100,000,000 ریال' })).toBeVisible();
});

test('create customer', async () => {
  await page.goto('/customers');
  await button('طرف‌حساب جدید').click();
  await page.fill('#cust-name', CUSTOMER);
  await page.fill('#cust-mobile', '۰۹۱۲۳۴۵۶۷۸۹');
  await button('ثبت طرف‌حساب').click();
  await expect(page.getByRole('cell', { name: '09123456789' })).toBeVisible();
  customerId = (await api('GET', '/customers')).data[0].id;
});

test('create item and opening stock', async () => {
  await page.goto('/items');
  await button('کالای جدید').click();
  await page.fill('#it-name', ITEM);
  await page.fill('#it-weight', '۲٫۵');
  await page.fill('#it-wage-val', '7');
  await button('ثبت کالا').click();
  await expect(page.getByRole('cell', { name: ITEM, exact: true })).toBeVisible();

  await page.goto('/inventory');
  await button('ثبت موجودی اول دوره').click();
  await page.selectOption('#op-item', { index: 1 });
  await page.fill('#op-weight', '25');
  await page.fill('#op-qty', '10');
  await button('ثبت موجودی').click();
  await expect(page.getByRole('cell', { name: '25 گرم', exact: true })).toBeVisible();
});

test('a comma used as decimal mark is rejected, not read as 15 grams', async () => {
  await page.goto('/inventory');
  await button('ثبت موجودی اول دوره').click();
  await page.selectOption('#op-item', { index: 1 });
  await page.fill('#op-weight', '1,5');
  await button('ثبت موجودی').click();
  await expect(page.getByText('وزن مثبت معتبر وارد کنید')).toBeVisible();
});

test('sale invoice: preview equals server total', async () => {
  await page.goto('/invoices/new');
  await page.selectOption('#new-inv-customer', String(customerId));
  await page.getByLabel('کالای ردیف 1').selectOption({ index: 1 });
  await page.getByLabel('سود ردیف 1').fill('7');
  await expect(page.locator('.summary-row.total')).toContainText(INVOICE_TOTAL);
  await button('بررسی و ثبت فاکتور').click();
  // The price moves while the seller reads the summary; the invoice keeps the rate shown.
  await api('POST', '/prices', { price18_per_gram: 120_000_000 });
  await button('تأیید و ثبت نهایی').click();
  await expect(page).toHaveURL(/\/invoices\/\d+$/);
  await expect(page.locator('.summary-row.total')).toContainText(INVOICE_TOTAL);
  await api('POST', '/prices', { price18_per_gram: 100_000_000 });
});

test('partial payment from the invoice page', async () => {
  await page.locator('.page-header-actions').getByRole('button', { name: 'ثبت پرداخت' }).click();
  await page.fill('#qp-amount', '88,500,000');
  await page.locator('button[form="quick-pay-form"]').click();
  await expect(page.getByText('پرداخت ناقص')).toBeVisible();
});

test('payments page: stacked dialogs leave the page scrollable', async () => {
  await page.goto('/payments');
  await button('ثبت دریافت / پرداخت').click();
  await page.selectOption('#pf-cust', String(customerId));
  await page.fill('#pf-amount', '1000000');
  await page.locator('#pf-date').click();
  await button('امروز').click();
  await button('بررسی و ثبت').click();
  await button('تأیید و ثبت').click();
  await expect(page.getByText('دریافت/پرداخت با موفقیت ثبت شد.')).toBeVisible();
  await expect(page.locator('.modal-backdrop')).toHaveCount(0);
  expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
});

test('a payment dated today gets the real time, so the ledger stays in order', async () => {
  const [latest] = (await api('GET', '/payments')).data;
  expect(Math.abs(Date.parse(latest.paid_at) - Date.now())).toBeLessThan(60_000);
});

test('customer ledger: balance and Persian descriptions', async () => {
  await page.goto(`/customers/${customerId}`);
  // 288,500,000 - 88,500,000 - 1,000,000
  await expect(page.locator('.stat-value').first()).toHaveText('\u2066+199,000,000\u2069 ریال');
  const table = page.locator('.data-table');
  await expect(table.getByRole('row')).toHaveCount(4);
  await expect(table).not.toContainText(/invoice|cash/);
  expect(await unitIsLeft(page.locator('.stat-value').first())).toBe(true);
});

test('cheque: due date, dashboard reminder, and a bounce brings the debt back', async () => {
  await page.goto('/payments');
  await button('ثبت دریافت / پرداخت').click();
  await page.selectOption('#pf-cust', String(customerId));
  await page.selectOption('#pf-method', 'cheque');
  await page.fill('#pf-amount', '99000000');
  await button('بررسی و ثبت').click();
  await expect(page.getByText('تاریخ سررسید چک را انتخاب کنید.')).toBeVisible();
  await page.fill('#pf-cheque-number', '۱۲۳۴۵۶');
  await page.fill('#pf-cheque-bank', 'ملت');
  await page.locator('#pf-cheque-due').click();
  await button('امروز').click();
  await button('بررسی و ثبت').click();
  await button('تأیید و ثبت').click();
  await expect(page.locator('.data-table').getByText('در انتظار وصول')).toBeVisible();

  // Due in exactly 7 days is listed on the dashboard, 8 days is not.
  for (const days of [7, 8]) {
    await api('POST', '/payments', {
      customer_id: customerId, direction: 'receive', method: 'cheque', amount: 1,
      cheque_number: `due-${days}`, cheque_due_date: addDaysISO(todayTehranISO(), days),
    });
  }
  await page.goto('/');
  const due = page.locator('#due-cheques');
  await expect(due.getByText('123456')).toBeVisible();
  await expect(due.getByText('due-7')).toBeVisible();
  await expect(due.getByText('due-8')).toHaveCount(0);
  await expect(due.getByText(isoToJalaliDisplay(todayTehranISO()))).toBeVisible();

  const balance = async () => (await api('GET', `/customers/${customerId}/ledger`)).balance_rial;
  expect(await balance()).toBe(199_000_000 - 99_000_000 - 2);
  await due.getByRole('link', { name: 'همه چک‌های در انتظار' }).click();
  await expect(page.locator('#pay-filter-cheque')).toHaveValue('pending');
  const row = page.getByRole('row').filter({ hasText: '123456' });
  await row.getByRole('button', { name: 'برگشت خورد' }).click();
  await button('تأیید برگشت').click();
  await expect(page.getByText('وضعیت چک ثبت شد.')).toBeVisible();
  await expect(row).toHaveCount(0);
  expect(await balance()).toBe(199_000_000 - 2);
  await page.goto(`/customers/${customerId}`);
  await expect(page.locator('.data-table').getByText('برگشت چک')).toBeVisible();
});

test('reports load and CSV downloads', async () => {
  await page.goto('/reports');
  await expect(page.getByRole('cell', { name: '288,500,000 ریال' }).first()).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), button('خروجی CSV').click()]);
  expect(download.suggestedFilename()).toBe('sales.csv');
  await page.selectOption('#rep-group', 'month');
  await expect(page.getByRole('cell', { name: /^\d{4}\/\d\d\/01$/ })).toBeVisible();
  const [monthly] = await Promise.all([page.waitForEvent('download'), button('خروجی CSV').click()]);
  expect(readFileSync(await monthly.path(), 'utf8')).toContain(',1,288500000,0,288500000');
  await page.getByRole('tab', { name: 'سود و زیان' }).click();
  await expect(page.getByText('35,000,000 ریال').first()).toBeVisible();
  await page.getByRole('tab', { name: 'بدهکاران و بستانکاران' }).click();
  await expect(page.getByRole('cell', { name: CUSTOMER, exact: true })).toBeVisible();
});

test('shop expenses lower the net profit', async () => {
  await page.goto('/expenses');
  await button('هزینه جدید').click();
  await button('ثبت هزینه').click();
  await expect(page.getByText('مبلغ باید عدد صحیح مثبت (ریال) باشد.')).toBeVisible();
  await page.fill('#exp-amount', '۵,۰۰۰,۰۰۰');
  await page.fill('#exp-notes', 'اجاره آزمایشی');
  await button('ثبت هزینه').click();
  await expect(page.getByRole('cell', { name: 'اجاره آزمایشی' })).toBeVisible();
  await expect(page.getByRole('cell', { name: isoToJalaliDisplay(todayTehranISO()), exact: true })).toBeVisible();
  // 35,000,000 wage and profit - 5,000,000 rent
  await expect(page.locator('.stat-value').nth(2)).toHaveText('30,000,000 ریال');
  await page.goto('/reports');
  await page.getByRole('tab', { name: 'سود و زیان' }).click();
  await expect(page.locator('.stat-value').first()).toHaveText('30,000,000 ریال');

  await page.goto('/expenses');
  await page.getByRole('button', { name: /^حذف هزینه اجاره/ }).click();
  await button('حذف').click();
  await expect(page.getByText('در این بازه هزینه‌ای ثبت نشده است')).toBeVisible();
  await expect(page.locator('.stat-value').nth(2)).toHaveText('35,000,000 ریال');
});

test('opening balance starts the ledger, and the credit limit warns on a sale', async () => {
  await page.goto('/customers');
  await button('طرف‌حساب جدید').click();
  await page.fill('#cust-name', 'مشتری اعتباری');
  await page.fill('#cust-opening', '20,000,000');
  await page.fill('#cust-credit', '۲۰۰۰۰۰۰۰۰');
  await button('ثبت طرف‌حساب').click();
  await page.getByRole('cell', { name: 'مشتری اعتباری', exact: true }).getByRole('link').click();
  await expect(page.locator('.data-table').getByText('مانده اول دوره')).toBeVisible();
  await expect(page.locator('.stat-value').first()).toHaveText('\u2066+20,000,000\u2069 ریال');

  const id = page.url().split('/').pop();
  await page.goto('/invoices/new');
  await page.getByLabel('کالای ردیف 1').selectOption({ index: 1 });
  const warning = page.getByRole('status').filter({ hasText: 'سقف اعتبار' });
  await page.selectOption('#new-inv-customer', String(customerId));
  // 250,000,000 gold + 17,500,000 wage + 1,750,000 VAT
  await expect(page.locator('.summary-row.total')).toContainText('269,250,000 ریال');
  await expect(warning).toHaveCount(0);
  await page.selectOption('#new-inv-customer', id);
  await expect(warning).toContainText('289,250,000 ریال');
  // Only a warning: a customer who pays right away must still be served.
  await button('بررسی و ثبت فاکتور').click();
  await expect(page.getByText('این فروش از سقف اعتبار مشتری می‌گذرد.')).toBeVisible();
  await expect(button('تأیید و ثبت نهایی')).toBeEnabled();
  await button('انصراف').last().click();

  // Editing shows the stored values and can turn a debt into a credit.
  await page.goto('/customers');
  await button('ویرایش مشتری اعتباری').click();
  await expect(page.locator('#cust-credit')).toHaveValue('200000000');
  await page.selectOption('#cust-opening-side', 'creditor');
  await button('ذخیره تغییرات').click();
  await expect(page.locator('.modal-backdrop')).toHaveCount(0);
  expect((await api('GET', `/customers/${id}/ledger`)).balance_rial).toBe(-20_000_000);
});

test('returning more than the customer bought is refused in Persian', async () => {
  await page.goto('/invoices/new');
  await page.selectOption('#new-inv-kind', 'sale_return');
  await page.selectOption('#new-inv-customer', String(customerId));
  await page.getByLabel('کالای ردیف 1').selectOption({ index: 1 });
  await page.getByLabel('تعداد ردیف 1').fill('2');
  await button('بررسی و ثبت فاکتور').click();
  await button('تأیید و ثبت نهایی').click();
  await expect(page.getByText('از خرید این مشتری بیشتر است')).toBeVisible();
});

test('a network blip at startup does not log the user out', async () => {
  await page.route('**/api/auth/me', (route) => route.abort());
  await page.goto('/customers');
  await expect(page).toHaveURL(/\/login/);
  await page.unroute('**/api/auth/me');
  await page.goto('/customers');
  await expect(page.getByRole('cell', { name: CUSTOMER, exact: true })).toBeVisible();
});

test('older customers stay selectable past 200 records', async () => {
  for (let i = 0; i < 200; i += 1) await api('POST', '/customers', { name: `bulk ${i}` });
  await page.goto('/invoices/new');
  await expect(page.locator(`#new-inv-customer option[value="${customerId}"]`)).toHaveCount(1);
});

// Waits for the search to apply and for each page to arrive, so no click hits a list mid-swap.
async function goToLastCustomerPage(total) {
  await page.fill('#customer-search', 'bulk 1');
  await expect(page.getByText(`از ${total} مورد`)).toBeVisible();
  for (let start = 21; start <= 101; start += 20) {
    await button('بعدی').click();
    await expect(page.getByText(`نمایش ${start} تا`)).toBeVisible();
  }
}

test('deleting the only row of the last page goes back one page', async () => {
  await page.goto('/customers');
  await goToLastCustomerPage(111);
  const rows = (await api('GET', '/customers?q=bulk%201&limit=20&offset=100')).data;
  for (const c of rows.slice(1)) await api('DELETE', `/customers/${c.id}`);
  await page.reload();
  await goToLastCustomerPage(101);
  await page.getByRole('button', { name: `حذف ${rows[0].name}` }).click();
  await button('حذف').click();
  await expect(page.getByText('نمایش 81 تا 100')).toBeVisible();
});

test('cashier cannot reach owner pages', async () => {
  await api('POST', '/users', { name: 'Cashier', ...CASHIER, role: 'cashier' });
  await page.goto('/users');
  await expect(page.getByRole('cell', { name: CASHIER.username, exact: true })).toBeVisible();
  await button('خروج از حساب').click();
  await login(CASHIER);
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /سلام/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'گزارش‌ها' })).toHaveCount(0);
  for (const url of ['/reports', '/expenses', '/users']) {
    await page.goto(url);
    await expect(page.getByText('دسترسی محدود شده است')).toBeVisible();
  }
  // Money terms are the owner's; a cashier can still add a customer.
  await page.goto('/customers');
  await button('طرف‌حساب جدید').click();
  await expect(page.locator('#cust-credit')).toHaveCount(0);
  await page.fill('#cust-name', 'مشتری فروشنده');
  await button('ثبت طرف‌حساب').click();
  await expect(page.getByRole('cell', { name: 'مشتری فروشنده', exact: true })).toBeVisible();
});

test('layout: no mobile menu on desktop, no sideways scroll on phones, unit left of amount', async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.locator('.stat-value').first()).toContainText('ریال');
  await expect(page.locator('.mobile-menu-btn')).toBeHidden();
  await expect(page.locator('.sidebar-close-btn')).toBeHidden();

  expect(await unitIsLeft(page.locator('.stat-value').first())).toBe(true);

  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('.mobile-menu-btn')).toBeVisible();
  await expect(page.locator('.data-table').first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(0);
});

test('signup opens an empty shop, and each account keeps its own data', async () => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await button('خروج از حساب').click();
  await page.getByRole('link', { name: 'ثبت‌نام کنید' }).click();
  await page.fill('#signup-shop_name', 'گالری دوم');
  await page.fill('#signup-name', 'مدیر دوم');
  await page.fill('#signup-username', OWNER.username);
  await page.fill('#signup-password', SECOND.password);
  await page.fill('#signup-password2', 'something else');
  await button('ساخت حساب و ورود').click();
  await expect(page.getByText('تکرار رمز عبور یکسان نیست')).toBeVisible();
  await page.fill('#signup-password2', SECOND.password);
  await button('ساخت حساب و ورود').click();
  await expect(page.getByText('این نام کاربری قبلاً ثبت شده است')).toBeVisible();
  await page.fill('#signup-username', SECOND.username);
  await button('ساخت حساب و ورود').click();

  await expect(page.locator('.brand-subtitle')).toHaveText('گالری دوم');
  await expect(page.getByText('هنوز فاکتوری ثبت نشده است')).toBeVisible();
  await page.goto('/customers');
  await expect(page.getByText('طرف‌حسابی یافت نشد')).toBeVisible();
  await button('طرف‌حساب جدید').click();
  await page.fill('#cust-name', 'مشتری فروشگاه دوم');
  await button('ثبت طرف‌حساب').click();
  const mine = page.getByRole('cell', { name: 'مشتری فروشگاه دوم', exact: true });
  await expect(mine).toBeVisible();

  await button('خروج از حساب').click();
  await login(OWNER);
  await expect(page.locator('.brand-subtitle')).not.toHaveText('گالری دوم');
  await page.goto('/customers');
  await expect(page.getByRole('cell', { name: 'مشتری فروشنده', exact: true })).toBeVisible();
  await expect(mine).toHaveCount(0);

  await button('خروج از حساب').click();
  await login(SECOND);
  await expect(page.locator('.brand-subtitle')).toHaveText('گالری دوم');
  await page.goto('/customers');
  await expect(mine).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(1);
});

test('market price: one click records it, and a failure says so', async () => {
  const banner = page.getByText('هنوز قیمت روز طلای 18 عیار ثبت نشده است؛');
  const fetchPrice = page.locator('.banner-strip').getByRole('button', { name: 'دریافت قیمت روز بازار' });
  await expect(banner).toBeVisible();
  await fetchPrice.click(); // nothing answers yet
  await expect(page.getByText('دریافت قیمت بازار ممکن نشد')).toBeVisible();

  const row = ['246,285,000', '245,037,000', '247,714,000', '247,047,000', '745000', '0.3%', '2026/12/28', '1405/10/07'];
  const market = createServer((_, res) => res.end(JSON.stringify({ data: [row] })));
  await new Promise((resolve) => market.listen(8099, resolve));
  try {
    await fetchPrice.click();
    await expect(page.getByText('قیمت بازار ثبت شد: 247,047,000 ریال')).toBeVisible();
    await expect(banner).toHaveCount(0);
    await page.goto('/prices');
    await expect(page.getByRole('cell', { name: 'بازار 1405/10/07 (tgju.org)' })).toBeVisible();

    // Typing a price switches to manual; the switch brings the market price back.
    await expect(button('خودکار')).toHaveAttribute('aria-pressed', 'true');
    await page.fill('#price18-input', '250000000');
    await button('ثبت قیمت روز').click();
    await expect(button('دستی')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.price-pill')).toContainText('250,000,000');
    await button('خودکار').click();
    await expect(button('خودکار')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.price-pill')).toContainText('247,047,000');
  } finally {
    market.closeAllConnections();
    await new Promise((resolve) => market.close(resolve));
  }

  // A price from an earlier day brings the reminder back.
  await page.route('**/api/prices/latest', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, json: { ...(await res.json()), created_at: '2026-12-01T09:00:00Z' } });
  });
  await page.reload();
  await expect(page.getByText('قیمت طلا مربوط به 1405/09/10 است')).toBeVisible();
  await page.unroute('**/api/prices/latest');
});

test('changing the account in another tab restarts this one', async () => {
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', { key: 'zarsanj_token' })));
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole('heading', { name: /سلام/ })).toBeVisible();
});

import { describe, expect, it } from 'vitest';
import {
  calcInvoiceLine,
  formatBpsToPercent,
  formatMgToGrams,
  goldValue,
  karatPrice,
  ledgerSign,
  mulDiv,
  parseGramsToMg,
  parsePercentToBps,
} from './calc';
import {
  currentTehranMonthRange,
  gregorianToJalali,
  groupSalesByJalaliMonth,
  isJalaliLeapYear,
  jalaliMonthLength,
  jalaliToGregorian,
  jalaliWeekdayIndex,
  isoToJalaliDisplay,
} from './jalali';
import {
  validateCustomerForm,
  validateExpenseForm,
  validateItemForm,
  validatePaymentForm,
  validateSignup,
  validateUserForm,
} from './validators';

describe('calc (mirrors backend/internal/model/calc_test.go)', () => {
  it('mulDiv rounds half up and handles large products without overflow', () => {
    expect(mulDiv(10, 3, 4)).toBe(8);
    expect(mulDiv(7, 1, 2)).toBe(4);
    expect(mulDiv(0, 5, 3)).toBe(0);
    // Product exceeds int64 max when unscaled, matches Go big.Int vector
    expect(mulDiv(5_000_000_000, 5_000_000_000, 1000)).toBe(25_000_000_000_000_000);
  });

  it('karatPrice derives karats accurately', () => {
    expect(karatPrice(18_000_000, 24)).toBe(24_000_000);
    expect(karatPrice(18_000_000, 18)).toBe(18_000_000);
    expect(karatPrice(18_000_000, 21)).toBe(21_000_000);
  });

  it('goldValue computes milligrams * rials/gram accurately', () => {
    expect(goldValue(10_000, 18_000_000)).toBe(180_000_000);
    expect(goldValue(2_500, 18_000_000)).toBe(45_000_000);
  });

  it('calcInvoiceLine matches percent wage vector', () => {
    const item = { id: 1, karat: 18, wage_type: 'percent', wage_value: 700 };
    const l = calcInvoiceLine('sale', item, 10_000, 18_000_000, 500, 1000);
    expect(l.gold_amount).toBe(180_000_000);
    expect(l.wage_amount).toBe(12_600_000);
    expect(l.profit_amount).toBe(9_000_000);
    expect(l.vat_amount).toBe(2_160_000);
    expect(l.total).toBe(180_000_000 + 12_600_000 + 9_000_000 + 2_160_000);
  });

  it('calcInvoiceLine matches fixed per gram wage vector', () => {
    const item = { id: 2, karat: 18, wage_type: 'fixed_per_gram', wage_value: 500_000 };
    const l = calcInvoiceLine('sale', item, 2_500, 18_000_000, 0, 1000);
    expect(l.wage_amount).toBe(1_250_000);
    expect(l.vat_amount).toBe(125_000);
  });

  it('calcInvoiceLine prices purchases at gold value only', () => {
    const item = { id: 3, karat: 18, wage_type: 'percent', wage_value: 700 };
    const l = calcInvoiceLine('purchase', item, 10_000, 18_000_000, 500, 1000);
    expect(l.wage_amount).toBe(0);
    expect(l.profit_amount).toBe(0);
    expect(l.vat_amount).toBe(0);
    expect(l.total).toBe(l.gold_amount);
  });

  it('ledgerSign matches backend signs', () => {
    expect(ledgerSign('sale')).toBe(1);
    expect(ledgerSign('pay')).toBe(1);
    expect(ledgerSign('purchase')).toBe(-1);
    expect(ledgerSign('sale_return')).toBe(-1);
    expect(ledgerSign('receive')).toBe(-1);
  });

  it('parses and formats grams and basis points without floats', () => {
    expect(parseGramsToMg('4.25')).toBe(4250);
    expect(parseGramsToMg('0.005')).toBe(5);
    expect(parseGramsToMg('12')).toBe(12000);
    expect(parseGramsToMg('1.2345')).toBeNull();
    expect(formatMgToGrams(4250)).toBe('4.25');
    expect(formatMgToGrams(1000)).toBe('1');
    expect(parsePercentToBps('7.5')).toBe(750);
    expect(parsePercentToBps('100')).toBe(10000);
    expect(parsePercentToBps('101')).toBeNull();
    expect(formatBpsToPercent(750)).toBe('7.5');
    expect(formatBpsToPercent(1000)).toBe('10');
  });
});

describe('jalali calendar helpers', () => {
  it('converts known Gregorian <-> Jalali dates accurately', () => {
    expect(gregorianToJalali(2026, 3, 21)).toEqual({ jy: 1405, jm: 1, jd: 1 });
    expect(jalaliToGregorian(1405, 1, 1)).toEqual({ gy: 2026, gm: 3, gd: 21 });
    expect(isoToJalaliDisplay('2026-12-24')).toBe('1405/10/03');
  });

  it('handles leap year 1403 correctly', () => {
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(jalaliMonthLength(1403, 12)).toBe(30);
    expect(isJalaliLeapYear(1404)).toBe(false);
    expect(jalaliMonthLength(1404, 12)).toBe(29);
  });

  it('computes Saturday-first weekday index', () => {
    // 2026-03-21 is Saturday -> index 0
    expect(jalaliWeekdayIndex(1405, 1, 1)).toBe(0);
    // 2026-12-24 is Thursday -> index 5
    expect(jalaliWeekdayIndex(1405, 10, 3)).toBe(5);
  });
});

describe('validators', () => {
  it('validates customer mobile and national_id rules', () => {
    expect(Object.keys(validateCustomerForm({ name: 'علی', mobile: '09123456789', national_id: '0012345678', kind: 'customer' }))).toHaveLength(0);
    expect(validateCustomerForm({ name: '', mobile: '123', national_id: '99', kind: 'customer' })).toHaveProperty('name');
    expect(validateCustomerForm({ name: 'علی', mobile: '123', national_id: '99', kind: 'customer' })).toHaveProperty('mobile');
    expect(validateCustomerForm({ name: 'علی', mobile: '', national_id: '99', kind: 'customer' })).toHaveProperty('national_id');
  });

  it('validates opening balance, credit limit and expenses', () => {
    const customer = { name: 'علی', mobile: '', national_id: '', kind: 'customer' };
    expect(validateCustomerForm({ ...customer, opening_amount: '۸۵,۰۰۰', credit_limit: '' })).toEqual({});
    expect(validateCustomerForm({ ...customer, opening_amount: '-5', credit_limit: '1.5' })).toEqual({
      opening_amount: expect.any(String),
      credit_limit: expect.any(String),
    });
    expect(validateExpenseForm({ amount: '100', spent_on: '2026-12-28' })).toEqual({});
    expect(Object.keys(validateExpenseForm({ amount: '0', spent_on: '' }))).toEqual(['amount', 'spent_on']);
  });

  it('validates signup', () => {
    const form = { shop_name: 'گالری', name: 'علی', username: 'ali', password: '12345678', password2: '12345678' };
    expect(validateSignup(form)).toEqual({});
    expect(Object.keys(validateSignup({ ...form, shop_name: ' ', password2: 'x' }))).toEqual(['shop_name', 'password2']);
    expect(Object.keys(validateSignup({ ...form, password: '123', password2: '1' }))).toEqual(['password']);
  });

  it('validates item, user, and payment forms', () => {
    expect(Object.keys(validateItemForm({ name: 'انگشتر', category: 'jewelry', karat: '18', weight_grams: '3.2', wage_type: 'percent', wage_input: '7' }))).toHaveLength(0);
    expect(validateUserForm({ name: 'a', username: 'ab', password: '123', role: 'cashier' })).toHaveProperty('username');
    expect(validateUserForm({ name: 'a', username: 'ab', password: '123', role: 'cashier' })).toHaveProperty('password');
    expect(Object.keys(validatePaymentForm({ customer_id: '1', method: 'gold', weight_grams: '2.5', karat: '18' }))).toHaveLength(0);
    expect(validatePaymentForm({ customer_id: '1', method: 'cash', amount: '0' })).toHaveProperty('amount');
    const cheque = { customer_id: '1', method: 'cheque', amount: '5' };
    expect(Object.keys(validatePaymentForm(cheque))).toEqual(['cheque_number', 'cheque_due_date']);
    expect(validatePaymentForm({ ...cheque, cheque_number: '12', cheque_due_date: '2027-01-05' })).toEqual({});
  });
});

describe('Jalali months in reports', () => {
  it('starts the current month on its first Jalali day', () => {
    // 1405/10/07
    expect(currentTehranMonthRange(new Date('2026-12-28T12:00:00Z'))).toEqual({ from: '2026-12-22', to: '2026-12-28' });
  });

  it('splits one Gregorian month into two Jalali months', () => {
    const day = (period, n) => ({ period, invoice_count: 1, sales_total: n, returns_total: 1, net_total: n - 1 });
    const rows = [day('2026-12-20T20:30:00Z', 10), day('2026-12-21T20:30:00Z', 20), day('2026-12-27T20:30:00Z', 30)];
    expect(groupSalesByJalaliMonth(rows)).toEqual([
      { period: '2026-11-22T00:00:00+03:30', invoice_count: 1, sales_total: 10, returns_total: 1, net_total: 9 },
      { period: '2026-12-22T00:00:00+03:30', invoice_count: 2, sales_total: 50, returns_total: 2, net_total: 48 },
    ]);
  });
});

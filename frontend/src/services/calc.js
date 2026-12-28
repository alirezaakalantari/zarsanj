// Exact BigInt integer arithmetic mirroring backend/internal/model/calc.go.
// Money is integer rials; weight is integer milligrams (1 g = 1000 mg).
// Rates (percent wage, profit_bps, vat_bps) are integer basis points (1% = 100 bps).

export const DEFAULT_VAT_BPS = (() => {
  const raw = Number(import.meta.env?.VITE_VAT_BPS);
  if (Number.isInteger(raw) && raw >= 0 && raw <= 10000) return raw;
  return 1000;
})();

export const COMMON_KARATS = [14, 18, 20, 21, 22, 24];

function toBigInt(value) {
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number') return BigInt(Math.trunc(value));
  const s = String(value ?? '0').trim();
  if (!s) return 0n;
  return BigInt(s);
}

/**
 * round-half-up(a * b / c) using BigInt so products never overflow.
 * Matches Go model.MulDiv for non-negative a, b and positive c.
 */
export function mulDiv(a, b, c) {
  const ba = toBigInt(a);
  const bb = toBigInt(b);
  const bc = toBigInt(c);
  if (bc <= 0n) throw new Error('divisor must be positive');
  const num = ba * bb * 2n + bc;
  return Number(num / (2n * bc));
}

/**
 * Converts 18-karat price per gram (rials) to another karat.
 */
export function karatPrice(price18, karat) {
  if (!price18 || price18 <= 0 || !karat || karat <= 0) return 0;
  return mulDiv(price18, karat, 18);
}

/**
 * Returns rial value of weightMg milligrams at pricePerGram rials/g.
 */
export function goldValue(weightMg, pricePerGram) {
  if (!weightMg || weightMg <= 0 || !pricePerGram || pricePerGram <= 0) return 0;
  return mulDiv(weightMg, pricePerGram, 1000);
}

/**
 * Mirrors backend model.CalcLine exactly for invoice line previews.
 * Wage, profit, and VAT apply to sales and sale returns only; purchases are gold value only.
 */
export function calcInvoiceLine(kind, item, weightMg, unitPrice, profitBps = 0, vatBps = DEFAULT_VAT_BPS) {
  const safeWeight = Math.max(0, Math.trunc(Number(weightMg) || 0));
  const safePrice = Math.max(0, Math.trunc(Number(unitPrice) || 0));
  const safeProfitBps = Math.max(0, Math.trunc(Number(profitBps) || 0));
  const safeVatBps = Math.max(0, Math.trunc(Number(vatBps) || 0));

  const goldAmount = goldValue(safeWeight, safePrice);
  let wageAmount = 0;
  let profitAmount = 0;
  let vatAmount = 0;

  if (kind !== 'purchase' && item) {
    if (item.wage_type === 'fixed_per_gram') {
      wageAmount = mulDiv(safeWeight, item.wage_value || 0, 1000);
    } else {
      wageAmount = mulDiv(goldAmount, item.wage_value || 0, 10000);
    }
    profitAmount = mulDiv(goldAmount, safeProfitBps, 10000);
    vatAmount = mulDiv(wageAmount + profitAmount, safeVatBps, 10000);
  }

  return {
    item_id: item?.id || 0,
    karat: item?.karat || 0,
    weight_mg: safeWeight,
    unit_price: safePrice,
    gold_amount: goldAmount,
    wage_amount: wageAmount,
    profit_amount: profitAmount,
    vat_amount: vatAmount,
    total: goldAmount + wageAmount + profitAmount + vatAmount,
  };
}

/**
 * +1 raises what the customer owes the shop; -1 lowers it.
 */
export function ledgerSign(kind) {
  return kind === 'sale' || kind === 'pay' ? 1 : -1;
}

/**
 * Persian/Arabic keyboard digits and separators -> ASCII.
 */
export function normalizeDigits(input) {
  return String(input ?? '')
    .replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 0xf))
    .replace(/٫/g, '.')
    .replace(/٬/g, ',');
}

// Commas are dropped only as thousands separators: "1,5" must fail, not become 15.
function cleanNumber(input) {
  const s = normalizeDigits(input).trim();
  return /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(s) ? s.replace(/,/g, '') : s;
}

/**
 * Parses a decimal gram string (up to 3 fractional digits) into integer milligrams without floats.
 * Returns null if invalid.
 */
export function parseGramsToMg(input) {
  const cleaned = cleanNumber(input);
  if (!cleaned) return 0;
  if (!/^\d+(\.\d{1,3})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const padded = frac.padEnd(3, '0');
  const mg = BigInt(whole) * 1000n + BigInt(padded);
  if (mg > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(mg);
}

/**
 * Formats integer milligrams into a decimal gram string (e.g. 2500 -> "2.5").
 */
export function formatMgToGrams(mg) {
  const num = Number(mg);
  if (!Number.isFinite(num)) return '0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(num));
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, '0').replace(/0+$/, '');
  return frac ? `${sign}${whole}.${frac}` : `${sign}${whole}`;
}

/**
 * Parses a percentage string (up to 2 fractional digits) into integer basis points (e.g. "7.5" -> 750).
 * Returns null if invalid.
 */
export function parsePercentToBps(input) {
  const cleaned = cleanNumber(input);
  if (!cleaned) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split('.');
  const padded = frac.padEnd(2, '0');
  const bps = BigInt(whole) * 100n + BigInt(padded);
  if (bps > 10000n) return null;
  return Number(bps);
}

/**
 * Formats integer basis points to a percentage string (e.g. 750 -> "7.5").
 */
export function formatBpsToPercent(bps) {
  const num = Number(bps);
  if (!Number.isFinite(num)) return '0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(num));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0').replace(/0+$/, '');
  return frac ? `${sign}${whole}.${frac}` : `${sign}${whole}`;
}

/**
 * Parses an integer string (ignoring commas/spaces). Returns null if invalid.
 */
export function parseIntegerInput(input) {
  const cleaned = cleanNumber(normalizeDigits(input).replace(/\s/g, ''));
  if (!cleaned) return 0;
  if (!/^\d+$/.test(cleaned)) return null;
  const val = Number(cleaned);
  if (!Number.isSafeInteger(val)) return null;
  return val;
}

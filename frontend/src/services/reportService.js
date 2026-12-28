import axiosInstance, { downloadCsv, saveBlob } from '../api/axiosInstance';
import { groupSalesByJalaliMonth } from './jalali';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function getSalesReport(params = {}) {
  if (params.group === 'month') {
    const daily = await getSalesReport({ ...params, group: 'day' });
    return { ...daily, data: groupSalesByJalaliMonth(daily.data) };
  }
  const { data } = await axiosInstance.get('/reports/sales', { params: cleanParams(params) });
  return data;
}

export async function downloadSalesCsv(params = {}) {
  if (params.group === 'month') {
    // Same columns and BOM as the API's CSV, but with Jalali months.
    const { data } = await getSalesReport(params);
    const cols = ['invoice_count', 'sales_total', 'returns_total', 'net_total'];
    const lines = data.map((r) => [r.period.slice(0, 10), ...cols.map((c) => r[c])].join(','));
    const csv = `\uFEFF${[['period', ...cols].join(','), ...lines].join('\n')}\n`;
    saveBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'sales.csv');
    return;
  }
  await downloadCsv('/reports/sales', cleanParams(params), 'sales.csv');
}

export async function getProfitLossReport(params = {}) {
  const { data } = await axiosInstance.get('/reports/profit-loss', { params: cleanParams(params) });
  return data;
}

export async function getInventoryReport() {
  const { data } = await axiosInstance.get('/reports/inventory');
  return data;
}

export async function getBalancesReport() {
  const { data } = await axiosInstance.get('/reports/balances');
  return data;
}

export async function downloadBalancesCsv() {
  await downloadCsv('/reports/balances', {}, 'balances.csv');
}

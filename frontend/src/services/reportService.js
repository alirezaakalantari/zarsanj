import axiosInstance, { downloadCsv } from '../api/axiosInstance';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function getSalesReport(params = {}) {
  const { data } = await axiosInstance.get('/reports/sales', { params: cleanParams(params) });
  return data;
}

export async function downloadSalesCsv(params = {}) {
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

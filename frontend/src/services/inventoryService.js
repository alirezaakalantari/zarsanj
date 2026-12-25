import axiosInstance from '../api/axiosInstance';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function listStock(params = {}) {
  const { data } = await axiosInstance.get('/inventory', { params: cleanParams(params) });
  return data;
}

export async function listMovements(params = {}) {
  const { data } = await axiosInstance.get('/inventory/movements', { params: cleanParams(params) });
  return data;
}

export async function recordOpeningStock(payload) {
  const { data } = await axiosInstance.post('/inventory/opening', payload);
  return data;
}

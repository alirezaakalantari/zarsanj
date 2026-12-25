import axiosInstance from '../api/axiosInstance';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function listInvoices(params = {}) {
  const { data } = await axiosInstance.get('/invoices', { params: cleanParams(params) });
  return data;
}

export async function getInvoice(id) {
  const { data } = await axiosInstance.get(`/invoices/${id}`);
  return data;
}

export async function createInvoice(payload) {
  const { data } = await axiosInstance.post('/invoices', payload);
  return data;
}

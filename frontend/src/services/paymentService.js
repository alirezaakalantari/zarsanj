import axiosInstance from '../api/axiosInstance';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function listPayments(params = {}) {
  const { data } = await axiosInstance.get('/payments', { params: cleanParams(params) });
  return data;
}

export async function getPayment(id) {
  const { data } = await axiosInstance.get(`/payments/${id}`);
  return data;
}

export async function settleCheque({ id, status }) {
  const { data } = await axiosInstance.post(`/payments/${id}/cheque`, { status });
  return data;
}

export async function createPayment(payload) {
  const { data } = await axiosInstance.post('/payments', payload);
  return data;
}

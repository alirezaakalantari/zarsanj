import axiosInstance from '../api/axiosInstance';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function listCustomers(params = {}) {
  const { data } = await axiosInstance.get('/customers', { params: cleanParams(params) });
  return data;
}

export async function getCustomer(id) {
  const { data } = await axiosInstance.get(`/customers/${id}`);
  return data;
}

export async function createCustomer(payload) {
  const { data } = await axiosInstance.post('/customers', payload);
  return data;
}

export async function updateCustomer({ id, payload }) {
  const { data } = await axiosInstance.put(`/customers/${id}`, payload);
  return data;
}

export async function deleteCustomer(id) {
  await axiosInstance.delete(`/customers/${id}`);
}

export async function getCustomerLedger(id) {
  const { data } = await axiosInstance.get(`/customers/${id}/ledger`);
  return data;
}

export async function getLedgerTotals() {
  const { data } = await axiosInstance.get('/ledger/totals');
  return data;
}

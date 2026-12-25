import axiosInstance from '../api/axiosInstance';

function cleanParams(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== '' && v !== null && v !== undefined) out[k] = v;
  }
  return out;
}

export async function listItems(params = {}) {
  const { data } = await axiosInstance.get('/items', { params: cleanParams(params) });
  return data;
}

export async function getItem(id) {
  const { data } = await axiosInstance.get(`/items/${id}`);
  return data;
}

export async function createItem(payload) {
  const { data } = await axiosInstance.post('/items', payload);
  return data;
}

export async function updateItem({ id, payload }) {
  const { data } = await axiosInstance.put(`/items/${id}`, payload);
  return data;
}

export async function deleteItem(id) {
  await axiosInstance.delete(`/items/${id}`);
}

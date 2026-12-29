import axiosInstance from '../api/axiosInstance';

export async function listExpenses(params = {}) {
  const { data } = await axiosInstance.get('/expenses', { params });
  return data;
}

export async function createExpense(payload) {
  const { data } = await axiosInstance.post('/expenses', payload);
  return data;
}

export async function deleteExpense(id) {
  await axiosInstance.delete(`/expenses/${id}`);
}

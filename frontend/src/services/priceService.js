import axiosInstance from '../api/axiosInstance';

export async function getLatestPrice() {
  const { data } = await axiosInstance.get('/prices/latest');
  return data;
}

export async function listPrices(params = {}) {
  const { data } = await axiosInstance.get('/prices', { params });
  return data;
}

export async function createPrice(price18_per_gram) {
  const { data } = await axiosInstance.post('/prices', { price18_per_gram });
  return data;
}

import axiosInstance from '../api/axiosInstance';

export async function getLatestPrice() {
  const { data } = await axiosInstance.get('/prices/latest');
  return data;
}

export async function listPrices(params = {}) {
  const { data } = await axiosInstance.get('/prices', { params });
  return data;
}

export async function getAutoPrice() {
  const { data } = await axiosInstance.get('/prices/auto');
  return data;
}

export async function setAutoPrice(enabled) {
  const { data } = await axiosInstance.put('/prices/auto', { enabled });
  return data;
}

export async function fetchMarketPrice() {
  const { data } = await axiosInstance.post('/prices/market');
  return data;
}

export async function createPrice(price18_per_gram) {
  const { data } = await axiosInstance.post('/prices', { price18_per_gram });
  return data;
}

import axiosInstance from '../api/axiosInstance';

export async function getHealth() {
  const { data } = await axiosInstance.get('/health');
  return data;
}

export async function login(credentials) {
  const { data } = await axiosInstance.post('/auth/login', credentials);
  return data;
}

export async function signup(payload) {
  const { data } = await axiosInstance.post('/auth/signup', payload);
  return data;
}

export async function getMe() {
  const { data } = await axiosInstance.get('/auth/me');
  return data;
}

export async function listUsers() {
  const { data } = await axiosInstance.get('/users');
  return data;
}

export async function createUser(payload) {
  const { data } = await axiosInstance.post('/users', payload);
  return data;
}

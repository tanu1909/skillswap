import API from './axios.js';
export const registerAPI = async (data) => (await API.post('/auth/register', data)).data;
export const loginAPI = async (data) => (await API.post('/auth/login', data)).data;

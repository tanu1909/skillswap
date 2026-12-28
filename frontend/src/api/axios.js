import axios from 'axios';

const hosted = import.meta.env.PROD && window.location.hostname.endsWith('.vercel.app');
const origin = hosted
  ? '/api'
  : (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000')).replace(
      /\/$/,
      '',
    );
const config = { baseURL: origin.replace(/\/api$/, '') + '/api', withCredentials: true, timeout: 30000 };
const API = axios.create(config);
export const storedUser = () => {
  try {
    return JSON.parse(localStorage.getItem('userInfo'));
  } catch {
    return null;
  }
};
export function setSession(user, expired = false) {
  if (user) localStorage.setItem('userInfo', JSON.stringify(user));
  else localStorage.removeItem('userInfo');
  window.dispatchEvent(new CustomEvent('skillswap-session', { detail: { user, expired } }));
}
let renewing;
export function renew(previous) {
  if (renewing) return renewing;
  async function rotate() {
    const current = storedUser();
    if (!current) return null;
    if (previous !== current.token) return current;
    try {
      const { data } = await axios.post(
        config.baseURL + '/auth/refresh',
        {},
        { withCredentials: true, timeout: 30000 },
      );
      if (storedUser()?.token !== previous) return storedUser();
      if (data._id !== current._id) {
        setSession(null, true);
        return null;
      }
      const updated = { ...current, ...data };
      setSession(updated);
      return updated;
    } catch (err) {
      if (err.response?.status === 401 && storedUser()?.token === previous) setSession(null, true);
      throw err;
    }
  }
  const task = navigator.locks ? navigator.locks.request('skillswap-refresh', rotate) : rotate();
  renewing = task.finally(() => {
    renewing = null;
  });
  return renewing;
}
API.interceptors.request.use((config) => {
  const user = storedUser();
  if (user?.token) {
    config.headers.Authorization = 'Bearer ' + user.token;
    config.sessionId = user._id;
  }
  return config;
});
API.interceptors.response.use(
  (response) => {
    if (response.config.url === '/users/me/change-password' && response.data.token)
      setSession({ ...storedUser(), ...response.data });
    return response;
  },
  async (error) => {
    const req = error.config;
    if (
      !req ||
      error.response?.status !== 401 ||
      req.retried ||
      !req.sessionId ||
      /^\/auth\/(login|logout|register|reset|verify|forgot)$/.test(req.url)
    )
      throw error;
    const user = await renew(req.headers.Authorization?.slice(7));
    if (!user || user._id !== req.sessionId) throw error;
    return API({ ...req, retried: true });
  },
);
export default API;

import API from './axios.js';

export const searchUsersBySkillAPI = async (params, signal) => {
  const response = await API.get('/users/search', { params, signal });
  return params.suggest ? response.data : { profiles: response.data, more: response.headers['x-has-more'] === 'true' };
};


export const updateMyProfileAPI = async (profileData) => {
  const response = await API.put('/users/me', profileData);
  return response.data;
};

export const getUserProfileAPI = async (id) => {
  const response = await API.get(`/users/${id}`);
  return response.data;
};

export const getMatchesAPI = async () => {
  const response = await API.get('/users/matches');
  return response.data;
};

export const changePasswordAPI = async (passwords) => {
  const response = await API.post('/users/me/change-password', passwords);
  return response.data;
};
export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

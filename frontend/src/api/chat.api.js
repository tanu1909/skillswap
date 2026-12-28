import API from './axios.js';

// retrieve chat conversation history with a specific peer
export const getChatHistoryAPI = async (counterpartId, before) => {
  const response = await API.get(`/chat/${counterpartId}`, { params: { before } });
  return response.data;
};
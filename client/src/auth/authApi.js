// The login addresses of the server (05_API_CONTRACT.md). Owner: M1.
import { api } from '../shared/api/apiClient.js';

export const getMe = () => api('GET', '/auth/me');
export const logIn = (input) => api('POST', '/auth/login', input);
export const logOut = () => api('POST', '/auth/logout');
export const changePassword = (input) => api('POST', '/auth/change-password', input);
export const listSessions = () => api('GET', '/auth/sessions');
export const endSession = (id) => api('DELETE', `/auth/sessions/${id}`);

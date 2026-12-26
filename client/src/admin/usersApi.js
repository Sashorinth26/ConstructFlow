// The user addresses (05_API_CONTRACT.md). Owner: M1.
import { api } from '../shared/api/apiClient.js';
import { recordApi } from '../shared/api/recordApi.js';

export const usersApi = recordApi('/users');
export const resetPassword = (id) => api('POST', `/users/${id}/reset-password`);

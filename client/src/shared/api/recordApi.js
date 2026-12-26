// The six calls of a simple record. Owner: M3.
import { api, apiList } from './apiClient.js';
import { query } from './query.js';

export const recordApi = (path) => ({
  list: (values) => apiList(`${path}${query(values)}`),
  get: (id) => api('GET', `${path}/${id}`),
  create: (input) => api('POST', path, input),
  update: (id, input) => api('PATCH', `${path}/${id}`, input),
  deactivate: (id, reason) => api('POST', `${path}/${id}/deactivate`, { reason }),
  activate: (id) => api('POST', `${path}/${id}/activate`),
});

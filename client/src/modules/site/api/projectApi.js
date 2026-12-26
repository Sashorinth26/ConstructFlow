// The project and site addresses (05_API_CONTRACT.md, M3.1). Owner: M3.
import { api } from '../../../shared/api/apiClient.js';
import { recordApi } from '../../../shared/api/recordApi.js';

export const projectApi = {
  ...recordApi('/projects'),
  changeStatus: (id, status, reason) => api('POST', `/projects/${id}/change-status`, { status, reason }),
  addSite: (id, input) => api('POST', `/projects/${id}/sites`, input),
  updateSite: (id, input) => api('PATCH', `/sites/${id}`, input),
  closeSite: (id, reason) => api('POST', `/sites/${id}/close`, { reason }),
  openSite: (id, reason) => api('POST', `/sites/${id}/open-for-correction`, { reason }),
};

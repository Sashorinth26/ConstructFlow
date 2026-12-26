// Who is logged in. Always asked from the server, never kept in the browser. Owner: M1.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { forgetCsrfToken } from '../shared/api/apiClient.js';
import { getMe, logOut } from './authApi.js';

export const ME = ['me'];

// data: the user, or null when nobody is logged in.
export function useCurrentUser() {
  return useQuery({
    queryKey: ME,
    queryFn: async () => {
      try {
        return (await getMe()).user;
      } catch (error) {
        if (error.code === 'NOT_LOGGED_IN') return null;
        throw error;
      }
    },
    staleTime: Infinity,
  });
}

// Why the login page is shown: 'sessionEnded', 'loggedOut' or null.
export const NOTICE = ['notice'];

export function useNotice() {
  return useQuery({ queryKey: NOTICE, queryFn: () => null, initialData: null, staleTime: Infinity }).data;
}

// Removes everything the browser remembers about the user who was logged in.
// RequireLogin then shows the login page, with the notice.
export function forgetUser(queryClient, notice) {
  forgetCsrfToken();
  queryClient.removeQueries({ predicate: (query) => ![ME[0], NOTICE[0]].includes(query.queryKey[0]) });
  queryClient.setQueryData(NOTICE, notice);
  queryClient.setQueryData(ME, null);
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await logOut();
      } catch (error) {
        // Already logged out is the wished result. Any other error means the session may
        // still be open, so the user must hear about it.
        if (error.code !== 'NOT_LOGGED_IN') throw error;
      }
    },
    onSuccess: () => forgetUser(queryClient, 'loggedOut'),
  });
}

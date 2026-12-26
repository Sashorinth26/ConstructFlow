// What every page needs: the server data cache, and what happens when a session ends. Owner: M3.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';

import { setSessionEndedHandler } from '../shared/api/apiClient.js';
import { ME, forgetUser } from '../auth/useCurrentUser.js';

export function createQueryClient() {
  const queryClient = new QueryClient({
    defaultOptions: {
      // No repeating by itself: a failed request is shown, with a button to try again.
      queries: { retry: false, refetchOnWindowFocus: false, networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  });
  setSessionEndedHandler(() => {
    // Only for somebody who was logged in. A first visit is not an ended session.
    if (!queryClient.getQueryData(ME)) return;
    forgetUser(queryClient, 'sessionEnded');
  });
  return queryClient;
}

export function Providers({ children }) {
  const [queryClient] = useState(createQueryClient);
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

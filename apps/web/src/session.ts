import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { api } from './api/client.js';

export const SESSION_KEY = ['session'] as const;

/** The session always comes from `GET /api/session`; nothing is inferred client-side. */
export function useSession() {
  return useQuery({ queryKey: SESSION_KEY, queryFn: () => api.getSession() });
}

export const SIGN_IN_PATH = '/signin';
export const HOME_PATH = '/';

/** Two routes only, so no router dependency: keep the URL in line with the session state. */
export function useReplacePath(path: string): void {
  useEffect(() => {
    if (window.location.pathname !== path) window.history.replaceState(null, '', path);
  }, [path]);
}

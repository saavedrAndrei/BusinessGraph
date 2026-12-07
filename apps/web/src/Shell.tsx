import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, NetworkError, type Actor } from './api/client.js';
import { SESSION_KEY } from './session.js';

export function Shell({ actor }: { actor: Actor }) {
  const queryClient = useQueryClient();
  const signOut = useMutation({
    mutationFn: () => api.signOut(),
    onSuccess: () => {
      // Drop every cached read from this session, then show sign-in.
      queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== SESSION_KEY[0] });
      queryClient.setQueryData(SESSION_KEY, null);
    },
  });

  return (
    <div className="shell">
      <header className="shell-header">
        <p className="brand">Company Graph</p>
        <p className="who">Signed in as {actor.displayName}</p>
        <button
          type="button"
          onClick={() => {
            signOut.mutate();
          }}
          disabled={signOut.isPending}
        >
          Sign out
        </button>
      </header>
      {signOut.isError && (
        <p role="alert" className="error">
          {signOut.error instanceof NetworkError
            ? "Can't reach the server, try again"
            : 'Sign-out failed, try again'}
        </p>
      )}
      <main className="page">
        <h1>Your projects</h1>
        <p>The lanes board arrives in a later ticket.</p>
      </main>
    </div>
  );
}

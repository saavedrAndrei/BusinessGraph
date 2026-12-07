import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { api, ApiError, NetworkError } from './api/client.js';
import { SESSION_KEY } from './session.js';

export const MESSAGES = {
  wrongPasscode: 'Wrong passcode',
  rateLimited: 'Too many sign-in attempts. Wait a few minutes, then try again.',
  unreachable: "Can't reach the server, try again",
  choosePerson: 'Choose a person to sign in as',
  failed: 'Sign-in failed, try again',
  demoOff: 'Demo sign-in is not available on this server.',
} as const;

function signInMessage(err: unknown): string {
  if (err instanceof NetworkError) return MESSAGES.unreachable;
  if (err instanceof ApiError) {
    if (err.status === 401) return MESSAGES.wrongPasscode;
    if (err.status === 429) return MESSAGES.rateLimited;
    if (err.status === 404) return MESSAGES.demoOff;
  }
  return MESSAGES.failed;
}

export function SignIn() {
  const queryClient = useQueryClient();
  const ids = { passcode: useId(), person: useId(), error: useId() };
  const actors = useQuery({ queryKey: ['demo-actors'], queryFn: () => api.listDemoActors() });

  // Lives only in this component's state; never persisted, logged or put in a URL.
  const [passcode, setPasscode] = useState('');
  const [actorId, setActorId] = useState('');
  const [error, setError] = useState<{ message: string; attempt: number } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);

  const signIn = useMutation({
    mutationFn: (input: { passcode: string; actorId: string }) => api.signIn(input),
    onSuccess: async () => {
      setPasscode('');
      await queryClient.invalidateQueries({ queryKey: SESSION_KEY });
    },
    onError: (err) => {
      setError((prev) => ({ message: signInMessage(err), attempt: (prev?.attempt ?? 0) + 1 }));
    },
  });

  // Move focus to the error on every failed attempt, so keyboard and screen-reader users hear it.
  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  function onSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (signIn.isPending) return;
    if (actorId === '') {
      setError((prev) => ({ message: MESSAGES.choosePerson, attempt: (prev?.attempt ?? 0) + 1 }));
      return;
    }
    setError(null);
    signIn.mutate({ passcode, actorId });
  }

  const actorsError = actors.isError ? signInMessage(actors.error) : null;

  return (
    <main className="page signin">
      <h1>Company Graph</h1>
      <h2>Sign in to the demo</h2>
      <p className="hint">Every person here is fictional.</p>

      {actorsError !== null ? (
        <div>
          <p role="alert" className="error">
            {actorsError}
          </p>
          <button type="button" onClick={() => void actors.refetch()}>
            Try again
          </button>
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate aria-describedby={error ? ids.error : undefined}>
          <div className="field">
            <label htmlFor={ids.passcode}>Passcode</label>
            <input
              id={ids.passcode}
              name="passcode"
              type="password"
              autoComplete="off"
              value={passcode}
              onChange={(e) => {
                setPasscode(e.target.value);
              }}
            />
          </div>
          <div className="field">
            <label htmlFor={ids.person}>Sign in as</label>
            <select
              id={ids.person}
              name="actorId"
              value={actorId}
              disabled={actors.isPending}
              onChange={(e) => {
                setActorId(e.target.value);
              }}
            >
              <option value="">{actors.isPending ? 'Loading people…' : 'Choose a person'}</option>
              {actors.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </select>
          </div>
          {error && (
            <p
              id={ids.error}
              key={error.attempt}
              ref={errorRef}
              role="alert"
              tabIndex={-1}
              className="error"
            >
              {error.message}
            </p>
          )}
          <button type="submit" disabled={signIn.isPending} aria-busy={signIn.isPending}>
            {signIn.isPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      )}
    </main>
  );
}

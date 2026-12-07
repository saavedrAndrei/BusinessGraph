import type { Actor } from './api/client.js';
import { Shell } from './Shell.js';
import { SignIn } from './SignIn.js';
import { HOME_PATH, SIGN_IN_PATH, useReplacePath, useSession } from './session.js';

export function App() {
  const session = useSession();

  if (session.isPending) {
    return (
      <main className="page">
        <p role="status">Checking your session…</p>
      </main>
    );
  }
  if (session.isError) {
    return (
      <main className="page">
        <h1>Company Graph</h1>
        <p role="alert">Can&apos;t reach the server, try again</p>
        <button type="button" onClick={() => void session.refetch()}>
          Try again
        </button>
      </main>
    );
  }
  return session.data === null ? <SignInRoute /> : <ShellRoute actor={session.data} />;
}

function SignInRoute() {
  useReplacePath(SIGN_IN_PATH);
  return <SignIn />;
}

function ShellRoute({ actor }: { actor: Actor }) {
  useReplacePath(HOME_PATH);
  return <Shell actor={actor} />;
}

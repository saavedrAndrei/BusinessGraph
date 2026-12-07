// T-011: project selection. One project → its board opens directly; otherwise a picker.
// `/projects/:id` deep links to a board (no router dependency: two kinds of path only).
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api, NetworkError } from './api/client.js';
import { BoardView } from './Board.js';

export const PROJECTS_KEY = ['projects'] as const;
const PROJECT_PATH = /^\/projects\/([^/]+)\/?$/;

export function projectIdFromPath(path: string): string | null {
  const m = PROJECT_PATH.exec(path);
  if (!m?.[1]) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    // Bad percent-encoding: keep the raw segment; BoardView shows "Project not found".
    return m[1];
  }
}

function usePath(): [string, (path: string) => void] {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const onPop = () => {
      setPath(window.location.pathname);
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
    };
  }, []);
  const go = (next: string) => {
    window.history.pushState(null, '', next);
    setPath(next);
  };
  return [path, go];
}

export function Projects() {
  const [path, go] = usePath();
  const projects = useQuery({ queryKey: PROJECTS_KEY, queryFn: () => api.listProjects() });
  const deepLinked = projectIdFromPath(path);
  const list = projects.data;
  const backToList =
    list && list.length > 1 ? (
      <button
        type="button"
        className="link-button"
        onClick={() => {
          go('/');
        }}
      >
        All projects
      </button>
    ) : null;

  if (deepLinked) {
    return (
      <>
        {backToList}
        <BoardView key={deepLinked} projectId={deepLinked} />
      </>
    );
  }
  if (projects.isError) {
    return (
      <div role="alert" className="banner">
        <p>
          {projects.error instanceof NetworkError
            ? "Can't reach the server."
            : "Couldn't load your projects."}
        </p>
        <button
          type="button"
          onClick={() => void projects.refetch()}
          disabled={projects.isFetching}
        >
          Retry
        </button>
      </div>
    );
  }
  if (!list) return <p role="status">Loading your projects…</p>;
  if (list.length === 0) {
    return (
      <>
        <h1>Your projects</h1>
        <p>You aren&apos;t a member of any project yet.</p>
      </>
    );
  }
  const [only] = list;
  if (list.length === 1 && only) return <BoardView projectId={only.id} />;
  return (
    <>
      <h1>Your projects</h1>
      <ul className="project-list">
        {list.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => {
                go(`/projects/${encodeURIComponent(p.id)}`);
              }}
            >
              {p.name}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

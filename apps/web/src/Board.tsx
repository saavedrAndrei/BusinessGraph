// T-011: read-only project board (C-03). User text is rendered as React text only:
// no dangerouslySetInnerHTML, no innerHTML, no markdown (GC-12, SPEC §5 security).
import { useQuery } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import {
  api,
  ApiError,
  NetworkError,
  type Board,
  type BoardLane,
  type Item,
  type Stage,
} from './api/client.js';
import { boardKey } from './boardKey.js';
import { AddItemForm, LaneAlert, OwnItem, useLaneEditor } from './LaneEditor.js';
import { useSession } from './session.js';
import { exactDate, relativeTime } from './time.js';

export { boardKey };

const STAGES: { stage: Stage; label: string }[] = [
  { stage: 'done', label: 'Done' },
  { stage: 'now', label: 'Now' },
  { stage: 'next', label: 'Next' },
];

const ALL = 'all';

const isNotFound = (err: unknown) => err instanceof ApiError && err.status === 404;
const loadErrorText = (err: unknown) =>
  err instanceof NetworkError ? "Can't reach the server." : "Couldn't load the board.";

// Project ids are UUIDs (C-03). Anything else is "not found" without an API call.
const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function BoardView({ projectId }: { projectId: string }) {
  const validId = PROJECT_ID.test(projectId);
  const query = useQuery({
    queryKey: boardKey(projectId),
    queryFn: () => api.getBoard(projectId),
    enabled: validId,
  });
  const [selectedPhase, setPhaseId] = useState(ALL);
  // Who may edit which row comes from the API session; the server enforces it (GC-05).
  const meId = useSession().data?.id;
  const board = query.data;

  // Unknown, malformed and non-member projects look identical (D-016).
  if (!validId || isNotFound(query.error)) {
    return (
      <>
        <h1>Project not found</h1>
        <p className="hint">It doesn&apos;t exist or you aren&apos;t a member.</p>
      </>
    );
  }
  if (!board) {
    if (query.isError) {
      return (
        <div role="alert" className="banner">
          <p>{loadErrorText(query.error)}</p>
          <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}>
            Retry
          </button>
        </div>
      );
    }
    return <p role="status">Loading the board…</p>;
  }

  const hasWork = board.lanes.some((l) => STAGES.some(({ stage }) => l.items[stage].length > 0));
  const filterName = `phase-${board.project.id}`;
  // A refetch can drop the selected phase; fall back to All instead of a stale filter.
  const phaseId = board.phases.some((p) => p.id === selectedPhase) ? selectedPhase : ALL;

  return (
    <>
      <div className="board-head">
        <h1>{board.project.name}</h1>
        <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}>
          {query.isFetching ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>
      <p className="hint">
        As of {exactDate(board.generatedAt)}. A lane is stale after {String(board.staleAfterDays)}{' '}
        days without an update.
      </p>
      {query.isError && (
        // A failed refresh keeps the last board on screen (TanStack keeps `data`).
        <div role="alert" className="banner">
          <p>{loadErrorText(query.error)} Showing the last board loaded.</p>
          <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}>
            Retry
          </button>
        </div>
      )}
      {!hasWork ? (
        // Members stay visible under the message, each with empty cells.
        <p className="empty-project">No work yet</p>
      ) : (
        <fieldset className="filter">
          <legend>Phase</legend>
          {[
            { id: ALL, label: 'All' },
            ...board.phases.map((p) => ({
              id: p.id,
              label: `Phase ${String(p.ordinal)}: ${p.name}`,
            })),
          ].map((opt) => (
            <label key={opt.id} className="filter-option">
              <input
                type="radio"
                name={filterName}
                value={opt.id}
                checked={phaseId === opt.id}
                onChange={() => {
                  setPhaseId(opt.id);
                }}
              />
              {opt.label}
            </label>
          ))}
        </fieldset>
      )}
      {board.lanes.map((l) => (
        <LaneRow
          key={l.lane.id}
          board={board}
          lane={l}
          phaseId={phaseId}
          own={meId !== undefined && l.lane.actorId === meId}
        />
      ))}
    </>
  );
}

function LaneRow({
  board,
  lane,
  phaseId,
  own,
}: {
  board: Board;
  lane: BoardLane;
  phaseId: string;
  own: boolean;
}) {
  const headingId = useId();
  const editor = useLaneEditor(board.project.id);
  const ordinal = new Map(board.phases.map((p) => [p.id, p.ordinal]));
  // Same semantics as `?phaseId=` (C-03): drop non-matching items, keep the lane.
  const visible = (items: Item[]) =>
    phaseId === ALL ? items : items.filter((i) => i.phaseId === phaseId);

  return (
    <section className="lane" aria-labelledby={headingId}>
      <div className="lane-head">
        <h2 id={headingId}>{lane.actor.displayName}</h2>
        <p className="updated">
          updated {relativeTime(lane.lane.lastUpdatedAt, board.generatedAt)}
        </p>
        {lane.freshness === 'stale' && <span className="stale">Stale</span>}
      </div>
      {own && <LaneAlert editor={editor} />}
      <div className="stages">
        {STAGES.map(({ stage, label }) => {
          const items = visible(lane.items[stage]);
          return (
            <StageCell key={stage} label={label}>
              {items.length === 0 ? (
                <p className="nothing">Nothing here</p>
              ) : (
                <ol className="items">
                  {items.map((item) => {
                    const meta = (
                      <>
                        <span className="chip">
                          Phase {String(ordinal.get(item.phaseId) ?? '?')}
                        </span>
                        {stage === 'done' && item.doneAt && (
                          <DoneWhen doneAt={item.doneAt} now={board.generatedAt} />
                        )}
                      </>
                    );
                    return own ? (
                      <OwnItem key={item.id} editor={editor} item={item} meta={meta} />
                    ) : (
                      <li key={item.id} className="item">
                        <span className="item-title">{item.title}</span>
                        <span className="item-meta">{meta}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </StageCell>
          );
        })}
      </div>
      {own && <AddItemForm editor={editor} laneId={lane.lane.id} phases={board.phases} />}
    </section>
  );
}

function StageCell({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className="stage" role="group" aria-labelledby={id}>
      <h3 id={id}>{label}</h3>
      {children}
    </div>
  );
}

/** "done N days ago" with the exact date in a tooltip on hover and on keyboard focus. */
function DoneWhen({ doneAt, now }: { doneAt: string; now: string }) {
  const tipId = useId();
  const [open, setOpen] = useState(false);
  return (
    <span
      className="when"
      onMouseEnter={() => {
        setOpen(true);
      }}
      onMouseLeave={() => {
        setOpen(false);
      }}
    >
      <span
        className="when-text"
        // Focusable so keyboard users can reveal the exact date.
        tabIndex={0}
        aria-describedby={tipId}
        onFocus={() => {
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        done {relativeTime(doneAt, now)}
      </span>
      <span role="tooltip" id={tipId} className="tip" hidden={!open}>
        Done on {exactDate(doneAt)}
      </span>
    </span>
  );
}

// T-012: the owner's editing controls, rendered only in the signed-in person's own row.
// The server enforces ownership (GC-05); hiding controls elsewhere is convenience only.
// No optimistic updates: every write is followed by an awaited board refetch.
// User text is rendered as React text only (GC-12).
import { useQueryClient } from '@tanstack/react-query';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type SyntheticEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { api, ApiError, type Item, type Phase, type Stage } from './api/client.js';
import { boardKey } from './boardKey.js';
import { SESSION_KEY } from './session.js';
import {
  isTitleError,
  needsRefresh,
  saveErrorText,
  TITLE_ERROR,
  validateTitle,
} from './editing.js';

type WriteResult = { status: 'ok' } | { status: 'failed'; error: unknown } | { status: 'busy' };

const MOVE_TARGETS: { stage: Stage; label: string }[] = [
  { stage: 'next', label: 'Move to Next' },
  { stage: 'now', label: 'Move to Now' },
  { stage: 'done', label: 'Move to Done' },
];

export interface LaneEditor {
  pending: boolean;
  run: (write: () => Promise<unknown>) => Promise<WriteResult>;
  error: string | null;
  setError: (msg: string | null) => void;
  /** Item to focus once it re-renders after a refetch (it may have moved column). */
  focusItem: RefObject<string | null>;
  addTitle: RefObject<HTMLInputElement | null>;
}

/** One write at a time per lane: a ref blocks re-entry before React re-renders. */
export function useLaneEditor(projectId: string): LaneEditor {
  const qc = useQueryClient();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const focusItem = useRef<string | null>(null);
  const addTitle = useRef<HTMLInputElement | null>(null);

  const run = useCallback(
    async (write: () => Promise<unknown>): Promise<WriteResult> => {
      if (busy.current) return { status: 'busy' };
      busy.current = true;
      setPending(true);
      setError(null);
      const refresh = () => qc.invalidateQueries({ queryKey: boardKey(projectId) });
      try {
        await write();
        await refresh();
        return { status: 'ok' };
      } catch (err) {
        // Session gone mid-action: drop to sign-in, like a protected read does (main.tsx).
        if (err instanceof ApiError && err.status === 401) qc.setQueryData(SESSION_KEY, null);
        // 409/422/403/404: the board is out of date. 5xx/network: keep it and the input.
        if (needsRefresh(err)) await refresh();
        return { status: 'failed', error: err };
      } finally {
        busy.current = false;
        setPending(false);
      }
    },
    [qc, projectId],
  );

  return { pending, run, error, setError, focusItem, addTitle };
}

export function LaneAlert({ editor }: { editor: LaneEditor }) {
  if (!editor.error) return null;
  return (
    <p role="alert" className="error lane-error">
      {editor.error}
    </p>
  );
}

export function AddItemForm({
  editor,
  laneId,
  phases,
}: {
  editor: LaneEditor;
  laneId: string;
  phases: Phase[];
}) {
  const ids = useId();
  const [title, setTitle] = useState('');
  const [chosenPhase, setPhase] = useState(phases[0]?.id ?? '');
  const [stage, setStage] = useState<Stage>('next');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const phaseId = phases.some((p) => p.id === chosenPhase) ? chosenPhase : (phases[0]?.id ?? '');

  async function submit(e: SyntheticEvent) {
    e.preventDefault();
    const invalid = validateTitle(title);
    setFieldError(invalid);
    setSaveError(null);
    if (invalid) {
      editor.addTitle.current?.focus();
      return;
    }
    const r = await editor.run(() =>
      api.createItem({ laneId, phaseId, title: title.trim(), stage }),
    );
    if (r.status === 'ok') {
      setTitle('');
      editor.addTitle.current?.focus();
    } else if (r.status === 'failed') {
      if (isTitleError(r.error)) setFieldError(TITLE_ERROR);
      else setSaveError(saveErrorText(r.error));
    }
  }

  if (phases.length === 0) return null;
  return (
    <form className="add-form" aria-label="Add an item" onSubmit={(e) => void submit(e)} noValidate>
      <div className="add-field add-title">
        <label htmlFor={`${ids}-title`}>New item title</label>
        <input
          id={`${ids}-title`}
          ref={editor.addTitle}
          value={title}
          autoComplete="off"
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={fieldError ? `${ids}-err` : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
          }}
        />
        {fieldError && (
          <p id={`${ids}-err`} className="error field-error">
            {fieldError}
          </p>
        )}
      </div>
      <div className="add-field">
        <label htmlFor={`${ids}-phase`}>Phase</label>
        <select
          id={`${ids}-phase`}
          value={phaseId}
          onChange={(e) => {
            setPhase(e.target.value);
          }}
        >
          {phases.map((p) => (
            <option key={p.id} value={p.id}>
              {`Phase ${String(p.ordinal)}: ${p.name}`}
            </option>
          ))}
        </select>
      </div>
      <div className="add-field">
        <label htmlFor={`${ids}-stage`}>Stage</label>
        <select
          id={`${ids}-stage`}
          value={stage}
          onChange={(e) => {
            setStage(e.target.value as Stage);
          }}
        >
          <option value="next">Next</option>
          <option value="now">Now</option>
          <option value="done">Done</option>
        </select>
      </div>
      <button type="submit" disabled={editor.pending}>
        {editor.pending ? 'Saving…' : 'Add'}
      </button>
      {saveError && (
        <p role="alert" className="error add-error">
          {saveError}
        </p>
      )}
    </form>
  );
}

/** An item in the owner's row: title, meta, and Rename / Move / Delete controls. */
export function OwnItem({
  editor,
  item,
  meta,
}: {
  editor: LaneEditor;
  item: Item;
  meta: ReactNode;
}) {
  const ids = useId();
  const li = useRef<HTMLLIElement>(null);
  const renameBtn = useRef<HTMLButtonElement>(null);
  const deleteBtn = useRef<HTMLButtonElement>(null);
  const moveBtn = useRef<HTMLButtonElement>(null);
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.title);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // After a move the item re-renders (often in another column) with a new version.
  useEffect(() => {
    if (editor.focusItem.current === item.id) {
      editor.focusItem.current = null;
      li.current?.focus();
    }
  }, [editor.focusItem, item.id, item.version, item.stage]);

  // Return focus to Rename / Delete once React has rendered them again (after an await too).
  // After a failure the item may be gone (404) or changed; fall back to the item, then Add.
  const refocus = useRef<'rename' | 'delete' | 'move' | null>(null);
  useEffect(() => {
    if (!refocus.current) return;
    const el =
      refocus.current === 'rename'
        ? renameBtn.current
        : refocus.current === 'move'
          ? moveBtn.current
          : deleteBtn.current;
    refocus.current = null;
    if (el && !el.disabled) el.focus();
    else if (li.current) li.current.focus();
    else editor.addTitle.current?.focus();
  });

  /** After a failed write: back to `target`, or to Add when the item is gone (404, refetched away). */
  function refocusAfterFailure(err: unknown, target: 'move' | 'delete') {
    if (err instanceof ApiError && err.status === 404) editor.addTitle.current?.focus();
    else refocus.current = target;
  }

  useEffect(() => {
    if (confirming) cancelDelete.current?.focus();
  }, [confirming]);

  function stopEditing() {
    setEditing(false);
    setRenameError(null);
    refocus.current = 'rename';
  }

  async function saveRename(e: SyntheticEvent) {
    e.preventDefault();
    const invalid = validateTitle(draft);
    setRenameError(invalid);
    if (invalid) return;
    if (draft.trim() === item.title) {
      stopEditing();
      return;
    }
    const r = await editor.run(() =>
      api.renameItem({ itemId: item.id, title: draft.trim(), version: item.version }),
    );
    if (r.status === 'ok') stopEditing();
    else if (r.status === 'failed') {
      if (isTitleError(r.error)) setRenameError(TITLE_ERROR);
      else editor.setError(saveErrorText(r.error));
    }
  }

  async function move(toStage: Stage) {
    editor.focusItem.current = item.id;
    const r = await editor.run(() =>
      api.moveItem({ itemId: item.id, toStage, version: item.version }),
    );
    if (r.status !== 'ok') editor.focusItem.current = null;
    if (r.status === 'failed') {
      refocusAfterFailure(r.error, 'move');
      editor.setError(saveErrorText(r.error));
    }
  }

  async function remove() {
    const r = await editor.run(() => api.deleteItem({ itemId: item.id, version: item.version }));
    if (r.status === 'ok') {
      editor.addTitle.current?.focus();
    } else if (r.status === 'failed') {
      setConfirming(false);
      refocusAfterFailure(r.error, 'delete');
      editor.setError(saveErrorText(r.error));
    }
  }

  return (
    <li className="item" ref={li} tabIndex={-1}>
      {editing ? (
        <form className="rename" onSubmit={(e) => void saveRename(e)} noValidate>
          <label htmlFor={`${ids}-rename`} className="sr-only">
            New title for {item.title}
          </label>
          <input
            id={`${ids}-rename`}
            value={draft}
            autoFocus
            autoComplete="off"
            aria-invalid={renameError ? true : undefined}
            aria-describedby={renameError ? `${ids}-rename-err` : undefined}
            onChange={(e) => {
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                stopEditing();
              }
            }}
          />
          {renameError && (
            <p id={`${ids}-rename-err`} className="error field-error">
              {renameError}
            </p>
          )}
          <div className="item-actions">
            <button type="submit" disabled={editor.pending}>
              Save
            </button>
            <button type="button" className="secondary" onClick={stopEditing}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <span className="item-title">{item.title}</span>
      )}
      <span className="item-meta">{meta}</span>
      {!editing && !confirming && (
        <div className="item-actions">
          <button
            type="button"
            ref={renameBtn}
            className="secondary"
            aria-label={`Rename ${item.title}`}
            disabled={editor.pending}
            onClick={() => {
              setDraft(item.title);
              setRenameError(null);
              setEditing(true);
            }}
          >
            Rename
          </button>
          <MoveMenu
            item={item}
            disabled={editor.pending}
            trigger={moveBtn}
            onMove={(s) => {
              void move(s);
            }}
          />
          {/* GC-06: done items cannot be deleted, so no control is offered. */}
          {item.stage !== 'done' && (
            <button
              type="button"
              ref={deleteBtn}
              className="secondary"
              aria-label={`Delete ${item.title}`}
              disabled={editor.pending}
              onClick={() => {
                setConfirming(true);
              }}
            >
              Delete
            </button>
          )}
        </div>
      )}
      {confirming && (
        <div
          className="confirm"
          role="group"
          aria-labelledby={`${ids}-confirm`}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setConfirming(false);
              refocus.current = 'delete';
            }
          }}
        >
          <p id={`${ids}-confirm`}>Delete &quot;{item.title}&quot;?</p>
          <div className="item-actions">
            <button
              type="button"
              className="danger"
              disabled={editor.pending}
              onClick={() => void remove()}
            >
              Confirm delete
            </button>
            <button
              type="button"
              ref={cancelDelete}
              className="secondary"
              onClick={() => {
                setConfirming(false);
                refocus.current = 'delete';
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Menu button (WAI-ARIA pattern): Enter/Space/ArrowDown opens, arrows move, Escape closes. */
function MoveMenu({
  item,
  disabled,
  onMove,
  trigger,
}: {
  item: Item;
  disabled: boolean;
  onMove: (stage: Stage) => void;
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const entries = useRef<(HTMLButtonElement | null)[]>([]);
  const targets = MOVE_TARGETS.filter((t) => t.stage !== item.stage);

  useEffect(() => {
    if (open) entries.current[0]?.focus();
  }, [open]);

  function close(refocus: boolean) {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }

  function onMenuKey(e: KeyboardEvent) {
    const list = entries.current.filter((b): b is HTMLButtonElement => b !== null);
    const at = list.findIndex((b) => b === document.activeElement);
    const go = (i: number) => list[(i + list.length) % list.length]?.focus();
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'Escape') close(true);
    else if (e.key === 'Tab') close(false);
    else return;
    if (e.key !== 'Tab') e.preventDefault();
  }

  return (
    <span
      className="move"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        ref={trigger}
        className="secondary"
        aria-label={`Move ${item.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={disabled}
        onClick={() => {
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        Move
      </button>
      {open && (
        <span
          role="menu"
          id={menuId}
          className="menu"
          aria-label={`Move ${item.title}`}
          onKeyDown={onMenuKey}
        >
          {targets.map((t, i) => (
            <button
              key={t.stage}
              type="button"
              role="menuitem"
              tabIndex={-1}
              ref={(el) => {
                entries.current[i] = el;
              }}
              onClick={() => {
                close(false);
                onMove(t.stage);
              }}
            >
              {t.label}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

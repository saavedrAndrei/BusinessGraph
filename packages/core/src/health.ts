export interface Health {
  ok: true;
}

/** Liveness payload shared by every app. */
export function health(): Health {
  return { ok: true };
}

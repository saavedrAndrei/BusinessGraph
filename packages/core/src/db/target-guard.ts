// Guard for destructive or DDL commands (`demo:reset`, `db:migrate`) against a remote database
// (SPEC §5, D-027). A stale DATABASE_URL in a shell must not be able to wipe the wrong database.
// - Local host (localhost, 127.0.0.1, ::1, or a socket): allowed.
// - Any `-pooler` host: refused, so DDL never goes through PgBouncer transaction mode.
// - Other hosts: allowed only when DEMO_RESET_CONFIRM_HOST equals the URL hostname exactly.
// Messages name the host (never the user or password).

export const CONFIRM_HOST_VAR = 'DEMO_RESET_CONFIRM_HOST';
const LOCAL_HOSTS = new Set(['', 'localhost', '127.0.0.1', '[::1]', '::1']);

/** Returns null when allowed, else a refusal message for stderr. */
export function checkTargetHost(
  command: string,
  url: string,
  env: Record<string, string | undefined>,
): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return `${command} refused: DATABASE_URL is not a valid URL.`;
  }
  if (host.split('.')[0]?.endsWith('-pooler')) {
    return (
      `${command} refused: host=${host} is a pooled (-pooler) host. ` +
      'Use the direct (non-pooled) connection URL.'
    );
  }
  if (LOCAL_HOSTS.has(host)) return null;
  if (env[CONFIRM_HOST_VAR] === host) return null;
  return (
    `${command} refused: host=${host} is not local. ` +
    `Set ${CONFIRM_HOST_VAR}=${host} on the same command line to confirm.`
  );
}

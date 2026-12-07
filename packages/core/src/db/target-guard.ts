// Guard for destructive or DDL commands (`demo:reset`, `db:migrate`) against a remote database
// (SPEC §5, D-027). A stale DATABASE_URL in a shell must not be able to wipe the wrong database.
// - Local host (localhost, 127.0.0.1, ::1): allowed. An empty host (socket or PGHOST) is refused,
//   as is any `host`/`hostaddr` query parameter, because the real target would differ from the URL host.
// - Any `-pooler` host: refused, so DDL never goes through PgBouncer transaction mode.
// - Other hosts: allowed only when DEMO_RESET_CONFIRM_HOST equals the URL hostname exactly.
// Messages name the host (never the user or password).

export const CONFIRM_HOST_VAR = 'DEMO_RESET_CONFIRM_HOST';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const HOST_OVERRIDE_PARAMS = ['host', 'hostaddr'];

/** Returns null when allowed, else a refusal message for stderr. */
export function checkTargetHost(
  command: string,
  url: string,
  env: Record<string, string | undefined>,
): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return `${command} refused: DATABASE_URL is not a valid URL.`;
  }
  const host = parsed.hostname.toLowerCase();
  const override = [...parsed.searchParams.keys()].some((k) =>
    HOST_OVERRIDE_PARAMS.includes(k.toLowerCase()),
  );
  if (host === '' || override) {
    return (
      `${command} refused: DATABASE_URL must name the host directly ` +
      '(no empty host, no host/hostaddr query parameter).'
    );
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

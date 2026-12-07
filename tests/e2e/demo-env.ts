// Fake values for the local e2e API (CG_LOCAL_DEV=1, in-memory PGlite seeded with C-07).
// Not secrets: they only ever unlock a throwaway in-memory demo on 127.0.0.1.
export const E2E_DEMO_PASSCODE = 'e2e-fake-passcode';
export const E2E_SESSION_SECRET = 'e2e-fake-session-secret-0123456789abcdef';
export const API_PORT = 8787;

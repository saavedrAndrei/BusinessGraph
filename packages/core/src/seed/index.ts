// `@cg/core/seed`: the C-07 demo world (T-006). Used by the API's local dev, demo:reset and
// the golden runner.
export {
  addInjectionProbe,
  assertResettable,
  DEMO_ORG_ID,
  DEMO_ORG_NAME,
  resetDemo,
  ResetRefusedError,
  seedDemo,
  type SeedResult,
} from './seed.js';
export {
  describeTarget,
  runDemoReset,
  REFUSE_DEMO_MODE,
  REFUSE_NO_DB,
  type ResetDeps,
} from './reset.js';
export { atOffset, INJECTION_PROBE_TITLE } from './fixture.js';

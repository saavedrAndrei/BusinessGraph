// C-04 `POST /api/session` body. Lives in core so the API validates with the same Zod as C-01.
import { z } from 'zod';

export const SessionRequest = z.strictObject({
  passcode: z.string().min(1).max(256),
  actorId: z.uuid(),
});
export type SessionRequest = z.infer<typeof SessionRequest>;

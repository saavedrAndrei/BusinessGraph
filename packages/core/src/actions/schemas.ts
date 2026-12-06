// C-02 action inputs, results and error codes. No DB imports: this module is re-exported from
// the package root so the web app can reuse the input schemas for inline validation (US-03).
import { z } from 'zod';
import { type ActionName, type Item, Stage } from '../ontology/types.js';

/**
 * Trimmed, 1–200 characters. Length counts UTF-16 code units (Zod / JS `.length`), the same
 * unit as the browser's `maxLength`, so client and server agree (plan review Q5).
 */
export const ItemTitle = z.string().trim().min(1).max(200);
const Version = z.int().min(1);

export const ItemCreateInput = z.strictObject({
  laneId: z.uuid(),
  phaseId: z.uuid(),
  title: ItemTitle,
  stage: Stage,
});
export type ItemCreateInput = z.input<typeof ItemCreateInput>;

export const ItemRenameInput = z.strictObject({
  itemId: z.uuid(),
  title: ItemTitle,
  version: Version,
});
export type ItemRenameInput = z.input<typeof ItemRenameInput>;

export const ItemMoveInput = z.strictObject({
  itemId: z.uuid(),
  toStage: Stage,
  version: Version,
});
export type ItemMoveInput = z.input<typeof ItemMoveInput>;

export const ItemDeleteInput = z.strictObject({
  itemId: z.uuid(),
  version: Version,
});
export type ItemDeleteInput = z.input<typeof ItemDeleteInput>;

export const ActionInputSchemas = {
  'item.create': ItemCreateInput,
  'item.rename': ItemRenameInput,
  'item.move': ItemMoveInput,
  'item.delete': ItemDeleteInput,
} as const satisfies Record<ActionName, z.ZodType>;

export type ActionInputMap = { [N in ActionName]: z.input<(typeof ActionInputSchemas)[N]> };

/** C-02 error codes. `UNAUTHENTICATED` is produced by the HTTP layer (T-005/T-008), not core. */
export const ActionErrorCode = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'RULE_VIOLATION',
  'INTERNAL',
]);
export type ActionErrorCode = z.infer<typeof ActionErrorCode>;

/** `details.rule` values for `RULE_VIOLATION`. */
export const ActionRule = z.enum(['phase_not_in_project', 'done_items_cannot_be_deleted']);
export type ActionRule = z.infer<typeof ActionRule>;

export interface ActionResultMap {
  'item.create': { item: Item };
  'item.rename': { item: Item };
  'item.move': { item: Item };
  'item.delete': { deletedItemId: string };
}

export interface ActionSuccess<N extends ActionName = ActionName> {
  ok: true;
  result: ActionResultMap[N];
  eventId: string;
}

export interface ActionFailure {
  ok: false;
  error: { code: ActionErrorCode; message: string; details?: unknown };
}

export type ActionResponse<N extends ActionName = ActionName> = ActionSuccess<N> | ActionFailure;

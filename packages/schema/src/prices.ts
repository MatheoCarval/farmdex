import { z } from 'zod';
import { ServerIdSchema } from './servers.ts';

/** HDV lot sizes. `null` when the source does not say which lot the price came from. */
export const LotSizeSchema = z.union([
  z.literal(1),
  z.literal(10),
  z.literal(100),
  z.literal(1000),
  z.null(),
]);
export type LotSize = z.infer<typeof LotSizeSchema>;

/** One raw price reading, normalised to a unit price. All sources map to this shape. */
export const PriceObservationSchema = z.object({
  source: z.string().min(1),
  server: ServerIdSchema,
  itemId: z.number().int().positive(),
  unitPrice: z.number().positive(),
  lotSize: LotSizeSchema,
  observedAt: z.iso.datetime({ offset: true }),
  raw: z.unknown().optional(),
});
export type PriceObservation = z.infer<typeof PriceObservationSchema>;

/** Price mode chosen by the user (SPEC 5.1 §6). */
export const PriceModeSchema = z.enum(['conservative', 'median', 'optimistic', 'latest']);
export type PriceMode = z.infer<typeof PriceModeSchema>;

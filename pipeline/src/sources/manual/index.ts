import { LotSizeSchema, ServerIdSchema, type PriceObservation } from '@farmdex/schema';
import { z } from 'zod';

/**
 * File exported by the website's "saisie de prix" feature, re-imported into the pipeline
 * so manual readings join the shared price history.
 */
export const ManualPricesFileSchema = z.object({
  format: z.literal('farmdex-manual-prices'),
  version: z.literal(1),
  observations: z.array(
    z.object({
      server: ServerIdSchema,
      itemId: z.number().int().positive(),
      unitPrice: z.number().positive(),
      lotSize: LotSizeSchema,
      observedAt: z.iso.datetime({ offset: true }),
    }),
  ),
});
export type ManualPricesFile = z.infer<typeof ManualPricesFileSchema>;

export function parseManualPrices(json: unknown): PriceObservation[] {
  return ManualPricesFileSchema.parse(json).observations.map((o) => ({
    source: 'manual',
    server: o.server,
    itemId: o.itemId,
    unitPrice: o.unitPrice,
    lotSize: o.lotSize,
    observedAt: new Date(o.observedAt).toISOString(),
  }));
}

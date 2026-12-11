import { z } from 'zod';

/**
 * One step of an engine computation, shown in the "Pourquoi ce chiffre ?" panel.
 * `hypotheses` lists the H-… ids (docs/hypotheses.md) the step relies on.
 */
export interface TraceStep {
  label: string;
  formula?: string | undefined;
  inputs: Record<string, number | string | boolean | null>;
  result: number | string | boolean | null;
  hypotheses?: string[] | undefined;
  sources?: string[] | undefined;
  children?: TraceStep[] | undefined;
}

export const TraceStepSchema: z.ZodType<TraceStep> = z.lazy(() =>
  z.object({
    label: z.string().min(1),
    formula: z.string().optional(),
    inputs: z.record(z.string(), z.union([z.number(), z.string(), z.boolean(), z.null()])),
    result: z.union([z.number(), z.string(), z.boolean(), z.null()]),
    hypotheses: z.array(z.string().regex(/^H-[A-Z]+-\d{2}$/)).optional(),
    sources: z.array(z.string()).optional(),
    children: z.array(TraceStepSchema).optional(),
  }),
);

/** Every engine result: a value plus the trace that explains it. */
export interface Explained<T> {
  value: T;
  trace: TraceStep[];
}

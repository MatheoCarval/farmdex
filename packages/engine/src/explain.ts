import type { Explained, TraceStep } from '@farmdex/schema';

/** Wrap a value with the steps that produced it. */
export function explained<T>(value: T, trace: TraceStep[]): Explained<T> {
  return { value, trace };
}

/** Build a trace step; `result` defaults to the numeric value being explained. */
export function step(
  label: string,
  inputs: TraceStep['inputs'],
  result: TraceStep['result'],
  extra: Pick<TraceStep, 'formula' | 'hypotheses' | 'sources' | 'children'> = {},
): TraceStep {
  return { label, inputs, result, ...extra };
}

/** Collect every hypothesis id a trace relies on (deduplicated, sorted). */
export function hypothesesOf(trace: TraceStep[]): string[] {
  const ids = new Set<string>();
  const visit = (steps: TraceStep[]) => {
    for (const s of steps) {
      s.hypotheses?.forEach((h) => ids.add(h));
      if (s.children) visit(s.children);
    }
  };
  visit(trace);
  return [...ids].sort();
}

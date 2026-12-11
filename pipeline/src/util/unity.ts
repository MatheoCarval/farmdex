/**
 * Helpers for the raw Unity exports published by dofusdude: each file is a serialized
 * ScriptableObject whose rows live in `references.RefIds[].data`, and whose arrays are
 * wrapped as `{ "Array": [...] }`.
 */

function isArrayWrapper(value: object): value is { Array: unknown[] } {
  const keys = Object.keys(value);
  return (
    keys.length === 1 && keys[0] === 'Array' && Array.isArray((value as { Array: unknown }).Array)
  );
}

/** Recursively replaces `{ "Array": [...] }` wrappers with plain arrays. */
export function unwrapArrays(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(unwrapArrays);
  if (value !== null && typeof value === 'object') {
    if (isArrayWrapper(value)) return value.Array.map(unwrapArrays);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = unwrapArrays(v);
    return out;
  }
  return value;
}

interface UnityRef {
  type?: { class?: string };
  data?: unknown;
}

/** Returns the unwrapped `data` of every reference whose class is in `classes`. */
export function readUnityObjects(doc: unknown, classes: readonly string[]): unknown[] {
  const refs = (doc as { references?: { RefIds?: UnityRef[] } } | null)?.references?.RefIds;
  if (!Array.isArray(refs)) {
    throw new Error('Unexpected Unity export: missing references.RefIds');
  }
  const wanted = new Set(classes);
  return refs
    .filter((r) => r.type?.class !== undefined && wanted.has(r.type.class))
    .map((r) => unwrapArrays(r.data));
}

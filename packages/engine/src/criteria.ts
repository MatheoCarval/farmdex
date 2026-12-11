/**
 * Evaluation of drop criteria strings such as `(SC!5|ST!5)&PL>0&PL<71`, in three-valued logic:
 * `true` / `false` when the profile is enough to decide, `null` when it is not.
 *
 * Known codes (H-DROP-10):
 * - `PL`: character level (inferred from the values: set items carry `PL<item level + 50`);
 * - `ST`: server game type (server_game_types.json; our servers are Classique, H-SRV-01).
 * Every other code (quests, jobs, owned items, events…) is unknown.
 */

export type Tristate = boolean | null;

export interface CriteriaContext {
  characterLevel: number;
  serverType: number;
}

type Node =
  | { kind: 'atom'; code: string; operator: string; value: string }
  | { kind: 'and' | 'or'; children: Node[] };

const cache = new Map<string, Node | null>();

/** Parses a criteria string; `null` if it does not follow the expected grammar. */
export function parseCriteriaExpression(text: string): Node | null {
  if (cache.has(text)) return cache.get(text)!;
  let pos = 0;
  const peek = () => text[pos];

  const parseOr = (): Node | null => {
    const children = [parseAnd()];
    while (peek() === '|') {
      pos++;
      children.push(parseAnd());
    }
    if (children.some((c) => c === null)) return null;
    return children.length === 1 ? children[0]! : { kind: 'or', children: children as Node[] };
  };
  const parseAnd = (): Node | null => {
    const children = [parseFactor()];
    while (peek() === '&') {
      pos++;
      children.push(parseFactor());
    }
    if (children.some((c) => c === null)) return null;
    return children.length === 1 ? children[0]! : { kind: 'and', children: children as Node[] };
  };
  const parseFactor = (): Node | null => {
    if (peek() === '(') {
      pos++;
      const inner = parseOr();
      if (peek() !== ')') return null;
      pos++;
      return inner;
    }
    const match = /^([A-Za-z]{2})(.)([^&|()]*)/.exec(text.slice(pos));
    if (!match) return null;
    pos += match[0].length;
    return { kind: 'atom', code: match[1]!, operator: match[2]!, value: match[3]! };
  };

  const tree = parseOr();
  const result = tree && pos === text.length ? tree : null;
  cache.set(text, result);
  return result;
}

function compare(actual: number, operator: string, raw: string): Tristate {
  const expected = Number(raw);
  if (!Number.isFinite(expected)) return null;
  switch (operator) {
    case '>':
      return actual > expected;
    case '<':
      return actual < expected;
    case '=':
      return actual === expected;
    case '!':
      return actual !== expected;
    default:
      return null;
  }
}

function evaluateNode(node: Node, ctx: CriteriaContext): Tristate {
  if (node.kind === 'atom') {
    if (node.code === 'PL') return compare(ctx.characterLevel, node.operator, node.value);
    if (node.code === 'ST') return compare(ctx.serverType, node.operator, node.value);
    return null;
  }
  const values = node.children.map((c) => evaluateNode(c, ctx));
  if (node.kind === 'and') {
    if (values.includes(false)) return false;
    return values.includes(null) ? null : true;
  }
  if (values.includes(true)) return true;
  return values.includes(null) ? null : false;
}

/** `true` when the drop is unconditional. Unparsable criteria are unknown. */
export function evaluateCriteria(criteria: string | null, ctx: CriteriaContext): Tristate {
  if (criteria === null) return true;
  const tree = parseCriteriaExpression(criteria);
  return tree ? evaluateNode(tree, ctx) : null;
}

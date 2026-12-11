import type { Explained, Monster, MonsterDrop, TraceStep } from '@farmdex/schema';
import { evaluateCriteria, type Tristate } from './criteria.ts';
import { dropChance, dropChanceValue, type DropInput } from './drop.ts';
import { explained, step } from './explain.ts';
import { allocateCopies, cappedCopies, isLimited } from './limited.ts';
import type { Character, DropBonuses, DropParams } from './params.ts';
import type { PriceBook } from './prices.ts';

export interface ValueContext {
  team: readonly Character[];
  bonuses: DropBonuses;
  drop: DropParams;
  prices: PriceBook;
  /** Server game type for `ST` criteria (H-SRV-01). */
  serverType: number;
  /** Grade probabilities by monster id; uniform when absent (H-ZONE-05). */
  gradeWeights?: Readonly<Record<number, readonly number[]>>;
  itemName?: (itemId: number) => string;
}

export type DropStatus = 'counted' | 'unpriced' | 'criteria-false' | 'criteria-unknown';

export interface DropContribution {
  itemId: number;
  status: DropStatus;
  criteria: string | null;
  fixedRate: boolean;
  count: number;
  /** Chance of each character, averaged over grades (0 to 1). */
  chances: number[];
  /** Copies the team gets per monster killed. */
  expectedCopies: number;
  /** Copies each character gets. */
  perCharacter: number[];
  unitPrice: number | null;
  priceConfidence: number | null;
  /** Kamas per monster killed. */
  value: number;
  /** Part of the monster's value. */
  share: number;
}

export interface MonsterValue {
  monsterId: number;
  /** Expected kamas per monster killed, for the whole team. */
  mean: number;
  /** Standard deviation of the kamas per monster killed (independent drops, H-DROP-11). */
  sd: number;
  perCharacter: number[];
  drops: DropContribution[];
  /** Price confidence weighted by each drop's value; null when the value is 0. */
  confidence: number | null;
  /** Herfindahl index of the drop shares: near 1 = one drop makes the value (jackpot). */
  concentration: number;
  /** Largest share of a single drop. */
  topShare: number;
  /** Drops that count but have no price. */
  unpriced: number;
}

/**
 * Grades of a normal spawn: the first five (H-ZONE-05). Extra grades either repeat grade 5's
 * level or break the pattern (Wabbits 44…52 then 75, 130, 200; level-200 monsters then 10).
 */
export const REGULAR_GRADES = 5;

/** Grade probabilities of a monster: the profile's, else uniform over the regular grades. */
export function gradeWeightsOf(
  monster: Monster,
  ctx: Pick<ValueContext, 'gradeWeights'>,
): number[] {
  const custom = ctx.gradeWeights?.[monster.id];
  if (custom && custom.length === monster.grades.length) {
    const total = custom.reduce((s, w) => s + w, 0);
    if (total > 0) return custom.map((w) => w / total);
  }
  const regular = Math.min(REGULAR_GRADES, monster.grades.length);
  return monster.grades.map((_, i) => (i < regular ? 1 / regular : 0));
}

const rateOf = (drop: MonsterDrop, gradeIndex: number) =>
  drop.ratesByGrade[Math.min(gradeIndex, drop.ratesByGrade.length - 1)]!;

function referenceLevels(ctx: ValueContext): number[] {
  if (ctx.drop.levelReference === 'team-max') {
    const max = Math.max(...ctx.team.map((c) => c.level));
    return ctx.team.map(() => max);
  }
  return ctx.team.map((c) => c.level);
}

interface DropEval {
  /** Per character: true = rolls, false = criteria not met, null = unknown and excluded. */
  eligibility: Tristate[];
  rolls: boolean[];
}

function eligibilityOf(drop: MonsterDrop, ctx: ValueContext): DropEval {
  const eligibility = ctx.team.map((c) =>
    evaluateCriteria(drop.criteria, { characterLevel: c.level, serverType: ctx.serverType }),
  );
  const rolls = eligibility.map(
    (e) => e === true || (e === null && ctx.drop.unknownCriteria === 'include'),
  );
  return { eligibility, rolls };
}

function dropInput(
  drop: MonsterDrop,
  gradeIndex: number,
  monster: Monster,
  character: Character,
  referenceLevel: number,
  ctx: ValueContext,
): DropInput {
  return {
    baseRatePercent: rateOf(drop, gradeIndex),
    fixedRate: drop.fixedRate,
    pp: character.pp,
    referenceLevel,
    monsterLevel: monster.grades[gradeIndex]!.level,
    bonuses: ctx.bonuses,
  };
}

/** Value of one monster killed, as numbers only: used for rankings. */
export function monsterValueNumbers(monster: Monster, ctx: ValueContext): MonsterValue {
  const weights = gradeWeightsOf(monster, ctx);
  const refs = referenceLevels(ctx);
  const n = ctx.team.length;
  const gradeMeans = weights.map(() => 0);
  const gradeVars = weights.map(() => 0);

  const drops: DropContribution[] = monster.drops.map((drop) => {
    const { eligibility, rolls } = eligibilityOf(drop, ctx);
    const quote = ctx.prices.quote(drop.itemId);
    const chances = new Array<number>(n).fill(0);
    const perCharacter = new Array<number>(n).fill(0);
    let expectedCopies = 0;
    const counted = rolls.some(Boolean);

    if (counted) {
      weights.forEach((w, g) => {
        const probs = ctx.team.map((c, i) =>
          rolls[i] ? dropChanceValue(dropInput(drop, g, monster, c, refs[i]!, ctx), ctx.drop) : 0,
        );
        const copies = cappedCopies(probs, drop.count);
        const split = allocateCopies(
          probs,
          drop.count,
          ctx.drop.limitedStrategy,
          ctx.team.map((c) => c.pp),
        );
        probs.forEach((p, i) => {
          chances[i]! += w * p;
          perCharacter[i]! += w * split[i]!;
        });
        expectedCopies += w * copies.mean;
        if (quote) {
          gradeMeans[g]! += quote.unitPrice * copies.mean;
          gradeVars[g]! += quote.unitPrice ** 2 * copies.variance;
        }
      });
    }

    const status: DropStatus = counted
      ? quote
        ? 'counted'
        : 'unpriced'
      : eligibility.includes(null)
        ? 'criteria-unknown'
        : 'criteria-false';
    return {
      itemId: drop.itemId,
      status,
      criteria: drop.criteria,
      fixedRate: drop.fixedRate,
      count: drop.count,
      chances,
      expectedCopies,
      perCharacter,
      unitPrice: quote?.unitPrice ?? null,
      priceConfidence: quote?.confidence ?? null,
      value: status === 'counted' ? quote!.unitPrice * expectedCopies : 0,
      share: 0,
    };
  });

  const mean = weights.reduce((s, w, g) => s + w * gradeMeans[g]!, 0);
  const second = weights.reduce((s, w, g) => s + w * (gradeVars[g]! + gradeMeans[g]! ** 2), 0);
  const sd = Math.sqrt(Math.max(0, second - mean * mean));

  let concentration = 0;
  let topShare = 0;
  let confidenceSum = 0;
  const perCharacter = new Array<number>(n).fill(0);
  for (const d of drops) {
    if (d.status !== 'counted') continue;
    d.share = mean > 0 ? d.value / mean : 0;
    concentration += d.share ** 2;
    topShare = Math.max(topShare, d.share);
    confidenceSum += d.value * (d.priceConfidence ?? 0);
    d.perCharacter.forEach((copies, i) => (perCharacter[i]! += copies * d.unitPrice!));
  }

  return {
    monsterId: monster.id,
    mean,
    sd,
    perCharacter,
    drops,
    confidence: mean > 0 ? confidenceSum / mean : null,
    concentration,
    topShare,
    unpriced: drops.filter((d) => d.status === 'unpriced').length,
  };
}

const STATUS_LABEL: Record<DropStatus, string> = {
  counted: 'compté',
  unpriced: 'sans prix (compté 0)',
  'criteria-false': 'exclu : condition non remplie',
  'criteria-unknown': 'exclu : condition inconnue',
};

const pct = (p: number) => Math.round(p * 1e4) / 100;

/** Value of one monster killed, with the full explanation (SPEC 5.3). */
export function monsterValue(monster: Monster, ctx: ValueContext): Explained<MonsterValue> {
  const value = monsterValueNumbers(monster, ctx);
  const weights = gradeWeightsOf(monster, ctx);
  const refs = referenceLevels(ctx);
  const name = ctx.itemName ?? ((id: number) => `Objet ${id}`);
  const custom = ctx.gradeWeights?.[monster.id] !== undefined;

  const trace: TraceStep[] = [
    step(
      'Grades',
      {
        grades: monster.grades.length,
        niveaux: monster.grades.map((g) => g.level).join(', '),
        probabilités: weights.map((w) => pct(w)).join(' %, ') + ' %',
      },
      weights.filter((w) => w > 0).length,
      custom
        ? { formula: 'probabilités du profil' }
        : {
            formula: `grades 1 à ${REGULAR_GRADES} équiprobables, grades suivants exclus`,
            hypotheses: ['H-ZONE-05'],
          },
    ),
    step(
      'Équipe',
      {
        personnages: ctx.team.length,
        niveaux: ctx.team.map((c) => c.level).join(', '),
        pp: ctx.team.map((c) => c.pp).join(', '),
        modèle: ctx.drop.model,
      },
      ctx.team.length,
      { formula: 'un tirage par personnage et par objet' },
    ),
  ];

  value.drops.forEach((d, di) => {
    const drop = monster.drops[di]!;
    const { rolls } = eligibilityOf(drop, ctx);
    const hypotheses = [
      ...(drop.criteria ? ['H-DROP-10'] : []),
      ...(isLimited(drop.count) ? ['H-DROP-03', 'H-DROP-07'] : []),
    ];
    const children: TraceStep[] =
      d.status === 'counted' || d.status === 'unpriced'
        ? weights.flatMap((w, g) => {
            if (w === 0) return [];
            const perChar = ctx.team.map((c, i) =>
              rolls[i]
                ? dropChance(dropInput(drop, g, monster, c, refs[i]!, ctx), ctx.drop)
                : explained(0, [step('Condition non remplie', { critères: drop.criteria }, 0)]),
            );
            const copies = cappedCopies(
              perChar.map((p) => p.value),
              drop.count,
            );
            return step(
              `Grade ${monster.grades[g]!.grade} (niveau ${monster.grades[g]!.level})`,
              {
                probabilitéDuGrade: w,
                tauxDeBase: rateOf(drop, g),
                chances: perChar.map((p) => `${pct(p.value)} %`).join(', '),
                limite: isLimited(drop.count) ? drop.count : 'aucune',
              },
              copies.mean,
              {
                formula: isLimited(drop.count)
                  ? 'E[min(limite, nombre de succès)]'
                  : 'somme des chances des personnages',
                children: perChar.map((p, i) =>
                  step(`Personnage ${i + 1}`, {}, p.value, { children: p.trace }),
                ),
              },
            );
          })
        : [];
    trace.push(
      step(
        name(d.itemId),
        {
          statut: STATUS_LABEL[d.status],
          critères: d.criteria,
          exemplairesAttendus: d.expectedCopies,
          prixUnitaire: d.unitPrice,
          confianceDuPrix: d.priceConfidence,
          part: d.share,
        },
        d.value,
        {
          formula: 'exemplaires attendus × prix unitaire',
          ...(hypotheses.length > 0 ? { hypotheses } : {}),
          children,
        },
      ),
    );
  });

  trace.push(
    step(
      'Valeur par monstre tué',
      {
        objetsComptés: value.drops.filter((d) => d.status === 'counted').length,
        objetsSansPrix: value.unpriced,
        écartType: value.sd,
        concentration: value.concentration,
        confiance: value.confidence,
      },
      value.mean,
      {
        formula: 'Σ (exemplaires attendus × prix), écart-type avec drops indépendants',
        hypotheses: ['H-DROP-11'],
      },
    ),
  );
  return explained(value, trace);
}

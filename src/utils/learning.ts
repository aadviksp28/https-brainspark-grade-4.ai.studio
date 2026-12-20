import type {
  CoreSubjectId,
  DailyPlanItem,
  DailyPlanState,
  DiagnosticAnswerRecord,
  DifficultyLevel,
  PathwayNode,
  PlantCondition,
  RubricCheckResult,
  RubricRule,
  SkillMastery,
} from '../types';

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export interface ParsedFraction {
  num: number;
  den: number;
}

export function parseFractionString(raw: string): ParsedFraction | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return null;
  if (/^-?\d+$/.test(cleaned)) {
    return { num: Number(cleaned), den: 1 };
  }
  const match = cleaned.match(/^(-?\d+)\/(-?\d+)$/);
  if (!match) return null;
  const num = Number(match[1]);
  const den = Number(match[2]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return null;
  if (den < 0) return { num: -num, den: -den };
  return { num, den };
}

export function isFractionSimplified(frac: ParsedFraction): boolean {
  if (frac.den <= 0) return false;
  return gcd(frac.num, frac.den) === 1;
}

export function fractionsEqual(a: ParsedFraction, b: ParsedFraction): boolean {
  return a.num * b.den === b.num * a.den;
}

export function checkFractionEntry(
  rawInput: string,
  acceptedAnswers: string[],
  requireSimplified = false
): { valid: boolean; correct: boolean; feedback?: string } {
  const parsed = parseFractionString(rawInput);
  if (!parsed) {
    return {
      valid: false,
      correct: false,
      feedback: 'Enter a whole number or a fraction like 3/8.',
    };
  }

  const targets = acceptedAnswers
    .map(parseFractionString)
    .filter((f): f is ParsedFraction => f !== null);

  if (targets.length === 0) {
    return { valid: true, correct: false };
  }

  const matchesValue = targets.some((t) => fractionsEqual(parsed, t));
  if (!matchesValue) {
    return { valid: true, correct: false };
  }

  if (requireSimplified && !isFractionSimplified(parsed)) {
    return {
      valid: true,
      correct: false,
      feedback: 'Right value! Can you simplify it to lowest terms?',
    };
  }

  return { valid: true, correct: true };
}

export function checkNumericEntry(
  rawInput: string,
  acceptedAnswers: string[]
): { valid: boolean; correct: boolean; feedback?: string } {
  const cleaned = rawInput.trim().replace(/[₹,\s]/g, '');
  if (!cleaned || Number.isNaN(Number(cleaned))) {
    return {
      valid: false,
      correct: false,
      feedback: 'Please enter a valid number before checking.',
    };
  }
  const value = Number(cleaned);
  const correct = acceptedAnswers.some((ans) => {
    const normalized = ans.trim().replace(/[₹,\s]/g, '');
    return Number(normalized) === value;
  });
  return { valid: true, correct };
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function daysBetweenIso(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = new Date(fy, (fm || 1) - 1, fd || 1).getTime();
  const b = new Date(ty, (tm || 1) - 1, td || 1).getTime();
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function isReviewDue(nextReviewAt: string | undefined, todayIso: string): boolean {
  if (!nextReviewAt || !/^\d{4}-\d{2}-\d{2}$/.test(nextReviewAt)) return false;
  return nextReviewAt <= todayIso;
}

// Leitner-style spaced retention intervals:
// stage 0 -> stage 1 (+2d) -> stage 2 (+4d) -> stage 3 (+7d retained)
export function computeNextRetentionState(
  prevStage: 0 | 1 | 2 | 3 | undefined,
  passedIndependently: boolean,
  todayIso: string
): { retentionStage: 0 | 1 | 2 | 3; nextReviewAt: string } {
  const stage = prevStage ?? 0;
  if (passedIndependently) {
    if (stage === 0) return { retentionStage: 1, nextReviewAt: addDaysIso(todayIso, 2) };
    if (stage === 1) return { retentionStage: 2, nextReviewAt: addDaysIso(todayIso, 4) };
    return { retentionStage: 3, nextReviewAt: addDaysIso(todayIso, 7) };
  }
  const lowered = Math.max(0, stage - 1) as 0 | 1 | 2 | 3;
  return { retentionStage: lowered, nextReviewAt: addDaysIso(todayIso, 1) };
}

export function isPathwayNodeMastered(
  node: PathwayNode,
  mastery: SkillMastery | undefined
): boolean {
  if (!mastery) return false;
  const indCorrect = mastery.independentCorrect ?? 0;
  return indCorrect >= node.masteryIndependentTarget;
}

export function isPathwayNodeUnlocked(
  node: PathwayNode,
  allNodes: PathwayNode[],
  skillMastery: Record<string, SkillMastery>,
  parentOverrides: string[] = []
): boolean {
  if (node.prerequisites.length === 0) return true;
  if (parentOverrides.includes(node.id)) return true;
  return node.prerequisites.every((preId) => {
    const preNode = allNodes.find((n) => n.id === preId);
    if (!preNode) return true;
    return isPathwayNodeMastered(preNode, skillMastery[preId]);
  });
}

export function getRetentionLabel(
  mastery: SkillMastery | undefined,
  todayIso: string
): { label: string; tone: 'neutral' | 'due' | 'scheduled' | 'retained' | 'reteach' } {
  if (!mastery || (mastery.attempts ?? 0) === 0) {
    return { label: 'Not started', tone: 'neutral' };
  }
  const indAttempts = mastery.independentAttempts ?? 0;
  const indCorrect = mastery.independentCorrect ?? 0;
  if (indAttempts >= 2 && indCorrect / indAttempts < 0.5) {
    return { label: 'Needs re-teach', tone: 'reteach' };
  }
  if (isReviewDue(mastery.nextReviewAt, todayIso)) {
    return { label: 'Due today', tone: 'due' };
  }
  const stage = mastery.retentionStage ?? 0;
  if (stage >= 3) {
    return { label: 'Retained (7d+)', tone: 'retained' };
  }
  if (mastery.nextReviewAt) {
    const diff = daysBetweenIso(todayIso, mastery.nextReviewAt);
    return { label: `Review in ${Math.max(1, diff)}d`, tone: 'scheduled' };
  }
  return { label: 'Practising', tone: 'neutral' };
}

export function computeDiagnosticPlacement(
  answers: DiagnosticAnswerRecord[]
): {
  recommendedLevels: Record<CoreSubjectId, DifficultyLevel>;
  summary: string;
} {
  const bySubj: Record<CoreSubjectId, { correct: number; total: number }> = {
    math: { correct: 0, total: 0 },
    english: { correct: 0, total: 0 },
    evs: { correct: 0, total: 0 },
  };
  for (const a of answers) {
    bySubj[a.subject].total += 1;
    if (a.correct) bySubj[a.subject].correct += 1;
  }

  const pickLevel = (stats: { correct: number; total: number }): DifficultyLevel => {
    if (stats.total === 0) return 1;
    const ratio = stats.correct / stats.total;
    if (ratio >= 0.9) return 3;
    if (ratio >= 0.5) return 2;
    return 1;
  };

  const recommendedLevels: Record<CoreSubjectId, DifficultyLevel> = {
    math: pickLevel(bySubj.math),
    english: pickLevel(bySubj.english),
    evs: pickLevel(bySubj.evs),
  };

  const levelWord = (d: DifficultyLevel) =>
    d === 3 ? 'Champion' : d === 2 ? 'Explorer' : 'Warm-Up';

  const summary = `Starting spot set: Math (${levelWord(recommendedLevels.math)}), English (${levelWord(recommendedLevels.english)}), Science (${levelWord(recommendedLevels.evs)}).`;
  return { recommendedLevels, summary };
}

export function checkOrderSteps(userOrder: string[], correctOrder: string[]): boolean {
  if (userOrder.length !== correctOrder.length || correctOrder.length === 0) return false;
  return userOrder.every((id, idx) => id === correctOrder[idx]);
}

export function evaluateRubricWrite(rawText: string, rule: RubricRule): RubricCheckResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);

  const hasIdea = rule.ideaKeywords.some((kw) => lower.includes(kw.toLowerCase()));
  const hasClue = rule.clueKeywords.some((kw) => lower.includes(kw.toLowerCase()));

  const startsCapital = /^[A-Z"']/.test(text);
  const endsPunct = /[.!?]["']?$/.test(text);
  const longEnough = words.length >= rule.minWords;
  const sentenceOk = rule.requireCapAndPunctuation
    ? startsCapital && endsPunct && longEnough
    : longEnough;

  const items: RubricCheckResult['items'] = [
    {
      id: 'idea',
      label: rule.ideaLabel,
      met: hasIdea,
      note: hasIdea ? 'Clear idea! You answered the question.' : rule.ideaHint,
    },
    {
      id: 'clue',
      label: rule.clueLabel,
      met: hasClue,
      note: hasClue ? 'Nice clue from the reading or lab!' : rule.clueHint,
    },
    {
      id: 'sentence',
      label: rule.sentenceLabel,
      met: sentenceOk,
      note: sentenceOk
        ? 'Neat sentence with strong start and ending!'
        : !longEnough
          ? `Try adding a few more words (at least ${rule.minWords} words).`
          : !startsCapital
            ? 'Start your sentence with a capital letter.'
            : 'Finish your sentence with a full stop (.), !, or ?.',
    },
  ];

  const score = items.filter((i) => i.met).length as 0 | 1 | 2 | 3;
  const passed = score >= 2;
  const headline =
    score === 3
      ? 'Super writing! 3/3 stars!'
      : score === 2
        ? 'Great start! 2/3 stars!'
        : 'Keep going! Good first try!';

  const firstMissing = items.find((i) => !i.met);
  const nextStep = firstMissing
    ? `Tiny next step: ${firstMissing.note}`
    : 'You included an idea, a clue, and a neat sentence!';

  return { score, passed, headline, nextStep, items };
}

export interface PlantSimOutcome {
  health: 'healthy' | 'struggling' | 'wilting';
  statusTag: string;
  leafColor: string;
  stemDroop: boolean;
  oxygenLevel: 'high' | 'low' | 'none';
  sugarLevel: 'full' | 'low' | 'none';
  waterFlow: boolean;
  summary: string;
}

export function simulatePlantLab(cond: PlantCondition): PlantSimOutcome {
  if (cond.water === 'dry') {
    return {
      health: 'wilting',
      statusTag: 'NEEDS WATER',
      leafColor: '#B59E5F',
      stemDroop: true,
      oxygenLevel: 'none',
      sugarLevel: 'none',
      waterFlow: false,
      summary: 'Soil is dry. Without water travelling up the stem, the leaves droop and stop making food.',
    };
  }
  if (cond.water === 'waterlogged') {
    return {
      health: 'struggling',
      statusTag: 'TOO MUCH WATER',
      leafColor: '#98A869',
      stemDroop: true,
      oxygenLevel: 'low',
      sugarLevel: 'low',
      waterFlow: true,
      summary: 'Too much water blocks air around the roots, so leaves turn yellowish and slow down.',
    };
  }
  if (cond.sunlight === 'dark') {
    return {
      health: 'wilting',
      statusTag: 'LOW FOOD (NO SUNLIGHT)',
      leafColor: '#C8B96A',
      stemDroop: false,
      oxygenLevel: 'none',
      sugarLevel: 'none',
      waterFlow: true,
      summary: 'In the dark, leaves get water but no light energy. They turn pale yellow and make no food.',
    };
  }
  if (cond.air === 'sealed') {
    return {
      health: 'struggling',
      statusTag: 'LOW AIR (CO₂)',
      leafColor: '#9CB47A',
      stemDroop: false,
      oxygenLevel: 'low',
      sugarLevel: 'low',
      waterFlow: true,
      summary: 'The sealed box traps air away from the leaves, so very little carbon dioxide enters to make food.',
    };
  }
  if (cond.sunlight === 'shaded') {
    return {
      health: 'struggling',
      statusTag: 'SLOW GROWTH (SHADE)',
      leafColor: '#76A865',
      stemDroop: false,
      oxygenLevel: 'low',
      sugarLevel: 'low',
      waterFlow: true,
      summary: 'Partial shade gives only a little light energy, so the plant grows slowly with fewer bubbles.',
    };
  }
  return {
    health: 'healthy',
    statusTag: 'HEALTHY',
    leafColor: '#16A34A',
    stemDroop: false,
    oxygenLevel: 'high',
    sugarLevel: 'full',
    waterFlow: true,
    summary: 'Bright sunlight, right water, and fresh air let leaves make food (sugar) and release oxygen bubbles!',
  };
}

export function buildDailyBalancedPlan(
  todayIso: string,
  mathNodes: PathwayNode[],
  skillMastery: Record<string, SkillMastery>,
  parentOverrides: string[] = [],
  englishNodes: PathwayNode[] = [],
  scienceNodes: PathwayNode[] = [],
  multDivNodes: PathwayNode[] = []
): DailyPlanState {
  const items: DailyPlanItem[] = [];
  const allNodes = [...mathNodes, ...multDivNodes, ...englishNodes, ...scienceNodes];

  // 1. Due spaced review across ANY pathway first!
  const dueNode = allNodes.find((n) => isReviewDue(skillMastery[n.id]?.nextReviewAt, todayIso));
  if (dueNode) {
    items.push({
      id: `review-${dueNode.id}`,
      type: 'review',
      subject: dueNode.subject,
      targetId: dueNode.id,
      label: `Review: ${dueNode.code} ${dueNode.title}`,
      subtitle: 'Quick 2-min memory check',
      completed: false,
    });
  } else {
    // Alternate nicely between Fractions and Multiply/Divide based on what still needs mastery
    const nextFrac = mathNodes.find(
      (n) =>
        isPathwayNodeUnlocked(n, mathNodes, skillMastery, parentOverrides) &&
        !isPathwayNodeMastered(n, skillMastery[n.id])
    );
    const nextMd = multDivNodes.find(
      (n) =>
        isPathwayNodeUnlocked(n, multDivNodes, skillMastery, parentOverrides) &&
        !isPathwayNodeMastered(n, skillMastery[n.id])
    );
    const fracMastered = mathNodes.filter((n) => isPathwayNodeMastered(n, skillMastery[n.id])).length;
    const mdMastered = multDivNodes.filter((n) => isPathwayNodeMastered(n, skillMastery[n.id])).length;

    const chosenMath =
      nextMd && (!nextFrac || mdMastered < fracMastered)
        ? nextMd
        : nextFrac ?? nextMd ?? mathNodes[0] ?? multDivNodes[0];

    if (chosenMath) {
      const doneLesson = Boolean(skillMastery[chosenMath.id]?.lessonCompleted);
      items.push({
        id: `pathway-${chosenMath.id}`,
        type: 'pathway',
        subject: 'math',
        targetId: chosenMath.id,
        label: `${chosenMath.code}: ${chosenMath.title}`,
        subtitle: doneLesson ? 'Visual practice & mastery' : 'Concept lesson + practice',
        completed: false,
      });
    }
  }

  // 2. Balanced English quest (pathway node when provided, else Smart Mix)
  const nextEnglish =
    englishNodes.length > 0
      ? englishNodes.find(
          (n) =>
            isPathwayNodeUnlocked(n, englishNodes, skillMastery, parentOverrides) &&
            !isPathwayNodeMastered(n, skillMastery[n.id])
        ) ?? englishNodes[0]
      : null;

  if (nextEnglish && dueNode?.id !== nextEnglish.id) {
    const doneLesson = Boolean(skillMastery[nextEnglish.id]?.lessonCompleted);
    items.push({
      id: `pathway-${nextEnglish.id}`,
      type: 'english',
      subject: 'english',
      targetId: nextEnglish.id,
      label: `${nextEnglish.code}: ${nextEnglish.title}`,
      subtitle: doneLesson ? 'Illustrated story practice' : 'Reading lesson + activity',
      completed: false,
    });
  } else {
    items.push({
      id: 'daily-english',
      type: 'english',
      subject: 'english',
      targetId: null,
      label: 'English Skill Boost',
      subtitle: '2–3 quick grammar or reading questions',
      completed: false,
    });
  }

  // 3. Balanced Science quest (Plants Lab pathway when provided, else Smart Mix)
  const nextScience =
    scienceNodes.length > 0
      ? scienceNodes.find(
          (n) =>
            isPathwayNodeUnlocked(n, scienceNodes, skillMastery, parentOverrides) &&
            !isPathwayNodeMastered(n, skillMastery[n.id])
        ) ?? scienceNodes[0]
      : null;

  if (nextScience && dueNode?.id !== nextScience.id) {
    const doneLesson = Boolean(skillMastery[nextScience.id]?.lessonCompleted);
    items.push({
      id: `pathway-${nextScience.id}`,
      type: 'science',
      subject: 'evs',
      targetId: nextScience.id,
      label: `${nextScience.code}: ${nextScience.title}`,
      subtitle: doneLesson ? 'Plant Lab investigation' : 'Science lesson + safe lab',
      completed: false,
    });
  } else {
    items.push({
      id: 'daily-science',
      type: 'science',
      subject: 'evs',
      targetId: null,
      label: 'Science / EVS Explorer',
      subtitle: '2–3 concept discovery questions',
      completed: false,
    });
  }

  // 4. Short Cross-Subject Mini Project (Reading + Math + Science)
  const projectDone = Boolean(skillMastery['proj-garden']?.lessonCompleted);
  items.push({
    id: 'project-sunny-garden',
    type: 'project',
    subject: 'evs',
    targetId: 'proj-garden',
    label: 'Sunny School Garden',
    subtitle: projectDone ? 'Completed · replay anytime' : '5-min Reading, Math & Science project',
    completed: projectDone,
  });

  return { date: todayIso, items };
}

import type {
  CoreSubjectId,
  DailyPlanItem,
  DailyPlanState,
  DiagnosticAnswerRecord,
  DifficultyLevel,
  PathwayNode,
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

export function buildDailyBalancedPlan(
  todayIso: string,
  pathwayNodes: PathwayNode[],
  skillMastery: Record<string, SkillMastery>,
  parentOverrides: string[] = []
): DailyPlanState {
  const items: DailyPlanItem[] = [];

  // 1. Due review first if any node or skill is due today
  const dueNode = pathwayNodes.find((n) => isReviewDue(skillMastery[n.id]?.nextReviewAt, todayIso));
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
    // Pick next unlocked unmastered pathway node (or F1)
    const nextNode =
      pathwayNodes.find(
        (n) =>
          isPathwayNodeUnlocked(n, pathwayNodes, skillMastery, parentOverrides) &&
          !isPathwayNodeMastered(n, skillMastery[n.id])
      ) ?? pathwayNodes[0];

    if (nextNode) {
      const doneLesson = Boolean(skillMastery[nextNode.id]?.lessonCompleted);
      items.push({
        id: `pathway-${nextNode.id}`,
        type: 'pathway',
        subject: 'math',
        targetId: nextNode.id,
        label: `${nextNode.code}: ${nextNode.title}`,
        subtitle: doneLesson ? 'Independent practice' : 'Concept lesson + practice',
        completed: false,
      });
    }
  }

  // 2. Balanced English quest
  items.push({
    id: 'daily-english',
    type: 'english',
    subject: 'english',
    targetId: null,
    label: 'English Skill Boost',
    subtitle: '2–3 quick grammar or reading questions',
    completed: false,
  });

  // 3. Balanced Science quest
  items.push({
    id: 'daily-science',
    type: 'science',
    subject: 'evs',
    targetId: null,
    label: 'Science / EVS Explorer',
    subtitle: '2–3 concept discovery questions',
    completed: false,
  });

  return { date: todayIso, items };
}

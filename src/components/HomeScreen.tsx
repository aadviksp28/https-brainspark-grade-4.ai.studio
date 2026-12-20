import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Compass,
  FlaskConical,
  Grid3x3,
  Layers,
  Play,
  Sprout,
  Star,
} from 'lucide-react';
import type {
  AppState,
  CoreSubjectId,
  DailyPlanItem,
  DailyPlanState,
  PathwayNode,
} from '../types';
import { FRACTIONS_PATHWAY_NODES } from '../data/fractionsPathway';
import { MULT_DIV_PATHWAY_NODES } from '../data/multDivPathway';
import { ENGLISH_PATHWAY_NODES } from '../data/englishPathway';
import { SCIENCE_PATHWAY_NODES } from '../data/sciencePathway';
import { GARDEN_PROJECT_ID } from '../data/gardenProject';
import {
  isPathwayNodeMastered,
  isPathwayNodeUnlocked,
  isReviewDue,
} from '../utils/learning';
import { getTodayIso } from '../utils/storage';
import { getFirstInterestLabel, getThemeFlavor } from '../utils/themeFlavor';
import { SPARKY_THEME_META, SparkyRobot } from './SparkyRobot';

interface HomeScreenProps {
  state: AppState;
  dailyPlan: DailyPlanState;
  onContinueLearning: () => void;
  onStartMission: (item: DailyPlanItem) => void;
  onOpenPathwayNode: (node: PathwayNode, startWithLesson: boolean) => void;
  onOpenProject: () => void;
  onOpenSubject: (subject: CoreSubjectId) => void;
  onOpenLearningMap: () => void;
  onOpenDiagnostic: () => void;
}

const JOURNEY_TRACKS = [
  {
    id: 'fractions',
    title: 'Fractions',
    subtitle: 'Equal parts, comparing & adding',
    nodes: FRACTIONS_PATHWAY_NODES,
    icon: Layers,
    barColor: 'bg-blue-600',
    activeRing: 'border-blue-600 bg-blue-50 text-blue-900',
    accentText: 'text-blue-700',
  },
  {
    id: 'multdiv',
    title: 'Multiply & Divide',
    subtitle: 'Arrays, groups, sharing & remainders',
    nodes: MULT_DIV_PATHWAY_NODES,
    icon: Grid3x3,
    barColor: 'bg-amber-500',
    activeRing: 'border-amber-500 bg-amber-50 text-amber-900',
    accentText: 'text-amber-700',
  },
  {
    id: 'reading',
    title: 'Reading & Writing',
    subtitle: 'Illustrated stories & clue hunting',
    nodes: ENGLISH_PATHWAY_NODES,
    icon: BookOpen,
    barColor: 'bg-violet-600',
    activeRing: 'border-violet-600 bg-violet-50 text-violet-900',
    accentText: 'text-violet-700',
  },
  {
    id: 'science',
    title: 'Plants Lab',
    subtitle: 'Fair tests & evidence tables',
    nodes: SCIENCE_PATHWAY_NODES,
    icon: FlaskConical,
    barColor: 'bg-emerald-600',
    activeRing: 'border-emerald-600 bg-emerald-50 text-emerald-900',
    accentText: 'text-emerald-700',
  },
];

export default function HomeScreen({
  state,
  dailyPlan,
  onContinueLearning,
  onStartMission,
  onOpenPathwayNode,
  onOpenProject,
  onOpenSubject,
  onOpenLearningMap,
  onOpenDiagnostic,
}: HomeScreenProps) {
  const today = getTodayIso();
  const profile = state.childProfile;
  const theme = SPARKY_THEME_META[profile?.themeId ?? 'sparky_gold'] ?? SPARKY_THEME_META.sparky_gold;
  const flavor = getThemeFlavor(profile);
  const interest = getFirstInterestLabel(profile);
  const kidName = profile?.childName?.trim() || '';

  const dailyPct = Math.min(100, Math.round((state.dailyAnswered / Math.max(1, state.dailyGoal)) * 100));
  const dailyGoalMet = state.dailyAnswered >= state.dailyGoal;
  const missionsDone = dailyPlan.items.filter((i) => i.completed).length;
  const allMissionsDone = dailyPlan.items.length > 0 && missionsDone === dailyPlan.items.length;
  const projectDone = Boolean(state.skillMastery[GARDEN_PROJECT_ID]?.lessonCompleted);

  const nextMission = dailyPlan.items.find((i) => !i.completed) ?? null;

  const allNodes = [
    ...FRACTIONS_PATHWAY_NODES,
    ...MULT_DIV_PATHWAY_NODES,
    ...ENGLISH_PATHWAY_NODES,
    ...SCIENCE_PATHWAY_NODES,
  ];
  const masteredNodesCount = allNodes.filter((n) =>
    isPathwayNodeMastered(n, state.skillMastery[n.id])
  ).length;
  const dueReviewCount = allNodes.filter((n) =>
    isReviewDue(state.skillMastery[n.id]?.nextReviewAt, today)
  ).length;

  const heroMood = dailyGoalMet || allMissionsDone ? 'celebrate' : 'idle';
  const greetingHeadline = dailyGoalMet
    ? `Daily goal reached${kidName ? `, ${kidName}` : ''}!`
    : kidName
      ? `Welcome back, ${kidName}`
      : 'Ready to learn today?';

  const heroSubtitle = nextMission
    ? `Next up: ${nextMission.label}${interest ? ` · Styled around ${interest} & ${theme.label}` : ''}`
    : `${flavor.celebrationLine} Replay any journey step or try the garden project below.`;

  return (
    <div className="max-w-[1200px] w-full mx-auto px-6 lg:px-8 py-7 space-y-10 animate-settle">
      {/* 1. Personalized Hero Banner (Single Dominant Action) */}
      <section
        className={`rounded-3xl bg-gradient-to-br ${theme.stageBg} border border-slate-200/90 px-6 sm:px-9 py-7 sm:py-8 flex flex-col md:flex-row items-center justify-between gap-6`}
      >
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left min-w-0">
          <SparkyRobot
            mood={heroMood}
            themeId={profile?.themeId}
            size="lg"
            energyLevel={Math.min(4, Math.floor(dailyPct / 25)) as 0 | 1 | 2 | 3 | 4}
            interactive
          />

          <div className="space-y-2.5 min-w-0 max-w-xl">
            <p className="text-xs font-semibold text-slate-600">
              {flavor.worldLine}
              <span aria-hidden="true"> · </span>
              <span>Grade 4 Study Studio</span>
              {dueReviewCount > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="text-amber-800 font-bold">
                    {dueReviewCount} quick review{dueReviewCount === 1 ? '' : 's'} due
                  </span>
                </>
              )}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight">
              {greetingHeadline}
            </h1>
            <p className="text-sm sm:text-[15px] text-slate-600 leading-relaxed">
              {heroSubtitle}
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-4">
              <button
                type="button"
                onClick={onContinueLearning}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm sm:text-base font-semibold transition-colors shadow-xs"
              >
                <Play className="w-4 h-4 fill-current" />
                Continue Learning
              </button>

              <button
                type="button"
                onClick={onOpenLearningMap}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4"
              >
                View Learning Map
              </button>
            </div>
          </div>
        </div>

        {/* Gentle Daily Celebration Progress Readout */}
        <div className="w-full md:w-64 shrink-0 space-y-3 pt-4 md:pt-0 md:pl-6 md:border-l border-slate-200/80">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 tabular-nums">
            <span>Today’s Goal</span>
            <span className={dailyGoalMet ? 'text-emerald-700 font-bold' : 'text-slate-900 font-bold'}>
              {state.dailyAnswered}/{state.dailyGoal} Qs
            </span>
          </div>
          <div className="w-full h-2.5 bg-white/90 border border-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${dailyGoalMet ? 'bg-emerald-500' : 'bg-blue-600'}`}
              style={{ width: `${dailyPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums pt-1">
            <span>
              <strong className="text-slate-900">{state.dayStreak}d</strong> streak
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900">{masteredNodesCount}/{allNodes.length}</strong> steps
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900">{state.xp}</strong> XP
            </span>
          </div>

          <div className="flex items-center gap-1 pt-0.5 text-[11px] text-slate-600">
            {[0, 1, 2, 3, 4].map((dot) => (
              <Star
                key={dot}
                className={`w-3.5 h-3.5 ${
                  dot < state.streakToGame ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                }`}
              />
            ))}
            <span className="ml-1 font-medium">
              {5 - state.streakToGame} more to arcade break
            </span>
          </div>
        </div>
      </section>

      {/* 2. Today's Balanced Missions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Today’s Balanced Missions
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {flavor.missionLead} · {missionsDone} of {dailyPlan.items.length} done
            </p>
          </div>
          {state.diagnostic?.status !== 'done' && (
            <button
              type="button"
              onClick={onOpenDiagnostic}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 underline underline-offset-4"
            >
              <Compass className="w-3.5 h-3.5" />
              Take optional 12-question level check
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {dailyPlan.items.map((item) => {
            const isReview = item.type === 'review';
            const isProject = item.type === 'project';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => (isProject ? onOpenProject() : onStartMission(item))}
                className={`text-left p-5 rounded-2xl border transition-colors flex flex-col justify-between gap-4 ${
                  item.completed
                    ? 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-300'
                    : isReview
                      ? 'bg-amber-50/70 border-amber-200 hover:border-amber-400'
                      : 'bg-white border-slate-200 hover:border-blue-400'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span
                      className={
                        item.completed
                          ? 'text-emerald-800'
                          : isReview
                            ? 'text-amber-800'
                            : isProject
                              ? 'text-teal-800'
                              : 'text-slate-500'
                      }
                    >
                      {item.completed
                        ? 'Completed'
                        : isReview
                          ? 'Spaced Review'
                          : isProject
                            ? 'Mini Project'
                            : item.subject === 'english'
                              ? 'Reading'
                              : item.subject === 'evs'
                                ? 'Science'
                                : 'Math'}
                    </span>
                    {item.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : isReview ? (
                      <CalendarClock className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : isProject ? (
                      <Sprout className="w-4 h-4 text-teal-600 shrink-0" />
                    ) : (
                      <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug">{item.label}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.subtitle}</p>
                </div>

                <span
                  className={`text-xs font-bold ${
                    item.completed
                      ? 'text-emerald-700'
                      : isReview
                        ? 'text-amber-800'
                        : 'text-blue-700'
                  }`}
                >
                  {item.completed ? 'Practice again' : 'Start mission →'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Visual Learning Journey */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Your Learning Journey
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Tap any open step to start its visual lesson or quick practice
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <button
              type="button"
              onClick={() => onOpenSubject('math')}
              className="hover:text-slate-900 hover:underline underline-offset-4"
            >
              Math Mix
            </button>
            <button
              type="button"
              onClick={() => onOpenSubject('english')}
              className="hover:text-slate-900 hover:underline underline-offset-4"
            >
              English Mix
            </button>
            <button
              type="button"
              onClick={() => onOpenSubject('evs')}
              className="hover:text-slate-900 hover:underline underline-offset-4"
            >
              Science Mix
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 bg-white rounded-2xl border border-slate-200">
          {JOURNEY_TRACKS.map((track) => {
            const Icon = track.icon;
            const masteredCount = track.nodes.filter((n) =>
              isPathwayNodeMastered(n, state.skillMastery[n.id])
            ).length;

            return (
              <div
                key={track.id}
                className="p-5 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-[230px]">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                    <Icon className={`w-5 h-5 ${track.accentText}`} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      {track.title}
                      <span className="ml-2 text-xs font-semibold text-slate-500 tabular-nums">
                        {masteredCount}/{track.nodes.length}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-600">{track.subtitle}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {track.nodes.map((node, idx) => {
                    const stats = state.skillMastery[node.id];
                    const unlocked = isPathwayNodeUnlocked(
                      node,
                      track.nodes,
                      state.skillMastery,
                      state.parentUnlockedNodes
                    );
                    const mastered = isPathwayNodeMastered(node, stats);
                    const due = isReviewDue(stats?.nextReviewAt, today);
                    const lessonDone = Boolean(stats?.lessonCompleted);

                    let nodeClass =
                      'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed';
                    if (due) {
                      nodeClass =
                        'bg-amber-50 border-amber-400 text-amber-900 hover:bg-amber-100';
                    } else if (mastered) {
                      nodeClass =
                        'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700';
                    } else if (unlocked) {
                      nodeClass = `${track.activeRing} hover:opacity-90`;
                    }

                    return (
                      <div key={node.id} className="flex items-center gap-2">
                        {idx > 0 && (
                          <span
                            aria-hidden="true"
                            className={`hidden sm:block w-3 h-0.5 ${
                              mastered ? 'bg-emerald-500' : 'bg-slate-200'
                            }`}
                          />
                        )}
                        <button
                          type="button"
                          disabled={!unlocked}
                          title={`${node.code}: ${node.title}`}
                          onClick={() => onOpenPathwayNode(node, !lessonDone && !due)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold tabular-nums transition-colors min-w-[56px] flex items-center justify-center gap-1 ${nodeClass}`}
                        >
                          {mastered && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {node.code}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Cross-Subject Mini Project Row */}
          <div className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-emerald-50/60 via-white to-sky-50/50 rounded-b-2xl">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center shrink-0">
                <Sprout className="w-5 h-5 text-emerald-700" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Sunny School Garden
                  <span className="ml-2 text-xs font-semibold text-emerald-700">
                    {projectDone ? 'Completed' : 'Reading + Math + Science'}
                  </span>
                </h3>
                <p className="text-xs text-slate-600">
                  A short 3-step project: read a clue, multiply rows &amp; share water, and test sunlight in the Plant Lab.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenProject}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {projectDone ? 'Replay Project' : 'Open Project'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

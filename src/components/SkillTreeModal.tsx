import { useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Compass,
  Lock,
  Play,
  Sparkles,
  Sprout,
  X,
} from 'lucide-react';
import type { CoreSubjectId, PathwayNode, SkillMastery } from '../types';
import { FRACTIONS_PATHWAY_NODES } from '../data/fractionsPathway';
import { MULT_DIV_PATHWAY_NODES } from '../data/multDivPathway';
import { ENGLISH_PATHWAY_NODES } from '../data/englishPathway';
import { SCIENCE_PATHWAY_NODES } from '../data/sciencePathway';
import { SKILL_TREE, SUBJECTS } from '../data/questionBank';
import {
  isPathwayNodeMastered,
  isPathwayNodeUnlocked,
  isReviewDue,
} from '../utils/learning';
import { getTodayIso } from '../utils/storage';

interface SkillTreeModalProps {
  activeSubject: CoreSubjectId;
  activeSkillId: string | null;
  activeNodeId: string | null;
  skillMastery: Record<string, SkillMastery>;
  parentUnlockedNodes?: string[];
  enrichmentEnabled?: Record<CoreSubjectId, boolean>;
  onSelectSkill: (subject: CoreSubjectId, skillId: string | null, topicName: string) => void;
  onSelectPathwayNode: (node: PathwayNode, startWithLesson: boolean) => void;
  onOpenProject?: () => void;
  onClose: () => void;
}

export default function SkillTreeModal({
  activeSubject,
  activeSkillId,
  activeNodeId,
  skillMastery,
  parentUnlockedNodes = [],
  enrichmentEnabled,
  onSelectSkill,
  onSelectPathwayNode,
  onOpenProject,
  onClose,
}: SkillTreeModalProps) {
  const initialTab = activeNodeId?.startsWith('md-')
    ? 'multdiv'
    : activeSubject === 'english' || activeSubject === 'evs'
      ? activeSubject
      : 'math';
  const [tab, setTab] = useState<'math' | 'multdiv' | 'english' | 'evs' | 'skills'>(initialTab);
  const today = getTodayIso();

  const pathwayConfig =
    tab === 'multdiv'
      ? {
          nodes: MULT_DIV_PATHWAY_NODES,
          title: 'Multiplication & Division Pathway (M1 → M5)',
          subtitle:
            'Visual groups, arrays, place-value splitting, fair-sharing trays, and remainders with spaced review.',
          prefix: 'md-',
          accent: 'text-amber-600',
          btnBg: 'bg-amber-600 hover:bg-amber-700',
          activeBg: 'bg-amber-50/70 border-amber-500 ring-1 ring-amber-500',
          enrichOn: enrichmentEnabled?.math ?? true,
        }
      : tab === 'english'
        ? {
            nodes: ENGLISH_PATHWAY_NODES,
            title: 'Reading & Writing Pathway (E1 → E5)',
            subtitle:
              'Illustrated stories, clue hunting, evidence highlights, retelling, and gentle rubric writing.',
            prefix: 'eng-',
            accent: 'text-violet-600',
            btnBg: 'bg-violet-600 hover:bg-violet-700',
            activeBg: 'bg-violet-50/70 border-violet-600 ring-1 ring-violet-600',
            enrichOn: enrichmentEnabled?.english ?? true,
          }
        : tab === 'evs'
          ? {
              nodes: SCIENCE_PATHWAY_NODES,
              title: 'Plants & Photosynthesis Lab (S1 → S5)',
              subtitle:
                'Predict, run safe Plant Lab tests, read evidence tables, and explain like a scientist.',
              prefix: 'sci-',
              accent: 'text-emerald-600',
              btnBg: 'bg-emerald-600 hover:bg-emerald-700',
              activeBg: 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600',
              enrichOn: enrichmentEnabled?.evs ?? true,
            }
          : {
              nodes: FRACTIONS_PATHWAY_NODES,
              title: 'Fractions Mastery Pathway (F1 → F5)',
              subtitle:
                'Each step includes a 3-card lesson, interactive model, solo practice, and scheduled review.',
              prefix: 'frac-',
              accent: 'text-blue-600',
              btnBg: 'bg-blue-600 hover:bg-blue-700',
              activeBg: 'bg-blue-50/70 border-blue-600 ring-1 ring-blue-600',
              enrichOn: enrichmentEnabled?.math ?? true,
            };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden animate-settle">
        {/* Header + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Grade 4 Learning Map</h2>
            <p className="text-xs text-slate-500">
              Follow guided pathways or jump straight into any CBSE/ICSE skill.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-lg bg-slate-200/80 p-0.5 text-xs font-semibold">
              {(
                [
                  { id: 'math', label: 'Fractions' },
                  { id: 'multdiv', label: 'Multiply & Divide' },
                  { id: 'english', label: 'Reading' },
                  { id: 'evs', label: 'Plants Lab' },
                  { id: 'skills', label: 'All 18 Skills' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap ${
                    tab === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Learning Map"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {tab !== 'skills' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Compass className={`w-4 h-4 ${pathwayConfig.accent}`} />
                    {pathwayConfig.title}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">{pathwayConfig.subtitle}</p>
                </div>
                <span className="text-xs font-semibold text-slate-600 flex items-center gap-3">
                  <span>Core: CBSE/ICSE Grade 4{pathwayConfig.enrichOn ? ' · Enrichment On' : ''}</span>
                  {onOpenProject && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenProject();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-900 font-bold underline underline-offset-2"
                    >
                      <Sprout className="w-3.5 h-3.5" />
                      Garden Project
                    </button>
                  )}
                </span>
              </div>

              <div className="space-y-3">
                {pathwayConfig.nodes.map((node, idx) => {
                  const stats = skillMastery[node.id];
                  const unlocked = isPathwayNodeUnlocked(
                    node,
                    pathwayConfig.nodes,
                    skillMastery,
                    parentUnlockedNodes
                  );
                  const mastered = isPathwayNodeMastered(node, stats);
                  const dueReview = isReviewDue(stats?.nextReviewAt, today);
                  const lessonDone = Boolean(stats?.lessonCompleted);
                  const indCorrect = stats?.independentCorrect ?? 0;
                  const isActive = activeNodeId === node.id;

                  let statusText = 'LOCKED';
                  let statusTone = 'text-slate-500 bg-slate-100 border-slate-200';
                  if (dueReview) {
                    statusText = 'REVIEW DUE';
                    statusTone = 'text-amber-800 bg-amber-50 border-amber-300';
                  } else if (mastered) {
                    statusText = 'MASTERED';
                    statusTone = 'text-emerald-800 bg-emerald-50 border-emerald-300';
                  } else if (unlocked && lessonDone) {
                    statusText = 'PRACTICE';
                    statusTone = 'text-blue-800 bg-blue-50 border-blue-300';
                  } else if (unlocked) {
                    statusText = 'LEARN';
                    statusTone = 'text-sky-800 bg-sky-50 border-sky-300';
                  }

                  return (
                    <div key={node.id} className="relative">
                      {idx > 0 && (
                        <div className="w-0.5 h-3 bg-slate-200 ml-7 -mt-3 mb-0" aria-hidden="true" />
                      )}
                      <div
                        className={`p-4 rounded-xl border transition-colors flex flex-wrap items-center justify-between gap-4 ${
                          isActive
                            ? pathwayConfig.activeBg
                            : unlocked
                              ? 'bg-white border-slate-200 hover:border-slate-400'
                              : 'bg-slate-50 border-slate-200 opacity-75'
                        }`}
                      >
                        <div className="flex items-start gap-3.5 min-w-[240px] flex-1">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono text-sm font-bold shrink-0 border ${
                              mastered
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : dueReview
                                  ? 'bg-amber-500 border-amber-500 text-white'
                                  : unlocked
                                    ? `${pathwayConfig.btnBg.split(' ')[0]} border-transparent text-white`
                                    : 'bg-slate-200 border-slate-300 text-slate-500'
                            }`}
                          >
                            {!unlocked ? (
                              <Lock className="w-4 h-4" />
                            ) : mastered ? (
                              <CheckCircle2 className="w-5 h-5" />
                            ) : dueReview ? (
                              <CalendarClock className="w-5 h-5" />
                            ) : (
                              node.code
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold text-slate-900">
                                {node.code}. {node.title}
                              </h4>
                              <span
                                className={`text-[10px] font-bold tracking-wider px-2 py-0.5 rounded border ${statusTone}`}
                              >
                                {statusText}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">{node.shortDesc}</p>
                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-500 tabular-nums">
                              <span>
                                Independent:{' '}
                                <strong className="text-slate-800">
                                  {Math.min(indCorrect, node.masteryIndependentTarget)}/
                                  {node.masteryIndependentTarget}
                                </strong>
                              </span>
                              {pathwayConfig.enrichOn && node.enrichmentLabel && (
                                <span className="text-violet-700 font-medium">
                                  Optional: {node.enrichmentLabel}
                                </span>
                              )}
                              {!unlocked && node.prerequisites.length > 0 && (
                                <span>
                                  Unlock after{' '}
                                  {node.prerequisites
                                    .map((p) => p.replace(pathwayConfig.prefix, '').toUpperCase())
                                    .join(', ')}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {unlocked ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectPathwayNode(node, true);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition-colors whitespace-nowrap"
                              >
                                <BookOpen className={`w-3.5 h-3.5 ${pathwayConfig.accent}`} />
                                Lesson
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectPathwayNode(node, !lessonDone && !dueReview);
                                  onClose();
                                }}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-white text-xs font-semibold transition-colors whitespace-nowrap ${
                                  dueReview ? 'bg-amber-600 hover:bg-amber-700' : pathwayConfig.btnBg
                                }`}
                              >
                                <Play className="w-3.5 h-3.5" />
                                {dueReview ? 'Review' : lessonDone ? 'Practice' : 'Start'}
                              </button>
                            </>
                          ) : (
                            <span className="text-xs font-semibold text-slate-500 px-2">
                              Complete previous step
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-7">
              {SUBJECTS.map((subj) => {
                const skills = SKILL_TREE.filter((sk) => sk.subject === subj.id);
                const isCurrentSubj = subj.id === activeSubject;
                return (
                  <div key={subj.id}>
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{subj.label}</h3>
                        <p className="text-xs text-slate-500">{subj.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSkill(subj.id, null, '');
                          onClose();
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                          isCurrentSubj && !activeSkillId
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Smart Mix
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {skills.map((skill) => {
                        const stats = skillMastery[skill.id];
                        const score = stats?.smartScore ?? 0;
                        const mastered = score >= 100;
                        const proficient = score >= 80 && score < 100;
                        const selected = activeSkillId === skill.id;

                        return (
                          <button
                            key={skill.id}
                            type="button"
                            onClick={() => {
                              onSelectSkill(subj.id, skill.id, skill.name);
                              onClose();
                            }}
                            className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                              selected
                                ? 'bg-blue-50 border-blue-600 ring-1 ring-blue-600'
                                : 'bg-slate-50/70 border-slate-200 hover:border-blue-400 hover:bg-white'
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2 mb-1">
                                <span className="text-sm font-bold text-slate-900 leading-snug">
                                  {skill.name}
                                </span>
                                {mastered ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
                                )}
                              </div>
                              <p className="text-xs text-slate-500">{skill.shortDesc}</p>
                            </div>

                            <div>
                              <div className="flex items-center justify-between text-xs mb-1 tabular-nums">
                                <span
                                  className={
                                    mastered
                                      ? 'font-bold text-emerald-700'
                                      : proficient
                                        ? 'font-bold text-blue-700'
                                        : 'text-slate-500 font-medium'
                                  }
                                >
                                  {mastered
                                    ? 'Mastered'
                                    : proficient
                                      ? 'Proficient'
                                      : score > 0
                                        ? 'Practising'
                                        : 'Start'}
                                </span>
                                <span className="font-bold text-slate-800">{score}/100</span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className={`h-full transition-all duration-300 ${
                                    mastered
                                      ? 'bg-emerald-500'
                                      : proficient
                                        ? 'bg-blue-600'
                                        : 'bg-amber-500'
                                  }`}
                                  style={{ width: `${score}%` }}
                                />
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

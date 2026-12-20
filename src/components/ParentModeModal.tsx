import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Cloud,
  Compass,
  Database,
  FileText,
  Flag,
  Heart,
  Leaf,
  Lock,
  LogOut,
  Palette,
  Play,
  Printer,
  Rocket,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type { AppState, ChildProfile, ChildThemeId, CoreSubjectId, CustomQuiz } from '../types';
import { FRACTIONS_PATHWAY_NODES } from '../data/fractionsPathway';
import { MULT_DIV_PATHWAY_NODES } from '../data/multDivPathway';
import { ENGLISH_PATHWAY_NODES } from '../data/englishPathway';
import { SCIENCE_PATHWAY_NODES } from '../data/sciencePathway';
import { GARDEN_PROJECT_ID } from '../data/gardenProject';
import { SKILL_TREE } from '../data/questionBank';
import { scanWorksheetToQuiz } from '../services/studyApi';
import { getRetentionLabel, isPathwayNodeMastered, isReviewDue } from '../utils/learning';
import { getTodayIso } from '../utils/storage';
import { SPARKY_THEME_META } from './SparkyRobot';

const THEME_ICONS: Record<ChildThemeId, typeof Sparkles> = {
  sparky_gold: Sparkles,
  space: Rocket,
  dinosaurs: Compass,
  sports: Trophy,
  nature: Leaf,
  art: Palette,
};

interface CompressedImage {
  name: string;
  mimeType: string;
  base64: string;
  previewUrl: string;
}

async function compressImageFile(file: File): Promise<CompressedImage> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mimeType, 0.85);
    const base64 = dataUrl.split(',')[1] || '';

    return {
      name: file.name,
      mimeType,
      base64,
      previewUrl: dataUrl,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

interface ParentModeModalProps {
  state: AppState;
  geminiAvailable: boolean;
  user: User | null;
  syncBusy: boolean;
  syncMessage: string;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onClose: () => void;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onSaveQuiz: (quiz: CustomQuiz) => void;
  onDeleteQuiz: (quizId: string) => void;
  onStartCustomQuiz: (quiz: CustomQuiz) => void;
  onPracticeSkill: (subject: CoreSubjectId, skillId: string, topicName: string) => void;
  onClearFlagged: (entryId: string) => void;
  onClearMissed: (entryId: string) => void;
  onPinUpdated: (pin: string) => void;
  onSaveChildProfile?: (profile: ChildProfile) => void;
  sharedBankCount?: { math: number; english: number; evs: number; total: number };
  onRefreshSharedBank?: () => Promise<void>;
}

export default function ParentModeModal({
  state,
  geminiAvailable,
  user,
  syncBusy,
  syncMessage,
  onGoogleSignIn,
  onGoogleSignOut,
  onClose,
  onUpdateState,
  onSaveQuiz,
  onDeleteQuiz,
  onStartCustomQuiz,
  onPracticeSkill,
  onClearFlagged,
  onClearMissed,
  onPinUpdated,
  onSaveChildProfile,
  sharedBankCount = { math: 0, english: 0, evs: 0, total: 0 },
  onRefreshSharedBank,
}: ParentModeModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'personalize' | 'scanner' | 'review' | 'settings'
  >('dashboard');
  const [reportPathway, setReportPathway] = useState<'math' | 'multdiv' | 'english' | 'evs'>('math');

  // Scanner state
  const [quizTitle, setQuizTitle] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [selectedImage, setSelectedImage] = useState<CompressedImage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanSuccess, setScanSuccess] = useState('');

  // Reset confirmation
  const [confirmingReset, setConfirmingReset] = useState(false);

  // Child personalization form
  const [childName, setChildName] = useState(state.childProfile?.childName ?? '');
  const [themeId, setThemeId] = useState<ChildThemeId>(
    state.childProfile?.themeId ?? 'sparky_gold'
  );
  const [likes, setLikes] = useState(state.childProfile?.likes ?? '');
  const [dislikes, setDislikes] = useState(state.childProfile?.dislikes ?? '');
  const [parentNotes, setParentNotes] = useState(state.childProfile?.parentNotes ?? '');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // PIN settings
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState('');
  const [pinSaveErr, setPinSaveErr] = useState('');

  const handlePinSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (pinInput === state.parentPin) {
      setUnlocked(true);
      setPinError('');
    } else {
      setPinError('Incorrect 4-digit PIN. Default PIN is 1234.');
      setPinInput('');
    }
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError('');
    setScanSuccess('');
    try {
      const compressed = await compressImageFile(file);
      setSelectedImage(compressed);
    } catch {
      setScanError('Could not read that image. Try a JPG, PNG, or WebP photo.');
    }
  };

  const handleGenerateQuiz = async () => {
    if (!selectedImage && !pastedText.trim()) {
      setScanError('Upload a worksheet/textbook photo or paste chapter text first.');
      return;
    }
    setIsGenerating(true);
    setScanError('');
    setScanSuccess('');
    try {
      const quiz = await scanWorksheetToQuiz({
        imageBase64: selectedImage?.base64 || '',
        imageMimeType: selectedImage?.mimeType || '',
        pastedText: pastedText.trim(),
        title: quizTitle.trim() || 'Worksheet Quiz',
      });
      onSaveQuiz(quiz);
      setScanSuccess(`Saved "${quiz.title}" (${quiz.questions.length} questions) to your library.`);
      setQuizTitle('');
      setPastedText('');
      setSelectedImage(null);
    } catch (err) {
      setScanError(
        err instanceof Error ? err.message : 'Unable to generate quiz right now. Please try again.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleChangePin = (e: FormEvent) => {
    e.preventDefault();
    setPinSaveErr('');
    setPinSavedMsg('');
    if (!/^\d{4}$/.test(newPin)) {
      setPinSaveErr('PIN must be exactly 4 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinSaveErr('The two PIN entries do not match.');
      return;
    }
    onPinUpdated(newPin);
    setNewPin('');
    setConfirmPin('');
    setPinSavedMsg('4-digit Parent PIN updated for this account.');
  };

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const cleaned: ChildProfile = {
      ...(childName.trim() ? { childName: childName.trim().slice(0, 40) } : {}),
      themeId,
      likes: likes.trim().slice(0, 240),
      dislikes: dislikes.trim().slice(0, 240),
      parentNotes: parentNotes.trim().slice(0, 400),
    };
    if (onSaveChildProfile) {
      onSaveChildProfile(cleaned);
    } else {
      onUpdateState((prev) => ({ ...prev, childProfile: cleaned }));
    }
    setProfileSavedMsg(
      user
        ? 'Saved privately to this Google account! Sparky and new AI questions will use it.'
        : 'Saved on this device! Sign in with Google to keep it synced across devices.'
    );
  };

  const handlePrintRevision = () => {
    window.print();
  };

  const skillRows = SKILL_TREE.map((sk) => {
    const stat = state.skillMastery[sk.id];
    return {
      ...sk,
      smartScore: stat?.smartScore ?? 0,
      attempts: stat?.attempts ?? 0,
      correct: stat?.correct ?? 0,
    };
  }).filter((row) => row.attempts > 0);

  const proficientSkills = skillRows
    .filter((r) => r.smartScore >= 80)
    .sort((a, b) => b.smartScore - a.smartScore);
  const practiceSkills = skillRows
    .filter((r) => r.smartScore < 80)
    .sort((a, b) => a.smartScore - b.smartScore);

  const overallAccuracy =
    state.totalAnswered > 0 ? Math.round((state.totalCorrect / state.totalAnswered) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 print:static print:bg-white print:p-0">
      <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden animate-settle print:max-h-none print:border-none print:shadow-none print:rounded-none">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50 print:hidden">
          <div className="flex items-center gap-2.5">
            {unlocked ? (
              <Unlock className="w-4 h-4 text-emerald-600" />
            ) : (
              <Lock className="w-4 h-4 text-slate-600" />
            )}
            <h2 className="text-lg font-bold text-slate-900">Parent Mode</h2>
            {user && (
              <span className="text-xs font-medium text-emerald-700 ml-2">
                · Cloud sync active ({user.email})
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Parent Mode"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PIN Gate */}
        {!unlocked ? (
          <form onSubmit={handlePinSubmit} className="p-10 max-w-sm mx-auto w-full text-center">
            <h3 className="text-2xl font-bold text-slate-900 mb-1">Enter 4-digit PIN</h3>
            <p className="text-sm text-slate-500 mb-6">
              Default PIN is 1234. Change it in <strong>Child &amp; PIN</strong> after unlocking.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
              placeholder="0000"
              className="keycap w-full text-center text-2xl tracking-[0.55em] font-semibold py-3 rounded-xl border border-slate-300 focus:border-blue-600 focus:outline-none mb-3"
            />
            {pinError && (
              <p className="text-xs font-semibold text-rose-700 mb-3" role="alert">
                {pinError}
              </p>
            )}
            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-colors"
            >
              Unlock Dashboard
            </button>
          </form>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 bg-white overflow-x-auto print:hidden">
              {(
                [
                  { id: 'dashboard', label: 'Mastery Dashboard', icon: BarChart3 },
                  { id: 'personalize', label: 'Child & PIN', icon: Heart },
                  {
                    id: 'scanner',
                    label: `Worksheets (${state.customQuizzes.length})`,
                    icon: Upload,
                  },
                  {
                    id: 'review',
                    label: `Revision & Flags (${state.missedQuestions.length + state.flaggedQuestions.length})`,
                    icon: Flag,
                  },
                  { id: 'settings', label: 'Cloud & DB', icon: Cloud },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-blue-600 text-blue-700'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {activeTab === 'dashboard' && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total XP</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {state.xp}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Accuracy</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {overallAccuracy}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Daily Goal</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {state.dailyAnswered}/{state.dailyGoal}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Day Streak</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {state.dayStreak}d
                      </p>
                    </div>
                  </div>

                  {/* Weekly Progress & Retention Summary */}
                  {(() => {
                    const today = getTodayIso();
                    const allNodes = [
                      ...FRACTIONS_PATHWAY_NODES,
                      ...MULT_DIV_PATHWAY_NODES,
                      ...ENGLISH_PATHWAY_NODES,
                      ...SCIENCE_PATHWAY_NODES,
                    ];
                    let retainedCount = 0;
                    let dueCount = 0;
                    let reteachCount = 0;
                    let masteredCount = 0;
                    let soloTotal = 0;
                    let soloCorrect = 0;
                    let assistedTotal = 0;
                    for (const node of allNodes) {
                      const stats = state.skillMastery[node.id];
                      const ret = getRetentionLabel(stats, today);
                      if (ret.tone === 'retained') retainedCount += 1;
                      if (ret.tone === 'due' || isReviewDue(stats?.nextReviewAt, today)) dueCount += 1;
                      if (ret.tone === 'reteach') reteachCount += 1;
                      if (isPathwayNodeMastered(node, stats)) masteredCount += 1;
                      soloTotal += stats?.independentAttempts ?? 0;
                      soloCorrect += stats?.independentCorrect ?? 0;
                      assistedTotal += stats?.assistedAttempts ?? 0;
                    }
                    const projectDone = Boolean(state.skillMastery[GARDEN_PROJECT_ID]?.lessonCompleted);
                    const totalTries = soloTotal + assistedTotal;
                    const soloShare = totalTries > 0 ? Math.round((soloTotal / totalTries) * 100) : 0;
                    return (
                      <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Weekly Progress &amp; Retention Summary
                            </h3>
                            <p className="text-xs text-slate-500">
                              Across Fractions, Multiply &amp; Divide, Reading, and Plants Lab.
                            </p>
                          </div>
                          <span className={`text-xs font-semibold ${projectDone ? 'text-emerald-700' : 'text-slate-600'}`}>
                            Garden Project: {projectDone ? 'Completed' : 'Ready to start'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                          <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/70">
                            <p className="text-[11px] font-medium text-emerald-800">Retained (7d+)</p>
                            <p className="text-lg font-bold text-emerald-950 tabular-nums">{retainedCount}</p>
                            <p className="text-[11px] text-emerald-700">{masteredCount}/{allNodes.length} mastered</p>
                          </div>
                          <div className="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/70">
                            <p className="text-[11px] font-medium text-amber-800">Due Today</p>
                            <p className="text-lg font-bold text-amber-950 tabular-nums">{dueCount}</p>
                            <p className="text-[11px] text-amber-700">Spaced review queue</p>
                          </div>
                          <div className="p-2.5 rounded-lg bg-rose-50/70 border border-rose-200/70">
                            <p className="text-[11px] font-medium text-rose-800">Needs Re-teach</p>
                            <p className="text-lg font-bold text-rose-950 tabular-nums">{reteachCount}</p>
                            <p className="text-[11px] text-rose-700">Short refresher helps</p>
                          </div>
                          <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200/70">
                            <p className="text-[11px] font-medium text-blue-800">Solo vs. Assisted</p>
                            <p className="text-lg font-bold text-blue-950 tabular-nums">
                              {totalTries > 0 ? `${soloShare}% solo` : '—'}
                            </p>
                            <p className="text-[11px] text-blue-700 tabular-nums">
                              {soloCorrect}/{soloTotal} solo · {assistedTotal} hinted
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Independent Mastery & Retention Report (All 4 Pathways) */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Independent Mastery &amp; Retention
                        </h3>
                        <p className="text-xs text-slate-500">
                          Tracks solo unassisted wins separately from Sparky hint-assisted attempts.
                        </p>
                      </div>
                      <div className="inline-flex flex-wrap rounded-lg bg-slate-200/80 p-0.5 text-[11px] font-semibold">
                        {(
                          [
                            { id: 'math', label: 'Fractions' },
                            { id: 'multdiv', label: 'Multiply & Divide' },
                            { id: 'english', label: 'Reading' },
                            { id: 'evs', label: 'Plants Lab' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setReportPathway(opt.id)}
                            className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap ${
                              reportPathway === opt.id
                                ? 'bg-white text-slate-900 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {state.diagnostic?.status === 'done' && (
                      <p className="text-xs font-semibold text-blue-700">
                        {state.diagnostic.summary}
                      </p>
                    )}

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2 pr-3 font-semibold">Pathway Step</th>
                            <th className="py-2 px-3 font-semibold">Solo Mastery</th>
                            <th className="py-2 px-3 font-semibold">Hint-Assisted</th>
                            <th className="py-2 px-3 font-semibold">Retention</th>
                            <th className="py-2 pl-3 font-semibold text-right">Access</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70">
                          {(reportPathway === 'english'
                            ? ENGLISH_PATHWAY_NODES
                            : reportPathway === 'evs'
                              ? SCIENCE_PATHWAY_NODES
                              : reportPathway === 'multdiv'
                                ? MULT_DIV_PATHWAY_NODES
                                : FRACTIONS_PATHWAY_NODES
                          ).map((node) => {
                            const stats = state.skillMastery[node.id];
                            const indAtt = stats?.independentAttempts ?? 0;
                            const indCor = stats?.independentCorrect ?? 0;
                            const assisted = stats?.assistedAttempts ?? 0;
                            const retention = getRetentionLabel(stats, getTodayIso());
                            const overridden = (state.parentUnlockedNodes ?? []).includes(node.id);
                            const retTone =
                              retention.tone === 'due'
                                ? 'text-amber-800 font-bold'
                                : retention.tone === 'retained'
                                  ? 'text-emerald-700 font-bold'
                                  : retention.tone === 'reteach'
                                    ? 'text-rose-700 font-bold'
                                    : retention.tone === 'scheduled'
                                      ? 'text-blue-700 font-semibold'
                                      : 'text-slate-500';
                            return (
                              <tr key={node.id}>
                                <td className="py-2.5 pr-3 font-semibold text-slate-900">
                                  {node.code}. {node.title}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-slate-700">
                                  {indAtt === 0 ? '—' : `${indCor}/${indAtt} solo (${Math.round((indCor / indAtt) * 100)}%)`}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-slate-600">
                                  {assisted} {assisted === 1 ? 'try' : 'tries'}
                                </td>
                                <td className={`py-2.5 px-3 ${retTone}`}>{retention.label}</td>
                                <td className="py-2.5 pl-3 text-right">
                                  {node.prerequisites.length === 0 ? (
                                    <span className="text-slate-400">Open</span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onUpdateState((prev) => {
                                          const list = prev.parentUnlockedNodes ?? [];
                                          const next = list.includes(node.id)
                                            ? list.filter((id) => id !== node.id)
                                            : [...list, node.id];
                                          return { ...prev, parentUnlockedNodes: next };
                                        })
                                      }
                                      className="text-blue-700 hover:text-blue-900 font-semibold underline underline-offset-2"
                                    >
                                      {overridden ? 'Lock rule' : 'Unlock early'}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Latest Writing Samples (local only, capped at 3) */}
                  {state.recentWritingSamples && state.recentWritingSamples.length > 0 && (
                    <div className="p-4 rounded-xl bg-violet-50/50 border border-violet-200 space-y-2.5">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          Latest Writing &amp; Explanation Samples
                        </h3>
                        <p className="text-xs text-slate-500">
                          Saved privately on this device (last 3 entries) so you can cheer on progress.
                        </p>
                      </div>
                      <div className="space-y-2">
                        {state.recentWritingSamples.map((sample) => (
                          <div
                            key={sample.id}
                            className="p-3 rounded-lg bg-white border border-violet-100 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-slate-800 truncate">
                                {sample.prompt}
                              </span>
                              <span className="font-mono font-bold text-violet-700 shrink-0">
                                {sample.score}/3 stars
                              </span>
                            </div>
                            <p className="text-slate-700 leading-relaxed">&ldquo;{sample.response}&rdquo;</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Two-Column SmartScore Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 mb-3">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Proficient & Mastered ({proficientSkills.length})
                      </div>
                      {proficientSkills.length === 0 ? (
                        <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                          Skills with SmartScore 80 or above appear here.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 border-t border-slate-200">
                          {proficientSkills.map((sk) => (
                            <div
                              key={sk.id}
                              className="flex items-center justify-between py-3 gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{sk.name}</p>
                                <p className="text-xs text-slate-500 capitalize">
                                  {sk.subject === 'evs' ? 'Science & EVS' : sk.subject} ·{' '}
                                  {sk.correct}/{sk.attempts} right
                                </p>
                              </div>
                              <span className="text-sm font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                {sk.smartScore}/100
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-amber-800 mb-3">
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                        Needs Practice ({practiceSkills.length})
                      </div>
                      {practiceSkills.length === 0 ? (
                        <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                          Any practised skill below SmartScore 80 appears here with a Practice button.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 border-t border-slate-200">
                          {practiceSkills.map((sk) => (
                            <div
                              key={sk.id}
                              className="flex items-center justify-between py-3 gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{sk.name}</p>
                                <p className="text-xs text-slate-500 tabular-nums">
                                  Score {sk.smartScore}/100 · {sk.correct}/{sk.attempts} right
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  onPracticeSkill(sk.subject, sk.id, sk.name);
                                  onClose();
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                              >
                                Practice
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Daily Goal & Reset Row */}
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <span>Daily target:</span>
                      {[10, 15, 20, 25].map((goal) => (
                        <button
                          key={goal}
                          type="button"
                          onClick={() => onUpdateState((prev) => ({ ...prev, dailyGoal: goal }))}
                          className={`px-2.5 py-1 rounded-md border tabular-nums transition-colors ${
                            state.dailyGoal === goal
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {goal} Qs
                        </button>
                      ))}
                    </div>

                    {!confirmingReset ? (
                      <button
                        type="button"
                        onClick={() => setConfirmingReset(true)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset progress stats
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-slate-700">Reset all XP & skills?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateState((prev) => ({
                              ...prev,
                              xp: 0,
                              totalAnswered: 0,
                              totalCorrect: 0,
                              streakToGame: 0,
                              consecutiveCorrect: 0,
                              consecutiveWrong: 0,
                              dailyAnswered: 0,
                              dayStreak: 0,
                              skillMastery: {},
                              difficultyBySubject: { math: 1, english: 1, evs: 1, custom: 1 },
                            }));
                            setConfirmingReset(false);
                          }}
                          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingReset(false)}
                          className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'personalize' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Child Personalization Form */}
                  <form onSubmit={handleSaveProfile} className="lg:col-span-8 space-y-5">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Personalize Sparky &amp; Questions for Your Child
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        Stored privately inside this account only—never shared on the leaderboard or public question bank.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="child-name-input"
                          className="block text-xs font-bold text-slate-700 mb-1.5"
                        >
                          Child’s First Name (optional)
                        </label>
                        <input
                          id="child-name-input"
                          type="text"
                          maxLength={40}
                          value={childName}
                          onChange={(e) => {
                            setChildName(e.target.value);
                            setProfileSavedMsg('');
                          }}
                          placeholder="e.g., Aadvik"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-lg bg-gradient-to-br ${SPARKY_THEME_META[themeId].swatch} shrink-0 border border-white shadow-xs`} />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {SPARKY_THEME_META[themeId].label}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {SPARKY_THEME_META[themeId].description}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-slate-700 mb-2">
                        Sparky’s Look &amp; Theme World
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {(Object.keys(SPARKY_THEME_META) as ChildThemeId[]).map((id) => {
                          const meta = SPARKY_THEME_META[id];
                          const Icon = THEME_ICONS[id];
                          const active = themeId === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => {
                                setThemeId(id);
                                setProfileSavedMsg('');
                              }}
                              className={`text-left p-2.5 rounded-xl border-2 transition-colors flex items-center gap-2.5 ${
                                active
                                  ? 'border-blue-600 bg-blue-50/70'
                                  : 'border-slate-200 bg-white hover:border-slate-300'
                              }`}
                            >
                              <span
                                className={`w-8 h-8 rounded-lg bg-gradient-to-br ${meta.swatch} text-white flex items-center justify-center shrink-0 shadow-xs`}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              <span className="min-w-0">
                                <span className="block text-xs font-bold text-slate-900 truncate">
                                  {meta.label}
                                </span>
                                <span className="block text-[10px] text-slate-500 truncate">
                                  {meta.badgeText}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="child-likes-input"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Likes, Hobbies &amp; Favorite Games
                      </label>
                      <textarea
                        id="child-likes-input"
                        rows={2}
                        maxLength={240}
                        value={likes}
                        onChange={(e) => {
                          setLikes(e.target.value);
                          setProfileSavedMsg('');
                        }}
                        placeholder="e.g., Cricket, building block games, dinosaurs, rockets, mangoes, drawing..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none resize-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="child-dislikes-input"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Dislikes or Topics to Avoid
                      </label>
                      <textarea
                        id="child-dislikes-input"
                        rows={2}
                        maxLength={240}
                        value={dislikes}
                        onChange={(e) => {
                          setDislikes(e.target.value);
                          setProfileSavedMsg('');
                        }}
                        placeholder="e.g., Scary bugs, spiders, boring bank/loan problems..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none resize-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="child-notes-input"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Additional Instructions for Sparky &amp; Questions
                      </label>
                      <textarea
                        id="child-notes-input"
                        rows={3}
                        maxLength={400}
                        value={parentNotes}
                        onChange={(e) => {
                          setParentNotes(e.target.value);
                          setProfileSavedMsg('');
                        }}
                        placeholder="e.g., Loves short stories and visual analogies; gets frustrated by huge sentences; encourage step-by-step checks in fractions..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none resize-none"
                      />
                    </div>

                    {profileSavedMsg && (
                      <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {profileSavedMsg}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
                      >
                        Save Personalization
                      </button>
                      <span className="text-[11px] text-slate-500">
                        {childName || likes || parentNotes
                          ? 'Used for Sparky tone, theme graphics & fresh AI questions.'
                          : 'Fill in any fields you like—all optional.'}
                      </span>
                    </div>
                  </form>

                  {/* 4-Digit Parental PIN Editor */}
                  <div className="lg:col-span-4">
                    <form
                      onSubmit={handleChangePin}
                      className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4"
                    >
                      <div>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <Lock className="w-4 h-4 text-slate-700" />
                          Change 4-Digit PIN
                        </h3>
                        <p className="text-xs text-slate-600 mt-1">
                          Simple 4-digit passcode to unlock Parent Mode for this account. Default PIN is <strong>1234</strong>.
                        </p>
                      </div>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={newPin}
                        onChange={(e) => {
                          setNewPin(e.target.value.replace(/\D/g, ''));
                          setPinSaveErr('');
                          setPinSavedMsg('');
                        }}
                        placeholder="New 4-digit PIN"
                        className="keycap w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={confirmPin}
                        onChange={(e) => {
                          setConfirmPin(e.target.value.replace(/\D/g, ''));
                          setPinSaveErr('');
                          setPinSavedMsg('');
                        }}
                        placeholder="Confirm new PIN"
                        className="keycap w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-sm tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                      />
                      {pinSaveErr && (
                        <p className="text-xs font-semibold text-rose-700">{pinSaveErr}</p>
                      )}
                      {pinSavedMsg && (
                        <p className="text-xs font-semibold text-emerald-700">{pinSavedMsg}</p>
                      )}
                      <button
                        type="submit"
                        className="w-full px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                      >
                        Save 4-Digit PIN
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {activeTab === 'scanner' && (
                <div className="space-y-6">
                  <div className="space-y-4 pb-6 border-b border-slate-200">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Scan a school chapter or worksheet
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        Upload a photo or paste chapter text to save a 10-question adaptive quiz to your library.
                      </p>
                      {!geminiAvailable && (
                        <p className="mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                          Server Gemini API key is not configured yet. Scanning requires GEMINI_API_KEY in Settings &gt; Secrets.
                        </p>
                      )}
                    </div>

                    <input
                      type="text"
                      value={quizTitle}
                      onChange={(e) => setQuizTitle(e.target.value)}
                      placeholder="Quiz title (e.g., Unit Test 2: Fractions & Perimeter)"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                      <label className="flex flex-col items-center justify-center p-5 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 cursor-pointer transition-colors text-center">
                        <Upload className="w-6 h-6 text-blue-600 mb-2" />
                        <span className="text-sm font-semibold text-slate-800">
                          {selectedImage ? selectedImage.name : 'Upload worksheet photo'}
                        </span>
                        <span className="text-xs text-slate-500 mt-1">JPG, PNG, or WebP</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                        {selectedImage && (
                          <img
                            src={selectedImage.previewUrl}
                            alt="Uploaded worksheet preview"
                            className="mt-3 max-h-32 rounded-lg border border-slate-200 object-contain"
                          />
                        )}
                      </label>

                      <div className="flex flex-col">
                        <label
                          htmlFor="worksheet-text"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Or paste chapter text
                        </label>
                        <textarea
                          id="worksheet-text"
                          rows={5}
                          value={pastedText}
                          onChange={(e) => setPastedText(e.target.value)}
                          placeholder="Paste textbook paragraphs, vocabulary words, or math problems..."
                          className="flex-1 w-full p-3 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none resize-none"
                        />
                      </div>
                    </div>

                    {scanError && (
                      <p className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                        {scanError}
                      </p>
                    )}
                    {scanSuccess && (
                      <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {scanSuccess}
                      </p>
                    )}

                    <button
                      type="button"
                      disabled={isGenerating || !geminiAvailable}
                      onClick={handleGenerateQuiz}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                    >
                      {isGenerating ? 'Scanning & generating quiz...' : 'Generate & Save 10-Question Quiz'}
                    </button>
                  </div>

                  {/* Saved Quiz Library */}
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 mb-3">
                      Saved Worksheet Quizzes ({state.customQuizzes.length})
                    </h3>
                    {state.customQuizzes.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        Generated chapter quizzes will be saved here so your child can revisit them before exams.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 border-t border-slate-200">
                        {state.customQuizzes.map((quiz) => (
                          <div
                            key={quiz.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                          >
                            <div>
                              <p className="text-sm font-semibold text-slate-900">{quiz.title}</p>
                              <p className="text-xs text-slate-500 tabular-nums">
                                {quiz.questions.length} questions · Saved{' '}
                                {new Date(quiz.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onStartCustomQuiz(quiz);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                              >
                                <Play className="w-3.5 h-3.5" />
                                Launch
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteQuiz(quiz.id)}
                                aria-label={`Delete ${quiz.title}`}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'review' && (
                <div className="space-y-7">
                  {/* Printable Missed Questions Sheet */}
                  <div className="print-area">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3 print:mb-4">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          Missed Questions Revision Sheet ({state.missedQuestions.length})
                        </h3>
                        <p className="text-xs text-slate-500">
                          Print this 1-page summary before unit tests to review tricky questions together.
                        </p>
                      </div>
                      {state.missedQuestions.length > 0 && (
                        <button
                          type="button"
                          onClick={handlePrintRevision}
                          className="print:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          Print Revision Sheet
                        </button>
                      )}
                    </div>

                    {state.missedQuestions.length === 0 ? (
                      <p className="text-sm text-slate-500 py-3 border-t border-slate-200">
                        No missed questions recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 border-t border-slate-200">
                        {state.missedQuestions.map((m) => (
                          <div key={m.id} className="py-3.5 flex items-start justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-xs font-semibold text-slate-500">
                                {m.topic} · {m.subject === 'evs' ? 'Science' : m.subject}
                              </p>
                              <p className="text-sm font-semibold text-slate-900">{m.question}</p>
                              <p className="text-xs font-bold text-emerald-700">
                                Answer: {m.correctAnswer}
                              </p>
                              {m.workedExample && (
                                <p className="text-xs font-mono text-slate-600 whitespace-pre-line bg-slate-50 p-2 rounded-lg border border-slate-200">
                                  {m.workedExample}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onClearMissed(m.id)}
                              aria-label="Remove missed question"
                              className="print:hidden p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Flagged Questions Review Queue */}
                  <div className="print:hidden pt-4 border-t border-slate-200">
                    <h3 className="text-base font-bold text-slate-900 mb-1">
                      Reported Questions ({state.flaggedQuestions.length})
                    </h3>
                    <p className="text-xs text-slate-500 mb-3">
                      Questions your child flagged as confusing or incorrect.
                    </p>
                    {state.flaggedQuestions.length === 0 ? (
                      <p className="text-sm text-slate-500">No questions flagged right now.</p>
                    ) : (
                      <div className="divide-y divide-slate-200 border-t border-slate-200">
                        {state.flaggedQuestions.map((f) => (
                          <div key={f.id} className="py-3 flex items-start justify-between gap-4">
                            <div>
                              <p className="text-xs font-semibold text-amber-800">
                                {f.topic} · “{f.reason}”
                              </p>
                              <p className="text-sm text-slate-800 mt-0.5">{f.question}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onClearFlagged(f.id)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                            >
                              Dismiss
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Cloud Sync */}
                  <div className="space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Google Cloud Sync (Free Tier)
                      </h3>
                      <p className="text-sm text-slate-600 mt-1">
                        Sign in with Google to back up your child’s SmartScores, streaks, saved worksheet library, and revision sheets across devices.
                      </p>
                    </div>

                    {syncMessage && (
                      <p className="text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                        {syncMessage}
                      </p>
                    )}

                    {!user ? (
                      <button
                        type="button"
                        disabled={syncBusy}
                        onClick={onGoogleSignIn}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                      >
                        <Cloud className="w-4 h-4" />
                        {syncBusy ? 'Connecting...' : 'Sign in with Google to Sync'}
                      </button>
                    ) : (
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                        <div className="text-sm text-emerald-950">
                          <p className="font-bold">Signed in as {user.displayName || 'Parent'}</p>
                          <p className="text-xs opacity-80">{user.email}</p>
                        </div>
                        <button
                          type="button"
                          onClick={onGoogleSignOut}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100 text-xs font-semibold transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign out
                        </button>
                      </div>
                    )}
                  </div>

                  {/* PIN Change */}
                  <form onSubmit={handleChangePin} className="space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">Change 4-Digit PIN</h3>
                      <p className="text-sm text-slate-600 mt-1">
                        Update the PIN required to unlock Parent Mode.
                      </p>
                    </div>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="New 4-digit PIN"
                      className="keycap w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                    />
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                      placeholder="Confirm new PIN"
                      className="keycap w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                    />
                    {pinSaveErr && <p className="text-xs font-semibold text-rose-700">{pinSaveErr}</p>}
                    {pinSavedMsg && (
                      <p className="text-xs font-semibold text-emerald-700">{pinSavedMsg}</p>
                    )}
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
                    >
                      Save PIN
                    </button>
                  </form>

                  {/* Optional International Enrichment Toggle */}
                  <div className="md:col-span-2 pt-5 border-t border-slate-200 space-y-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Optional International Enrichment
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        CBSE/ICSE Grade 4 stays the core curriculum. Toggle optional Singapore CPA math models, Common Core reasoning prompts, and NGSS-style science investigations per subject.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {(
                        [
                          { id: 'math', label: 'Math & Logic', desc: 'Singapore CPA & reasoning' },
                          { id: 'english', label: 'English', desc: 'Evidence & explanation prompts' },
                          { id: 'evs', label: 'Science & EVS', desc: 'Investigation questions' },
                        ] as Array<{ id: CoreSubjectId; label: string; desc: string }>
                      ).map((item) => {
                        const enabled = state.enrichmentEnabled?.[item.id] ?? true;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              onUpdateState((prev) => ({
                                ...prev,
                                enrichmentEnabled: {
                                  math: prev.enrichmentEnabled?.math ?? true,
                                  english: prev.enrichmentEnabled?.english ?? true,
                                  evs: prev.enrichmentEnabled?.evs ?? true,
                                  [item.id]: !enabled,
                                },
                              }))
                            }
                            className={`text-left p-3.5 rounded-xl border transition-colors ${
                              enabled
                                ? 'bg-violet-50 border-violet-300 text-violet-950'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-bold">{item.label}</span>
                              <span className="text-xs font-bold">
                                {enabled ? 'On' : 'Off'}
                              </span>
                            </div>
                            <p className="text-xs opacity-80 mt-0.5">{item.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Shared Question Bank DB & Gemini Key Usage */}
                  <div className="md:col-span-2 pt-5 border-t border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 max-w-2xl">
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                          <Database className="w-4 h-4 text-sky-600" />
                          Shared Question Bank &amp; Gemini Usage
                        </h3>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          For security, students never paste API keys into the browser. All AI calls use the app host’s shared server-side Gemini key with a fair <strong>40 requests/day per student account</strong> cap. Whenever any student answers a fresh AI question correctly, it is automatically saved into the shared database so every friend reuses it instantly with <strong>zero extra Gemini calls</strong>.
                        </p>
                      </div>
                      {user && onRefreshSharedBank && (
                        <button
                          type="button"
                          onClick={onRefreshSharedBank}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Refresh DB
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center tabular-nums">
                      <div className="p-3 rounded-xl bg-sky-50 border border-sky-200">
                        <p className="text-lg font-extrabold text-sky-900">{sharedBankCount.total}</p>
                        <p className="text-[11px] font-semibold text-sky-700">Reusable Total</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-lg font-extrabold text-slate-900">{sharedBankCount.math}</p>
                        <p className="text-[11px] font-semibold text-slate-600">Math</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-lg font-extrabold text-slate-900">{sharedBankCount.english}</p>
                        <p className="text-[11px] font-semibold text-slate-600">English</p>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <p className="text-lg font-extrabold text-slate-900">{sharedBankCount.evs}</p>
                        <p className="text-[11px] font-semibold text-slate-600">Science</p>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-500">
                      Want completely separate Gemini billing for another family? They can remix/deploy their own copy with their own server-side <code className="font-mono">GEMINI_API_KEY</code> secret.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

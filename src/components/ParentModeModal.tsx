import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  FileText,
  Lock,
  Play,
  RotateCcw,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import type { AppState, CoreSubjectId } from '../types';
import { scanWorksheetToQuiz } from '../services/studyApi';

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
  onClose: () => void;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  onStartCustomQuiz: () => void;
  onPracticeTopic: (subject: CoreSubjectId, topic: string) => void;
}

export default function ParentModeModal({
  state,
  geminiAvailable,
  onClose,
  onUpdateState,
  onStartCustomQuiz,
  onPracticeTopic,
}: ParentModeModalProps) {
  const [unlocked, setUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'scanner' | 'pin'>('dashboard');

  // Scanner state
  const [quizTitle, setQuizTitle] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [selectedImage, setSelectedImage] = useState<CompressedImage | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanSuccess, setScanSuccess] = useState('');

  // Inline reset confirm (avoids window.confirm)
  const [confirmingReset, setConfirmingReset] = useState(false);

  // PIN change state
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
      onUpdateState((prev) => ({
        ...prev,
        customQuiz: quiz,
      }));
      setScanSuccess(`Created "${quiz.title}" with ${quiz.questions.length} adaptive questions.`);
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
    onUpdateState((prev) => ({ ...prev, parentPin: newPin }));
    setNewPin('');
    setConfirmPin('');
    setPinSavedMsg('Parent PIN updated.');
  };

  const topicEntries = Object.entries(state.topicStats).map(([topic, stat]) => {
    const accuracy = stat.attempts > 0 ? Math.round((stat.correct / stat.attempts) * 100) : 0;
    return { topic, ...stat, accuracy };
  });
  const masteredTopics = topicEntries
    .filter((t) => t.attempts >= 2 && t.accuracy >= 80)
    .sort((a, b) => b.accuracy - a.accuracy);
  const practiceTopics = topicEntries
    .filter((t) => t.attempts < 2 || t.accuracy < 80)
    .sort((a, b) => a.accuracy - b.accuracy);
  const overallAccuracy =
    state.totalAnswered > 0 ? Math.round((state.totalCorrect / state.totalAnswered) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden animate-settle">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2.5">
            {unlocked ? (
              <Unlock className="w-4 h-4 text-emerald-600" />
            ) : (
              <Lock className="w-4 h-4 text-slate-600" />
            )}
            <h2 className="text-lg font-bold text-slate-900">Parent Mode</h2>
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
              Default PIN is 1234. You can change it inside Parent Mode.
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
            <div className="flex items-center gap-1 px-6 pt-3 border-b border-slate-200 bg-white">
              {(
                [
                  { id: 'dashboard', label: 'Mastery Dashboard', icon: BarChart3 },
                  { id: 'scanner', label: 'Worksheet Scanner', icon: Upload },
                  { id: 'pin', label: 'PIN Settings', icon: Lock },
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

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {activeTab === 'dashboard' && (
                <>
                  {/* Summary Metrics */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-200">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Total XP</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {state.xp}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Overall Accuracy</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {overallAccuracy}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Questions Solved</p>
                      <p className="text-2xl font-bold text-slate-900 tabular-nums mt-0.5">
                        {state.totalCorrect} / {state.totalAnswered}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Adaptive Levels</p>
                      <p className="text-sm font-bold text-slate-900 tabular-nums mt-2">
                        Math L{state.difficultyBySubject.math} · Eng L
                        {state.difficultyBySubject.english} · Sci L{state.difficultyBySubject.evs}
                      </p>
                    </div>
                  </div>

                  {/* Two-Column Topic Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-emerald-800 mb-3">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        Topics Mastered ({masteredTopics.length})
                      </div>
                      {masteredTopics.length === 0 ? (
                        <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                          Topics with at least 80% accuracy across 2 or more questions appear here.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 border-t border-slate-200">
                          {masteredTopics.map((t) => (
                            <div
                              key={t.topic}
                              className="flex items-center justify-between py-3 gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{t.topic}</p>
                                <p className="text-xs text-slate-500 capitalize">
                                  {t.subject === 'evs' ? 'Science & EVS' : t.subject}
                                </p>
                              </div>
                              <span className="text-sm font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                {t.accuracy}% ({t.correct}/{t.attempts})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center gap-2 text-sm font-bold text-amber-800 mb-3">
                        <AlertCircle className="w-4 h-4 text-amber-600" />
                        Topics Needing Practice ({practiceTopics.length})
                      </div>
                      {practiceTopics.length === 0 ? (
                        <p className="text-sm text-slate-500 py-4 border-t border-slate-100">
                          Topics below 80% accuracy will appear here for focused revision.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 border-t border-slate-200">
                          {practiceTopics.map((t) => (
                            <div
                              key={t.topic}
                              className="flex items-center justify-between py-3 gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-slate-900">{t.topic}</p>
                                <p className="text-xs text-slate-500 tabular-nums">
                                  {t.accuracy}% ({t.correct}/{t.attempts})
                                </p>
                              </div>
                              {t.subject !== 'custom' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onPracticeTopic(t.subject as CoreSubjectId, t.topic);
                                    onClose();
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                                >
                                  Practice
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reset Progress */}
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      All accuracy history and arcade best scores are stored locally on this laptop.
                    </p>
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
                        <span className="text-xs font-semibold text-slate-700">
                          Clear all XP and topic history?
                        </span>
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
                              topicStats: {},
                              difficultyBySubject: { math: 1, english: 1, evs: 1, custom: 1 },
                            }));
                            setConfirmingReset(false);
                          }}
                          className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          Confirm Reset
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

              {activeTab === 'scanner' && (
                <div className="space-y-5">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Turn a textbook page or worksheet into a 10-question quiz
                    </h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Upload a photo or paste chapter text below. BrainSpark will generate 3 Warm-Up, 4 Explorer, and 3 Champion questions for Grade 4.
                    </p>
                    {!geminiAvailable && (
                      <p className="mt-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        Note: The server Gemini API key is not configured yet, so scanning is currently unavailable.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="worksheet-title"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Quiz title
                    </label>
                    <input
                      id="worksheet-title"
                      type="text"
                      value={quizTitle}
                      onChange={(e) => setQuizTitle(e.target.value)}
                      placeholder="e.g., Chapter 6: Fractions and Decimals"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                    <label className="flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50 cursor-pointer transition-colors text-center">
                      <Upload className="w-7 h-7 text-blue-600 mb-2" />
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
                          className="mt-3 max-h-36 rounded-lg border border-slate-200 object-contain"
                        />
                      )}
                    </label>

                    <div className="flex flex-col">
                      <label
                        htmlFor="worksheet-text"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Or paste chapter / worksheet text
                      </label>
                      <textarea
                        id="worksheet-text"
                        rows={7}
                        value={pastedText}
                        onChange={(e) => setPastedText(e.target.value)}
                        placeholder="Paste textbook paragraphs, vocabulary lists, or math word problems..."
                        className="flex-1 w-full p-3.5 rounded-xl border border-slate-300 text-sm focus:border-blue-600 focus:outline-none resize-none"
                      />
                    </div>
                  </div>

                  {scanError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium"
                    >
                      {scanError}
                    </div>
                  )}

                  {scanSuccess && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-medium">
                      {scanSuccess}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <button
                      type="button"
                      disabled={isGenerating || !geminiAvailable}
                      onClick={handleGenerateQuiz}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                    >
                      {isGenerating ? 'Generating 10 questions...' : 'Generate 10-Question Quiz'}
                    </button>

                    {state.customQuiz && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onStartCustomQuiz();
                            onClose();
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors whitespace-nowrap"
                        >
                          <Play className="w-4 h-4" />
                          Start “{state.customQuiz.title}”
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateState((prev) => ({
                              ...prev,
                              customQuiz: null,
                            }))
                          }
                          aria-label="Delete saved custom quiz"
                          title="Delete saved worksheet quiz"
                          className="p-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'pin' && (
                <form onSubmit={handleChangePin} className="max-w-sm space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Change Parent PIN</h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Protect the mastery dashboard and worksheet scanner with your own 4-digit code.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="new-pin"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      New 4-digit PIN
                    </label>
                    <input
                      id="new-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                      className="keycap w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-pin"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Confirm new PIN
                    </label>
                    <input
                      id="confirm-pin"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                      className="keycap w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-base tracking-[0.35em] focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  {pinSaveErr && (
                    <p className="text-xs font-semibold text-rose-700">{pinSaveErr}</p>
                  )}
                  {pinSavedMsg && (
                    <p className="text-xs font-semibold text-emerald-700">{pinSavedMsg}</p>
                  )}

                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-colors"
                  >
                    Save PIN
                  </button>
                </form>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

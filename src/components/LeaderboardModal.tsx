import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Flame,
  Gamepad2,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Target,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { AppState, LeaderboardAvatarId, LeaderboardEntry } from '../types';
import { buildSafeNickname, fetchLeaderboardEntries } from '../lib/firebase';

const AVATAR_OPTIONS: Array<{
  id: LeaderboardAvatarId;
  label: string;
  bg: string;
  border: string;
  body: string;
}> = [
  { id: 'sparky_gold', label: 'Gold', bg: 'bg-amber-50', border: 'border-amber-300', body: '#f5b935' },
  { id: 'sparky_sky', label: 'Sky', bg: 'bg-sky-50', border: 'border-sky-300', body: '#38bdf8' },
  { id: 'sparky_mint', label: 'Mint', bg: 'bg-emerald-50', border: 'border-emerald-300', body: '#34d399' },
  { id: 'sparky_coral', label: 'Coral', bg: 'bg-rose-50', border: 'border-rose-300', body: '#fb7185' },
  { id: 'sparky_violet', label: 'Violet', bg: 'bg-violet-50', border: 'border-violet-300', body: '#a78bfa' },
  { id: 'sparky_amber', label: 'Sunset', bg: 'bg-orange-50', border: 'border-orange-300', body: '#fb923c' },
];

type SortMetric = 'xp' | 'mastered' | 'streak' | 'arcade' | 'accuracy';

function MiniBotBadge({ avatarId, sizeClass = 'w-9 h-9' }: { avatarId: LeaderboardAvatarId; sizeClass?: string }) {
  const meta = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];
  return (
    <div
      className={`${sizeClass} rounded-xl border ${meta.bg} ${meta.border} flex items-center justify-center shrink-0`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="w-full h-full p-0.5">
        <line x1="20" y1="9" x2="20" y2="4" stroke="#475569" strokeWidth="2" strokeLinecap="round" />
        <circle cx="20" cy="3.5" r="2.2" fill="#0ea5e9" />
        <rect x="8" y="23" width="24" height="13" rx="4" fill={meta.body} stroke="#1e293b" strokeWidth="1.6" />
        <rect x="13" y="27" width="14" height="5" rx="1.6" fill="#0f172a" />
        <rect x="15" y="28.3" width="3" height="2.4" rx="0.6" fill="#facc15" />
        <rect x="19" y="28.3" width="3" height="2.4" rx="0.6" fill="#38bdf8" />
        <rect x="23" y="28.3" width="2" height="2.4" rx="0.6" fill="#34d399" />
        <rect x="6" y="10" width="13" height="12" rx="4.5" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.6" />
        <rect x="8" y="12" width="9" height="8" rx="3" fill="#0f293a" />
        <circle cx="12.5" cy="16" r="2.2" fill="#7dd3fc" />
        <rect x="21" y="10" width="13" height="12" rx="4.5" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.6" />
        <rect x="23" y="12" width="9" height="8" rx="3" fill="#0f293a" />
        <circle cx="27.5" cy="16" r="2.2" fill="#7dd3fc" />
      </svg>
    </div>
  );
}

interface LeaderboardModalProps {
  user: User | null;
  appState: AppState;
  hasImportableGuestXp: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveProfile: (prefs: {
    nickname: string;
    avatarId: LeaderboardAvatarId;
    visible: boolean;
  }) => void;
  onImportGuestProgress?: () => void;
  onClose: () => void;
}

export default function LeaderboardModal({
  user,
  appState,
  hasImportableGuestXp,
  onSignIn,
  onSignOut,
  onSaveProfile,
  onImportGuestProgress,
  onClose,
}: LeaderboardModalProps) {
  const [sortBy, setSortBy] = useState<SortMetric>('xp');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [nickname, setNickname] = useState(() =>
    buildSafeNickname(appState.studentNickname, user?.displayName)
  );
  const [avatarId, setAvatarId] = useState<LeaderboardAvatarId>(
    appState.leaderboardAvatarId ?? 'sparky_gold'
  );
  const [visible, setVisible] = useState<boolean>(appState.leaderboardVisible !== false);
  const [savedToast, setSavedToast] = useState(false);

  useEffect(() => {
    setNickname(buildSafeNickname(appState.studentNickname, user?.displayName));
    setAvatarId(appState.leaderboardAvatarId ?? 'sparky_gold');
    setVisible(appState.leaderboardVisible !== false);
  }, [appState.leaderboardAvatarId, appState.leaderboardVisible, appState.studentNickname, user?.displayName]);

  const loadBoard = async (force = false) => {
    if (!user) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const list = await fetchLeaderboardEntries(force);
      setEntries(list);
    } catch {
      setErrorMsg('Could not load friends right now. Try Refresh in a moment.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadBoard(false);
    } else {
      setEntries([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const sortedEntries = useMemo(() => {
    const getAcc = (e: LeaderboardEntry) =>
      e.totalAnswered > 0 ? Math.round((e.totalCorrect / e.totalAnswered) * 100) : 0;

    return [...entries].sort((a, b) => {
      if (sortBy === 'mastered') return b.masteredSkills - a.masteredSkills || b.xp - a.xp;
      if (sortBy === 'streak') return b.dayStreak - a.dayStreak || b.xp - a.xp;
      if (sortBy === 'arcade') return b.bestArcadeScore - a.bestArcadeScore || b.xp - a.xp;
      if (sortBy === 'accuracy') return getAcc(b) - getAcc(a) || b.totalCorrect - a.totalCorrect;
      return b.xp - a.xp;
    });
  }, [entries, sortBy]);

  const handleSave = () => {
    const cleanName = buildSafeNickname(nickname, user?.displayName);
    setNickname(cleanName);
    onSaveProfile({ nickname: cleanName, avatarId, visible });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
    if (user) {
      window.setTimeout(() => {
        loadBoard(true);
      }, 2200);
    }
  };

  const handleSwitchOrSignIn = async () => {
    setAuthBusy(true);
    setErrorMsg('');
    try {
      await onSignIn();
    } catch {
      setErrorMsg('Sign-in popup was closed or blocked. Please allow popups and try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutClick = async () => {
    setAuthBusy(true);
    try {
      await onSignOut();
    } finally {
      setAuthBusy(false);
    }
  };

  const myMastered = Object.values(appState.skillMastery).filter((s) => s.smartScore >= 80).length;
  const myAccuracy =
    appState.totalAnswered > 0
      ? Math.round((appState.totalCorrect / appState.totalAnswered) * 100)
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Friends Leaderboard and Student Accounts"
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-settle">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-amber-50 via-white to-sky-50 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-amber-600" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                Friends Leaderboard
              </h2>
              <p className="text-xs text-slate-600 truncate">
                Each student signs in with Gmail to track their own score and compete!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-5">
          {/* Student Account Banner */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <MiniBotBadge avatarId={avatarId} sizeClass="w-12 h-12" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {user ? nickname : 'Guest Mode (This Device Only)'}
                </p>
                <p className="text-xs text-slate-600 truncate">
                  {user
                    ? `Signed in privately as ${user.email || 'Google account'}`
                    : 'Sign in with Gmail so your progress follows you everywhere.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSwitchOrSignIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                {user ? 'Switch Gmail' : 'Sign in with Gmail'}
              </button>
              {user && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSignOutClick}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              )}
            </div>
          </div>

          {/* Optional one-click import if brand-new Gmail account while Guest has saved XP */}
          {user && hasImportableGuestXp > 0 && appState.totalAnswered === 0 && onImportGuestProgress && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-amber-950 font-medium">
                Found <strong>{hasImportableGuestXp} XP</strong> saved in Guest Mode on this laptop. Move it into <strong>{nickname}</strong>’s account?
              </p>
              <button
                type="button"
                onClick={onImportGuestProgress}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                Import Guest Progress
              </button>
            </div>
          )}

          {/* Profile Customization (strictly nickname + robot color, NO email shared!) */}
          {user && (
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  My Leaderboard Card
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Email stays private
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <label className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Nickname (friends see this)</span>
                  <input
                    type="text"
                    value={nickname}
                    maxLength={24}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="e.g., Aadvik"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:bg-white focus:border-blue-500 text-xs font-semibold text-slate-900 focus:outline-none"
                  />
                </label>

                <div className="space-y-1">
                  <span className="text-xs font-semibold text-slate-700 block">Robot Badge</span>
                  <div className="flex items-center gap-1.5">
                    {AVATAR_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setAvatarId(opt.id)}
                        title={opt.label}
                        aria-label={`Choose ${opt.label} robot badge`}
                        className={`rounded-xl p-0.5 border-2 transition-all ${
                          avatarId === opt.id ? 'border-blue-600 scale-105' : 'border-transparent hover:border-slate-300'
                        }`}
                      >
                        <MiniBotBadge avatarId={opt.id} sizeClass="w-8 h-8" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={visible}
                    onChange={(e) => setVisible(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 accent-blue-600"
                  />
                  Show me on the Friends Leaderboard
                </label>

                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {savedToast ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Saved!
                    </>
                  ) : (
                    'Save Card'
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Standings */}
          {!user ? (
            <div className="p-6 rounded-2xl bg-sky-50/70 border border-sky-200 text-center space-y-2">
              <Users className="w-9 h-9 text-sky-600 mx-auto" />
              <p className="font-display text-base font-bold text-slate-900">
                Sign in with Gmail to compete with friends!
              </p>
              <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                You currently have <strong>{appState.xp} XP</strong>, <strong>{myMastered} mastered skills</strong>, and <strong>{myAccuracy}% accuracy</strong> locally. Sign in with Gmail to save your progress in the cloud and see how you rank against friends.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'xp', label: 'XP', icon: Trophy },
                      { id: 'mastered', label: 'Mastered', icon: Target },
                      { id: 'streak', label: 'Streak', icon: Flame },
                      { id: 'arcade', label: 'Arcade', icon: Gamepad2 },
                      { id: 'accuracy', label: 'Accuracy', icon: Check },
                    ] as const
                  ).map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSortBy(t.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                          sortBy === t.id
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 hover:border-slate-400 text-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => loadBoard(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-45"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {errorMsg && (
                <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {errorMsg}
                </p>
              )}

              {loading && sortedEntries.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 font-medium">
                  Loading friends leaderboard...
                </div>
              ) : sortedEntries.length === 0 ? (
                <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-900">You’ll be the first on the board!</p>
                  <p className="text-xs text-slate-600">
                    Answer a question or tap <strong>Save Card</strong> above, and invite friends to sign in with their Gmail on BrainSpark.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sortedEntries.map((entry, idx) => {
                    const isMe = entry.ownerId === user.uid;
                    const rank = idx + 1;
                    const acc =
                      entry.totalAnswered > 0
                        ? Math.round((entry.totalCorrect / entry.totalAnswered) * 100)
                        : 0;
                    const rankClass =
                      rank === 1
                        ? 'bg-amber-400 text-amber-950'
                        : rank === 2
                          ? 'bg-slate-300 text-slate-900'
                          : rank === 3
                            ? 'bg-orange-300 text-orange-950'
                            : 'bg-slate-100 text-slate-700';

                    const primaryStat =
                      sortBy === 'mastered'
                        ? `${entry.masteredSkills} mastered`
                        : sortBy === 'streak'
                          ? `${entry.dayStreak} day${entry.dayStreak === 1 ? '' : 's'}`
                          : sortBy === 'arcade'
                            ? `${entry.bestArcadeScore} pts`
                            : sortBy === 'accuracy'
                              ? `${acc}%`
                              : `${entry.xp} XP`;

                    return (
                      <div
                        key={entry.ownerId}
                        className={`p-3 rounded-xl border flex items-center gap-3 tabular-nums ${
                          isMe
                            ? 'bg-sky-50 border-sky-300 ring-1 ring-sky-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg text-xs font-extrabold flex items-center justify-center shrink-0 ${rankClass}`}
                        >
                          #{rank}
                        </span>
                        <MiniBotBadge avatarId={entry.avatarId} sizeClass="w-9 h-9" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                            {entry.displayName}
                            {isMe && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-sky-600 text-white">
                                You
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-600 truncate">
                            {entry.xp} XP · {entry.masteredSkills} mastered · {acc}% accuracy
                          </p>
                        </div>
                        <span className="text-sm font-extrabold text-slate-900 whitespace-nowrap shrink-0">
                          {primaryStat}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

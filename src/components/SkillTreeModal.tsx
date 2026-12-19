import { CheckCircle2, Play, Sparkles, X } from 'lucide-react';
import type { CoreSubjectId, SkillMastery } from '../types';
import { SKILL_TREE, SUBJECTS } from '../data/questionBank';

interface SkillTreeModalProps {
  activeSubject: CoreSubjectId;
  activeSkillId: string | null;
  skillMastery: Record<string, SkillMastery>;
  onSelectSkill: (subject: CoreSubjectId, skillId: string | null, topicName: string) => void;
  onClose: () => void;
}

export default function SkillTreeModal({
  activeSubject,
  activeSkillId,
  skillMastery,
  onSelectSkill,
  onClose,
}: SkillTreeModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[86vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden animate-settle">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Grade 4 Skill Tree</h2>
            <p className="text-xs text-slate-500">
              SmartScore reaches Proficient at 80 and Mastered at 100.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Skill Tree"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-7">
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
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Loader2, Search, Volume2, X } from 'lucide-react';
import { HSK3_LESSONS } from '../data';
import { Lesson } from '../data/types';
import { VoiceGender } from '../utils/speakerGender';
import { speakChinese } from '../utils/speech';

interface GrammarExplorerViewProps {
  lesson: Lesson;
  onSelectLesson: (lessonId: number) => void;
  voiceGender: VoiceGender;
  speechRate: number;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onChangeSpeechRate: (rate: number) => void;
  onTtsError: (msg: string) => void;
}

export const GrammarExplorerView: React.FC<GrammarExplorerViewProps> = ({
  lesson,
  onSelectLesson,
  voiceGender,
  speechRate,
  onChangeVoiceGender,
  onChangeSpeechRate,
  onTtsError,
}) => {
  const [scope, setScope] = useState<'lesson' | 'all'>('lesson');
  const [showPinyin, setShowPinyin] = useState(true);
  const [query, setQuery] = useState('');
  const [loadingExKey, setLoadingExKey] = useState<string | null>(null);

  const items = useMemo(() => {
    if (scope === 'lesson') {
      return lesson.grammar.map((g, idx) => ({
        ...g,
        lessonId: lesson.id,
        lessonTitle: lesson.titleCn,
        orderNum: idx + 1,
      }));
    }
    const q = query.trim().toLowerCase();
    return HSK3_LESSONS.flatMap((l) =>
      l.grammar.map((g, idx) => ({
        ...g,
        lessonId: l.id,
        lessonTitle: l.titleCn,
        orderNum: idx + 1,
      }))
    ).filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.formula.toLowerCase().includes(q) ||
        item.explanationCn.includes(q) ||
        item.explanationEn.toLowerCase().includes(q)
      );
    });
  }, [scope, lesson, query]);

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setScope('lesson')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'lesson'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                第 {lesson.id} 课 Lesson {lesson.id} ({lesson.grammar.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全册语法索引 All Grammar
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowPinyin((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPinyin
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              例句拼音 Pinyin
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {scope === 'all' && (
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索语法或英文 / Search (e.g. 把, compare)..."
                  className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C83E31]/25 focus:border-[#C83E31]"
                />
              </div>
            )}

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeVoiceGender('female')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceGender === 'female'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                女声 Female
              </button>
              <button
                type="button"
                onClick={() => onChangeVoiceGender('male')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceGender === 'male'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                男声 Male
              </button>
            </div>

            <button
              type="button"
              onClick={() => onChangeSpeechRate(speechRate < 0.9 ? 1.0 : 0.8)}
              className="px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {speechRate < 0.9 ? '0.8× 慢速 Slow' : '1.0× 标准 Normal'}
            </button>
          </div>
      </div>

      {/* Grammar Cards */}
      <div className="space-y-6">
        {items.map((g) => (
          <article
            key={g.id}
            className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono tabular-nums font-medium text-[#C83E31]">
                    第 {g.lessonId} 课 · L{g.lessonId} Grammar {String(g.orderNum).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{g.lessonTitle}</span>
                </div>
                <h2 className="text-xl font-semibold text-slate-900">{g.title}</h2>
              </div>

              {scope === 'all' && g.lessonId !== lesson.id && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectLesson(g.lessonId);
                    setScope('lesson');
                  }}
                  className="text-xs font-medium text-[#C83E31] hover:underline whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                >
                  前往第 {g.lessonId} 课学习 · Go to Lesson {g.lessonId} →
                </button>
              )}
            </div>

            <div className="space-y-3">
              <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                <p className="text-xs text-slate-500 mb-1">句型结构公式 · Sentence Formula</p>
                <p className="font-mono text-sm sm:text-base font-medium text-slate-900">
                  {g.formula}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {g.slots.map((slot, idx) => (
                  <React.Fragment key={idx}>
                    <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 font-medium">
                      {slot}
                    </div>
                    {idx < g.slots.length - 1 && (
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm leading-relaxed">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">中文解析 · Chinese Explanation</p>
                <p className="text-slate-800">{g.explanationCn}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Grammar Note</p>
                <p className="text-slate-600">{g.explanationEn}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-500">课文与典型例句 · Key Examples</p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                {g.examples.map((ex, idx) => {
                  const exKey = `${g.id}-${idx}`;
                  const isLoading = loadingExKey === exKey;
                  return (
                    <div
                      key={idx}
                      className="px-4 py-3.5 bg-white flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="font-serif-sc text-base sm:text-lg text-slate-900">{ex.cn}</p>
                        {showPinyin && (
                          <p className="text-xs font-mono text-slate-500">{ex.pinyin}</p>
                        )}
                        <p className="text-xs text-slate-600">{ex.en}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void speakChinese(ex.cn, {
                            gender: voiceGender,
                            rate: speechRate,
                            isWord: false,
                            onLoading: () => setLoadingExKey(exKey),
                            onStart: () => setLoadingExKey(null),
                            onEnd: () => setLoadingExKey(null),
                            onError: (msg) => {
                              setLoadingExKey(null);
                              onTtsError(msg);
                            },
                          })
                        }
                        aria-label={`朗读例句 ${ex.cn}`}
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-[#C83E31] hover:border-slate-300 shrink-0 cursor-pointer"
                      >
                        {isLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70 space-y-3">
              <p className="text-xs font-semibold text-slate-700">
                常见偏误与正误对比 · Common Mistake vs. Correct Usage
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C83E31]">
                    <X className="w-3.5 h-3.5" />
                    <span>常见误句 · Incorrect</span>
                  </div>
                  <p className="font-serif-sc text-sm text-slate-700 line-through decoration-[#C83E31]/60">
                    {g.commonMistake.wrong}
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
                    <Check className="w-3.5 h-3.5" />
                    <span>正确表达 · Correct</span>
                  </div>
                  <p className="font-serif-sc text-sm font-medium text-slate-900">
                    {g.commonMistake.right}
                  </p>
                </div>
              </div>
              <div className="text-xs text-slate-600 space-y-0.5">
                <p>{g.commonMistake.noteCn}</p>
                <p className="text-slate-500">{g.commonMistake.noteEn}</p>
              </div>
            </div>
          </article>
        ))}

        {items.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-1">
            <p className="text-sm text-slate-600">没有找到匹配的语法点。</p>
            <p className="text-xs text-slate-400">No matching grammar points found.</p>
          </div>
        )}
      </div>
    </div>
  );
};

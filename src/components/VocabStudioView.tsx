import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
  Volume2,
} from 'lucide-react';
import { ALL_HSK3_VOCAB } from '../data';
import { Lesson, VocabItem } from '../data/types';
import { VoiceGender } from '../utils/speakerGender';
import { speakChinese } from '../utils/speech';

interface VocabStudioViewProps {
  lesson: Lesson;
  masteredWordIds: string[];
  bookmarkedWordIds: string[];
  onToggleMastered: (wordId: string) => void;
  onToggleBookmark: (wordId: string) => void;
  voiceGender: VoiceGender;
  speechRate: number;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onChangeSpeechRate: (rate: number) => void;
  onTtsError: (msg: string) => void;
}

export const VocabStudioView: React.FC<VocabStudioViewProps> = ({
  lesson,
  masteredWordIds,
  bookmarkedWordIds,
  onToggleMastered,
  onToggleBookmark,
  voiceGender,
  speechRate,
  onChangeVoiceGender,
  onChangeSpeechRate,
  onTtsError,
}) => {
  const [mode, setMode] = useState<'list' | 'flashcard'>('list');
  const [scope, setScope] = useState<'lesson' | 'all'>('lesson');
  const [filter, setFilter] = useState<'all' | 'unmastered' | 'mastered' | 'bookmarked'>('all');
  const [search, setSearch] = useState('');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [loadingAudioKey, setLoadingAudioKey] = useState<string | null>(null);

  const baseList: Array<VocabItem & { lessonId?: number }> = useMemo(() => {
    return scope === 'lesson' ? lesson.vocabulary : ALL_HSK3_VOCAB;
  }, [scope, lesson.vocabulary]);

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseList.filter((item) => {
      if (filter === 'unmastered' && masteredWordIds.includes(item.id)) return false;
      if (filter === 'mastered' && !masteredWordIds.includes(item.id)) return false;
      if (filter === 'bookmarked' && !bookmarkedWordIds.includes(item.id)) return false;
      if (!q) return true;
      return (
        item.hanzi.includes(q) ||
        item.pinyin.toLowerCase().includes(q) ||
        item.meaningCn.includes(q) ||
        item.meaningEn.toLowerCase().includes(q)
      );
    });
  }, [baseList, filter, search, masteredWordIds, bookmarkedWordIds]);

  useEffect(() => {
    setCardIndex(0);
    setFlipped(false);
  }, [lesson.id, scope, filter]);

  const safeCardIndex =
    filteredList.length > 0 ? Math.min(cardIndex, filteredList.length - 1) : 0;
  const activeCard = filteredList[safeCardIndex];

  function playAudio(text: string, key: string, isWord: boolean) {
    void speakChinese(text, {
      gender: voiceGender,
      rate: speechRate,
      isWord,
      onLoading: () => setLoadingAudioKey(key),
      onStart: () => setLoadingAudioKey(null),
      onEnd: () => setLoadingAudioKey(null),
      onError: (msg) => {
        setLoadingAudioKey(null);
        onTtsError(msg);
      },
    });
  }

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            {/* Mode Switch */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setMode('list')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'list'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                生词表 List
              </button>
              <button
                type="button"
                onClick={() => setMode('flashcard')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mode === 'flashcard'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                闪卡记忆 Flashcards
              </button>
            </div>

            {/* Scope Switch */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setScope('lesson')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'lesson'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                第 {lesson.id} 课 Lesson {lesson.id} ({lesson.vocabulary.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                全书总词表 All ({ALL_HSK3_VOCAB.length})
              </button>
            </div>
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="筛选汉字、拼音或英文 / Search Hanzi, Pinyin, EN..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C83E31]/25 focus:border-[#C83E31]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(
              [
                ['all', '全部 All'],
                ['unmastered', '未掌握 To Learn'],
                ['mastered', '已掌握 Mastered'],
                ['bookmarked', '已收藏 Saved'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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

            <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
              {filteredList.length} 词 words
            </span>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredList.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
          <div className="space-y-1">
            <p className="text-sm text-slate-700">当前筛选条件下没有匹配的生词。</p>
            <p className="text-xs text-slate-500">No matching vocabulary words for the current filter.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearch('');
            }}
            className="px-4 py-2 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            重置筛选条件 · Reset Filters
          </button>
        </div>
      )}

      {/* List View */}
      {mode === 'list' && filteredList.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filteredList.map((item) => {
            const isMastered = masteredWordIds.includes(item.id);
            const isBookmarked = bookmarkedWordIds.includes(item.id);
            const wordLoading = loadingAudioKey === `word-${item.id}`;
            const exampleLoading = loadingAudioKey === `ex-${item.id}`;

            return (
              <div
                key={item.id}
                className="p-5 hover:bg-slate-50/70 transition-colors grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
              >
                <div className="lg:col-span-4 flex items-center gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => playAudio(item.hanzi, `word-${item.id}`, true)}
                    aria-label={`朗读 ${item.hanzi}`}
                    className="p-2.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-[#C83E31] hover:border-slate-300 transition-colors shrink-0 cursor-pointer"
                  >
                    {wordLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <span className="font-serif-sc text-xl font-semibold text-slate-900">
                        {item.hanzi}
                      </span>
                      <span className="text-sm font-mono text-[#C83E31]">{item.pinyin}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                      <span>{item.pos}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.lessonId ? `L${item.lessonId} · ` : ''}课文 Text {item.textRef}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-3 space-y-0.5">
                  <p className="text-sm font-medium text-slate-900">{item.meaningCn}</p>
                  <p className="text-xs text-slate-600">{item.meaningEn}</p>
                </div>

                <div className="lg:col-span-4 space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-serif-sc text-sm text-slate-800 truncate">
                      {item.example.cn}
                    </p>
                    <button
                      type="button"
                      onClick={() => playAudio(item.example.cn, `ex-${item.id}`, false)}
                      aria-label="朗读例句"
                      className="text-slate-400 hover:text-[#C83E31] shrink-0 cursor-pointer"
                    >
                      {exampleLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 truncate">{item.example.en}</p>
                </div>

                <div className="lg:col-span-1 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleBookmark(item.id)}
                    aria-label={isBookmarked ? '取消收藏' : '收藏生词'}
                    className={`p-2 rounded-lg transition-colors cursor-pointer ${
                      isBookmarked
                        ? 'text-[#C83E31] bg-[#C83E31]/10'
                        : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleMastered(item.id)}
                    aria-label={isMastered ? '取消掌握' : '标记掌握'}
                    className={`p-2 rounded-lg transition-colors cursor-pointer ${
                      isMastered
                        ? 'text-[#0F766E] bg-[#0F766E]/10'
                        : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Flashcard Mode */}
      {mode === 'flashcard' && activeCard && (
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
            <span>
              卡片 Card {safeCardIndex + 1} / {filteredList.length}
            </span>
            <span>点击卡片翻转查看释义 · Click card to flip</span>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => setFlipped((f) => !f)}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                setFlipped((f) => !f);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-8 sm:p-12 min-h-[300px] flex flex-col justify-between cursor-pointer select-none transition-transform duration-150 active:scale-[0.995]"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">
                {activeCard.pos} · 课文 Text {activeCard.textRef}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  playAudio(activeCard.hanzi, `card-${activeCard.id}`, true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:text-[#C83E31] hover:border-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {loadingAudioKey === `card-${activeCard.id}` ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
                <span>{voiceGender === 'male' ? '男声发音 Male' : '女声发音 Female'}</span>
              </button>
            </div>

            {!flipped ? (
              <div className="py-10 text-center space-y-3">
                <p className="font-serif-sc text-5xl sm:text-6xl font-semibold text-slate-900">
                  {activeCard.hanzi}
                </p>
                <p className="text-xs text-slate-400">
                  点击卡片查看拼音、释义与例句 · Click to reveal Pinyin, meaning &amp; example
                </p>
              </div>
            ) : (
              <div className="py-6 text-center space-y-4">
                <div>
                  <p className="font-serif-sc text-3xl font-semibold text-slate-900">
                    {activeCard.hanzi}
                  </p>
                  <p className="text-base font-mono text-[#C83E31] mt-1">{activeCard.pinyin}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-base font-medium text-slate-900">{activeCard.meaningCn}</p>
                  <p className="text-sm text-slate-600">{activeCard.meaningEn}</p>
                </div>
                <div className="pt-4 border-t border-slate-100 text-left max-w-md mx-auto space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-serif-sc text-sm text-slate-900">{activeCard.example.cn}</p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playAudio(activeCard.example.cn, `card-ex-${activeCard.id}`, false);
                      }}
                      aria-label="朗读例句"
                      className="text-slate-400 hover:text-[#C83E31] shrink-0 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs font-mono text-slate-500">{activeCard.example.pinyin}</p>
                  <p className="text-xs text-slate-600">{activeCard.example.en}</p>
                </div>
              </div>
            )}

            <div className="flex items-center justify-center text-xs text-slate-400 gap-1">
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{flipped ? '返回正面 · Front' : '显示答案 · Flip'}</span>
            </div>
          </div>

          {/* Flashcard Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIndex((i) => (i > 0 ? i - 1 : filteredList.length - 1));
                }}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>上一个 Prev</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false);
                  setCardIndex((i) => (i + 1) % filteredList.length);
                }}
                className="inline-flex items-center gap-1 px-4 py-2 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>下一个 Next</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleBookmark(activeCard.id)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  bookmarkedWordIds.includes(activeCard.id)
                    ? 'border-[#C83E31] bg-[#C83E31]/10 text-[#9A281E]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>{bookmarkedWordIds.includes(activeCard.id) ? '已收藏 Saved' : '收藏 Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleMastered(activeCard.id);
                  if (!masteredWordIds.includes(activeCard.id) && filteredList.length > 1) {
                    setFlipped(false);
                    setCardIndex((i) => (i + 1) % filteredList.length);
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  masteredWordIds.includes(activeCard.id)
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {masteredWordIds.includes(activeCard.id)
                    ? '已掌握 Mastered'
                    : '标记掌握并下一张 Master & Next'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

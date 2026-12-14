import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Play,
  RotateCcw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { HSK3_LESSONS } from '../data';
import { DrillQuestion, DrillType, Lesson } from '../data/types';
import {
  formatGenderLabel,
  resolveSpeakerGender,
  VoiceGender,
} from '../utils/speakerGender';
import { prefetchChinese, speakChinese, stopSpeech } from '../utils/speech';

interface PracticeDrillsViewProps {
  lesson: Lesson;
  bestScore?: number;
  onRecordScore: (lessonId: number, scorePct: number) => void;
  voiceGender: VoiceGender;
  dialogueAutoGender?: boolean;
  speechRate: number;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onChangeSpeechRate: (rate: number) => void;
  onTtsError: (msg: string) => void;
}

type TypeFilter = 'all' | 'dialogue_qa' | 'dialogue_tf' | 'fill' | 'order';

const TYPE_LABELS: Record<DrillType, string> = {
  dialogue_qa: '看对话回答问题 · Dialogue Q&A',
  dialogue_tf: '看对话判断正误 · True / False',
  fill: '选词填空 · Fill in the Blank',
  order: '连词成句 · Sentence Ordering',
  choice: '语法与句意选择 · Grammar & Meaning',
};

const FILTER_TABS: Array<{ key: TypeFilter; label: string }> = [
  { key: 'all', label: '全部题型 All' },
  { key: 'dialogue_qa', label: '看对话回答 Q&A' },
  { key: 'dialogue_tf', label: '看对话判断 T/F' },
  { key: 'fill', label: '选词填空 Fill-in' },
  { key: 'order', label: '连词成句 Order' },
];

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) % 9973;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 17 + 7) % 9973;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function shuffleTokens(tokens: string[], seedStr: string): string[] {
  const arr = deterministicShuffle(tokens, seedStr);
  if (arr.join('') === tokens.join('') && arr.length > 1) {
    [arr[0], arr[arr.length - 1]] = [arr[arr.length - 1], arr[0]];
  }
  return arr;
}

export const PracticeDrillsView: React.FC<PracticeDrillsViewProps> = ({
  lesson,
  bestScore,
  onRecordScore,
  voiceGender,
  dialogueAutoGender = true,
  speechRate,
  onChangeVoiceGender,
  onChangeSpeechRate,
  onTtsError,
}) => {
  const [mode, setMode] = useState<'lesson' | 'comprehensive'>('lesson');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sessionSeed, setSessionSeed] = useState(1);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [orderedIndices, setOrderedIndices] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [loadingAudioKey, setLoadingAudioKey] = useState<string | null>(null);
  const [showDialoguePinyin, setShowDialoguePinyin] = useState(false);
  const [playingLineIdx, setPlayingLineIdx] = useState<number | null>(null);
  const [isPlayingDialogue, setIsPlayingDialogue] = useState(false);

  const playDialogueRef = useRef(false);

  const typeCounts = useMemo(() => {
    const counts: Record<TypeFilter, number> = {
      all: lesson.drills.length,
      dialogue_qa: 0,
      dialogue_tf: 0,
      fill: 0,
      order: 0,
    };
    for (const q of lesson.drills) {
      if (q.type in counts) {
        counts[q.type as Exclude<TypeFilter, 'all'>] += 1;
      }
    }
    return counts;
  }, [lesson.drills]);

  const questions: DrillQuestion[] = useMemo(() => {
    if (mode === 'lesson') {
      if (typeFilter === 'all') return lesson.drills;
      return lesson.drills.filter((q) => q.type === typeFilter);
    }

    const allDrills = HSK3_LESSONS.flatMap((l) => l.drills);
    if (typeFilter !== 'all') {
      const filtered = allDrills.filter((q) => q.type === typeFilter);
      return deterministicShuffle(filtered, `comp-${typeFilter}-${sessionSeed}`).slice(0, 10);
    }

    const qaPool = deterministicShuffle(
      allDrills.filter((q) => q.type === 'dialogue_qa'),
      `qa-${sessionSeed}`
    ).slice(0, 3);
    const tfPool = deterministicShuffle(
      allDrills.filter((q) => q.type === 'dialogue_tf'),
      `tf-${sessionSeed}`
    ).slice(0, 3);
    const fillPool = deterministicShuffle(
      allDrills.filter((q) => q.type === 'fill'),
      `fill-${sessionSeed}`
    ).slice(0, 3);
    const orderPool = deterministicShuffle(
      allDrills.filter((q) => q.type === 'order'),
      `order-${sessionSeed}`
    ).slice(0, 3);

    return [...qaPool, ...tfPool, ...fillPool, ...orderPool];
  }, [mode, lesson, typeFilter, sessionSeed]);

  useEffect(() => {
    resetSession();
  }, [lesson.id, mode, typeFilter]);

  useEffect(() => {
    return () => {
      playDialogueRef.current = false;
      stopSpeech();
    };
  }, []);

  function stopAllAudio() {
    playDialogueRef.current = false;
    setIsPlayingDialogue(false);
    setPlayingLineIdx(null);
    setLoadingAudioKey(null);
    stopSpeech();
  }

  function resetSession() {
    stopAllAudio();
    setCurrentIdx(0);
    setSelectedOption('');
    setOrderedIndices([]);
    setSubmitted(false);
    setCorrectCount(0);
    setFinished(false);
  }

  const currentQuestion = questions[currentIdx];

  const dialogueContext = useMemo(() => {
    if (!currentQuestion || !currentQuestion.textRef) return null;
    const targetLessonId = currentQuestion.lessonId ?? lesson.id;
    const targetLesson =
      HSK3_LESSONS.find((l) => l.id === targetLessonId) ?? lesson;
    const text = targetLesson.texts.find((t) => t.index === currentQuestion.textRef);
    if (!text) return null;
    return {
      lessonId: targetLesson.id,
      text,
    };
  }, [currentQuestion, lesson]);

  const shuffledTokens = useMemo(() => {
    if (!currentQuestion || currentQuestion.type !== 'order' || !currentQuestion.tokens) {
      return [];
    }
    return shuffleTokens(
      currentQuestion.tokens,
      `${currentQuestion.id}-${sessionSeed}`
    );
  }, [currentQuestion, sessionSeed]);

  const userAnswer = useMemo(() => {
    if (!currentQuestion) return '';
    if (currentQuestion.type === 'order') {
      return orderedIndices.map((idx) => shuffledTokens[idx]).join('');
    }
    return selectedOption;
  }, [currentQuestion, orderedIndices, shuffledTokens, selectedOption]);

  const isCorrect = currentQuestion ? userAnswer === currentQuestion.answer : false;

  function handleSubmit() {
    if (!currentQuestion || submitted) return;
    if (!userAnswer) return;
    setSubmitted(true);
    if (isCorrect) {
      setCorrectCount((c) => c + 1);
    }
  }

  function handleNext() {
    stopAllAudio();
    if (currentIdx + 1 >= questions.length) {
      const finalScore = Math.round((correctCount / questions.length) * 100);
      if (mode === 'lesson' && typeFilter === 'all') {
        onRecordScore(lesson.id, finalScore);
      }
      setFinished(true);
      return;
    }
    setCurrentIdx((i) => i + 1);
    setSelectedOption('');
    setOrderedIndices([]);
    setSubmitted(false);
  }

  function getDialogueLineGender(speaker?: string): VoiceGender {
    if (!dialogueAutoGender || !dialogueContext) return voiceGender;
    return resolveSpeakerGender(speaker, voiceGender, {
      lessonId: dialogueContext.lessonId,
      textIndex: dialogueContext.text.index,
    });
  }

  function playText(text: string, key: string, genderOverride?: VoiceGender) {
    playDialogueRef.current = false;
    setIsPlayingDialogue(false);
    setPlayingLineIdx(null);

    void speakChinese(text, {
      gender: genderOverride ?? voiceGender,
      rate: speechRate,
      isWord: false,
      onLoading: () => setLoadingAudioKey(key),
      onStart: () => setLoadingAudioKey(null),
      onEnd: () => setLoadingAudioKey(null),
      onError: (msg) => {
        setLoadingAudioKey(null);
        onTtsError(msg);
      },
    });
  }

  function handlePlayDialogueAll() {
    if (!dialogueContext || dialogueContext.text.lines.length === 0) return;
    if (isPlayingDialogue) {
      stopAllAudio();
      return;
    }

    const lines = dialogueContext.text.lines;
    playDialogueRef.current = true;
    setIsPlayingDialogue(true);

    const playStep = (idx: number) => {
      if (!playDialogueRef.current || idx >= lines.length) {
        playDialogueRef.current = false;
        setIsPlayingDialogue(false);
        setPlayingLineIdx(null);
        setLoadingAudioKey(null);
        return;
      }

      const nextLine = lines[idx + 1];
      if (nextLine) {
        prefetchChinese(nextLine.cn, {
          gender: getDialogueLineGender(nextLine.speaker),
          isWord: false,
        });
      }

      const line = lines[idx];
      const lineGender = getDialogueLineGender(line.speaker);

      void speakChinese(line.cn, {
        gender: lineGender,
        rate: speechRate,
        isWord: false,
        onLoading: () => {
          if (playDialogueRef.current) setLoadingAudioKey(`line-${idx}`);
        },
        onStart: () => {
          if (playDialogueRef.current) {
            setLoadingAudioKey(null);
            setPlayingLineIdx(idx);
          }
        },
        onEnd: () => {
          if (playDialogueRef.current) {
            window.setTimeout(() => {
              if (playDialogueRef.current) {
                playStep(idx + 1);
              }
            }, 280);
          }
        },
        onError: (msg) => {
          playDialogueRef.current = false;
          setIsPlayingDialogue(false);
          setPlayingLineIdx(null);
          setLoadingAudioKey(null);
          onTtsError(msg);
        },
      });
    };

    playStep(0);
  }

  if (!currentQuestion && !finished) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-1">
        <p className="text-sm text-slate-600">当前筛选下暂无操练题，请切换其他题型。</p>
        <p className="text-xs text-slate-400">
          No drills available under this filter. Please switch to another exercise type.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Mode & Type Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('lesson')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'lesson'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              第 {lesson.id} 课操练 Lesson {lesson.id} ({lesson.drills.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('comprehensive');
                setSessionSeed((s) => s + 1);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'comprehensive'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              全册模拟 Mixed Review ({typeFilter === 'all' ? '12' : '10'})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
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

            {mode === 'lesson' && bestScore !== undefined && (
              <span className="whitespace-nowrap shrink-0">最高 Best: {bestScore}%</span>
            )}
            <button
              type="button"
              onClick={() => {
                if (mode === 'comprehensive') setSessionSeed((s) => s + 1);
                resetSession();
              }}
              className="inline-flex items-center gap-1.5 text-slate-700 hover:text-[#C83E31] font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重新开始 Restart</span>
            </button>
          </div>
        </div>

        {/* Exercise Type Filter Row */}
        <div className="pt-3 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto">
          {FILTER_TABS.map((tab) => {
            const active = typeFilter === tab.key;
            const countLabel = mode === 'lesson' ? ` (${typeCounts[tab.key]})` : '';
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                {tab.label}
                {countLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Finished Summary */}
      {finished ? (
        <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center space-y-6">
          <div className="space-y-2">
            <p className="text-xs text-slate-500">
              {mode === 'lesson'
                ? `第 ${lesson.id} 课 Lesson ${lesson.id} · ${
                    typeFilter === 'all'
                      ? '操练完成 Practice Complete'
                      : `${FILTER_TABS.find((t) => t.key === typeFilter)?.label} 完成 Done`
                  }`
                : '全册综合模拟完成 · Mixed Review Complete'}
            </p>
            <p className="text-4xl font-semibold text-slate-900 tabular-nums">
              {Math.round((correctCount / questions.length) * 100)}%
            </p>
            <p className="text-sm text-slate-600 tabular-nums">
              共 {questions.length} 题，答对 {correctCount} 题 · {correctCount} / {questions.length} correct
            </p>
            {mode === 'lesson' && typeFilter !== 'all' && (
              <p className="text-xs text-slate-400">
                提示：完成“全部题型”练习将自动更新本课最高成绩。Complete &ldquo;All&rdquo; to update your best lesson score.
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (mode === 'comprehensive') setSessionSeed((s) => s + 1);
                resetSession();
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C83E31] hover:bg-[#B03226] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>再练一次 Practice Again</span>
            </button>
            {typeFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>练习全部题型 All Types</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
          {/* Progress Header */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
              <span>
                题目 Question {currentIdx + 1} / {questions.length} ·{' '}
                {TYPE_LABELS[currentQuestion.type]}
              </span>
              <span>已答对 Correct: {correctCount}</span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#C83E31] transition-all duration-200"
                style={{
                  width: `${Math.round(((currentIdx + (submitted ? 1 : 0)) / questions.length) * 100)}%`,
                }}
              />
            </div>
          </div>

          {/* Dialogue Passage Box (for dialogue_qa and dialogue_tf) */}
          {dialogueContext && (
            <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
                <div className="text-xs text-slate-500 tabular-nums">
                  <span>第 {dialogueContext.lessonId} 课 Lesson {dialogueContext.lessonId}</span>
                  <span className="mx-1.5" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-slate-700">
                    {dialogueContext.text.title}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDialoguePinyin((v) => !v)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-slate-200 bg-white text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showDialoguePinyin ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                    <span>{showDialoguePinyin ? '隐藏拼音 Hide Pinyin' : '显示拼音 Pinyin'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePlayDialogueAll}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isPlayingDialogue
                        ? 'bg-[#C83E31] text-white'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                    }`}
                  >
                    {isPlayingDialogue ? (
                      <Square className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3" />
                    )}
                    <span>{isPlayingDialogue ? '停止 Stop' : '朗读对话 Play'}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {dialogueContext.text.lines.map((line, lineIdx) => {
                  const isLineActive = playingLineIdx === lineIdx;
                  const lineGender = getDialogueLineGender(line.speaker);
                  const lineKey = `line-${lineIdx}`;
                  return (
                    <div
                      key={lineIdx}
                      className={`flex items-start justify-between gap-3 px-3 py-2 rounded-lg border transition-colors ${
                        isLineActive
                          ? 'bg-white border-slate-300'
                          : 'bg-transparent border-transparent'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          {line.speaker && (
                            <span className="text-xs font-semibold text-slate-600 shrink-0">
                              {line.speaker}
                              {dialogueAutoGender ? `（${formatGenderLabel(lineGender)}）` : ''}：
                            </span>
                          )}
                          <span className="font-serif-sc text-base text-slate-900 leading-relaxed">
                            {line.cn}
                          </span>
                        </div>
                        {showDialoguePinyin && (
                          <p className="text-xs font-mono text-slate-500">
                            {line.pinyin}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => playText(line.cn, lineKey, lineGender)}
                        aria-label={`朗读第 ${lineIdx + 1} 句`}
                        className="p-1.5 rounded-md text-slate-400 hover:text-[#C83E31] hover:bg-white transition-colors shrink-0 cursor-pointer"
                      >
                        {loadingAudioKey === lineKey ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Question Prompt */}
          <div className="space-y-1.5">
            {currentQuestion.type === 'dialogue_tf' && (
              <p className="text-xs font-medium text-slate-500">
                请根据上面的对话内容，判断下面这句话是对还是错 · Decide whether the statement is True or False based on the dialogue:
              </p>
            )}
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-serif-sc text-xl sm:text-2xl font-medium text-slate-900 leading-relaxed">
                {currentQuestion.prompt}
              </h3>
              <button
                type="button"
                onClick={() =>
                  playText(currentQuestion.prompt.replace(/______/g, '什么'), 'prompt')
                }
                aria-label="朗读题干"
                className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-[#C83E31] shrink-0 cursor-pointer"
              >
                {loadingAudioKey === 'prompt' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
            </div>
            {currentQuestion.promptSub && (
              <p className="text-xs text-slate-500">{currentQuestion.promptSub}</p>
            )}
          </div>

          {/* True / False Options (dialogue_tf) */}
          {currentQuestion.type === 'dialogue_tf' && (
            <div className="grid grid-cols-2 gap-3">
              {(['对', '错'] as const).map((opt) => {
                const isSelected = selectedOption === opt;
                const isRightOption = opt === currentQuestion.answer;
                const subText =
                  opt === '对'
                    ? '与对话内容相符 · True'
                    : '与对话内容不符 · False';

                let btnClass =
                  'border-slate-200 bg-white hover:border-slate-300 text-slate-800';
                if (submitted) {
                  if (isRightOption) {
                    btnClass =
                      'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] font-medium';
                  } else if (isSelected && !isRightOption) {
                    btnClass =
                      'border-[#C83E31] bg-[#C83E31]/10 text-[#9A281E]';
                  } else {
                    btnClass = 'border-slate-200 bg-slate-50 text-slate-400';
                  }
                } else if (isSelected) {
                  btnClass = 'border-slate-900 bg-slate-900 text-white font-medium';
                }

                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={submitted}
                    onClick={() => setSelectedOption(opt)}
                    className={`p-4 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${btnClass}`}
                  >
                    <div>
                      <span className="font-serif-sc text-lg font-semibold block">
                        {opt}
                      </span>
                      <span
                        className={`text-xs ${
                          !submitted && isSelected
                            ? 'text-white/75'
                            : submitted && isRightOption
                            ? 'text-[#0F766E]/80'
                            : 'text-slate-500'
                        }`}
                      >
                        {subText}
                      </span>
                    </div>
                    {submitted && isRightOption && <Check className="w-4 h-4 shrink-0" />}
                    {submitted && isSelected && !isRightOption && (
                      <X className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Multiple Choice / Fill / Dialogue Q&A Options */}
          {currentQuestion.type !== 'order' &&
            currentQuestion.type !== 'dialogue_tf' &&
            currentQuestion.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuestion.options.map((opt) => {
                  const isSelected = selectedOption === opt;
                  const isRightOption = opt === currentQuestion.answer;

                  let btnClass =
                    'border-slate-200 bg-white hover:border-slate-300 text-slate-800';
                  if (submitted) {
                    if (isRightOption) {
                      btnClass =
                        'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] font-medium';
                    } else if (isSelected && !isRightOption) {
                      btnClass =
                        'border-[#C83E31] bg-[#C83E31]/10 text-[#9A281E]';
                    } else {
                      btnClass = 'border-slate-200 bg-slate-50 text-slate-400';
                    }
                  } else if (isSelected) {
                    btnClass = 'border-slate-900 bg-slate-900 text-white font-medium';
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={submitted}
                      onClick={() => setSelectedOption(opt)}
                      className={`p-4 rounded-xl border text-left text-base font-serif-sc transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${btnClass}`}
                    >
                      <span>{opt}</span>
                      {submitted && isRightOption && <Check className="w-4 h-4 shrink-0" />}
                      {submitted && isSelected && !isRightOption && (
                        <X className="w-4 h-4 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

          {/* Sentence Ordering Builder */}
          {currentQuestion.type === 'order' && (
            <div className="space-y-4">
              <div className="min-h-[68px] p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-2">
                {orderedIndices.length === 0 ? (
                  <span className="text-xs text-slate-400">
                    请依次点击下方词块组成完整句子…… · Click word blocks in order to form a sentence...
                  </span>
                ) : (
                  orderedIndices.map((tokenIdx, pos) => (
                    <button
                      key={`${tokenIdx}-${pos}`}
                      type="button"
                      disabled={submitted}
                      onClick={() =>
                        setOrderedIndices((prev) => prev.filter((_, i) => i !== pos))
                      }
                      className="px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-base font-serif-sc text-slate-900 hover:border-[#C83E31] transition-colors cursor-pointer disabled:cursor-default"
                    >
                      {shuffledTokens[tokenIdx]}
                    </button>
                  ))
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {shuffledTokens.map((token, idx) => {
                  const used = orderedIndices.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={used || submitted}
                      onClick={() => setOrderedIndices((prev) => [...prev, idx])}
                      className={`px-3.5 py-2 rounded-lg border text-base font-serif-sc transition-colors ${
                        used
                          ? 'border-slate-200 bg-slate-100 text-slate-300 cursor-default'
                          : 'border-slate-200 bg-white hover:border-slate-400 text-slate-900 cursor-pointer'
                      }`}
                    >
                      {token}
                    </button>
                  );
                })}
                {!submitted && orderedIndices.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOrderedIndices([])}
                    className="px-3 py-2 text-xs text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    清空重排 Clear
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Feedback Box */}
          {submitted && (
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                isCorrect
                  ? 'border-[#0F766E]/40 bg-[#0F766E]/[0.05]'
                  : 'border-[#C83E31]/40 bg-[#C83E31]/[0.05]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div
                  className={`inline-flex items-center gap-1.5 text-sm font-semibold ${
                    isCorrect ? 'text-[#0F766E]' : 'text-[#C83E31]'
                  }`}
                >
                  {isCorrect ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                  <span>
                    {isCorrect
                      ? '回答正确 · Correct!'
                      : `正确答案 Correct Answer：${currentQuestion.answer}`}
                  </span>
                </div>
                {currentQuestion.type !== 'dialogue_tf' && (
                  <button
                    type="button"
                    onClick={() => playText(currentQuestion.answer, 'answer')}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#C83E31] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {loadingAudioKey === 'answer' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                    <span>朗读答案 Play Answer</span>
                  </button>
                )}
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">
                {currentQuestion.explanation}
              </p>
            </div>
          )}

          {/* Action Bar */}
          <div className="pt-2 flex items-center justify-end gap-3">
            {!submitted ? (
              <button
                type="button"
                disabled={
                  currentQuestion.type === 'order'
                    ? orderedIndices.length !== shuffledTokens.length
                    : !selectedOption
                }
                onClick={handleSubmit}
                className="px-5 py-2.5 rounded-lg bg-[#C83E31] hover:bg-[#B03226] disabled:bg-slate-200 disabled:text-slate-400 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                提交检查 Check Answer
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {currentIdx + 1 >= questions.length ? '查看成绩 See Score' : '下一题 Next'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, Play, Square, Volume2 } from 'lucide-react';
import { Lesson, VocabItem } from '../data/types';
import {
  formatGenderLabel,
  resolveSpeakerGender,
  VoiceGender,
} from '../utils/speakerGender';
import { prefetchChinese, speakChinese, stopSpeech } from '../utils/speech';

interface TextReaderViewProps {
  lesson: Lesson;
  masteredWordIds: string[];
  onToggleMastered: (wordId: string) => void;
  voiceGender: VoiceGender;
  dialogueAutoGender: boolean;
  speechRate: number;
  onChangeVoiceGender: (gender: VoiceGender) => void;
  onToggleDialogueAutoGender: () => void;
  onChangeSpeechRate: (rate: number) => void;
  onTtsError: (msg: string) => void;
}

export const TextReaderView: React.FC<TextReaderViewProps> = ({
  lesson,
  masteredWordIds,
  onToggleMastered,
  voiceGender,
  dialogueAutoGender,
  speechRate,
  onChangeVoiceGender,
  onToggleDialogueAutoGender,
  onChangeSpeechRate,
  onTtsError,
}) => {
  const [activeTextIdx, setActiveTextIdx] = useState(0);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showTranslation, setShowTranslation] = useState(true);
  const [highlightVocab, setHighlightVocab] = useState(true);
  const [clozeMode, setClozeMode] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [playingLineIdx, setPlayingLineIdx] = useState<number | null>(null);
  const [loadingLineIdx, setLoadingLineIdx] = useState<number | null>(null);
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const [selectedWord, setSelectedWord] = useState<VocabItem | null>(null);

  const playAllRef = useRef(false);

  const currentText = lesson.texts[activeTextIdx] || lesson.texts[0];

  const textVocab = useMemo(() => {
    if (!currentText) return [];
    const byId = new Map(lesson.vocabulary.map((v) => [v.id, v]));
    return currentText.newWordIds.map((id) => byId.get(id)).filter(Boolean) as VocabItem[];
  }, [lesson, currentText]);

  useEffect(() => {
    setActiveTextIdx(0);
    setRevealedKeys({});
    setSelectedWord(null);
    stopAllPlayback();
  }, [lesson.id]);

  useEffect(() => {
    return () => {
      playAllRef.current = false;
      stopSpeech();
    };
  }, []);

  function getLineGender(speaker?: string): VoiceGender {
    if (!dialogueAutoGender) return voiceGender;
    return resolveSpeakerGender(speaker, voiceGender, {
      lessonId: lesson.id,
      textIndex: currentText?.index,
    });
  }

  function stopAllPlayback() {
    playAllRef.current = false;
    setIsPlayingAll(false);
    setPlayingLineIdx(null);
    setLoadingLineIdx(null);
    stopSpeech();
  }

  function handlePlayLine(lineIdx: number) {
    if (!currentText) return;
    if ((playingLineIdx === lineIdx || loadingLineIdx === lineIdx) && !isPlayingAll) {
      stopAllPlayback();
      return;
    }
    playAllRef.current = false;
    setIsPlayingAll(false);
    const line = currentText.lines[lineIdx];
    const lineGender = getLineGender(line.speaker);

    void speakChinese(line.cn, {
      gender: lineGender,
      rate: speechRate,
      isWord: false,
      onLoading: () => {
        setLoadingLineIdx(lineIdx);
        setPlayingLineIdx(null);
      },
      onStart: () => {
        setLoadingLineIdx(null);
        setPlayingLineIdx(lineIdx);
      },
      onEnd: () => {
        setLoadingLineIdx(null);
        setPlayingLineIdx(null);
      },
      onError: (msg) => {
        setLoadingLineIdx(null);
        setPlayingLineIdx(null);
        onTtsError(msg);
      },
    });
  }

  function handlePlayAll() {
    if (!currentText || currentText.lines.length === 0) return;
    if (isPlayingAll) {
      stopAllPlayback();
      return;
    }

    playAllRef.current = true;
    setIsPlayingAll(true);

    const playStep = (idx: number) => {
      if (!playAllRef.current || idx >= currentText.lines.length) {
        playAllRef.current = false;
        setIsPlayingAll(false);
        setPlayingLineIdx(null);
        setLoadingLineIdx(null);
        return;
      }

      const line = currentText.lines[idx];
      const lineGender = getLineGender(line.speaker);

      // Prefetch the next dialogue line while this one loads/plays
      const nextLine = currentText.lines[idx + 1];
      if (nextLine) {
        prefetchChinese(nextLine.cn, {
          gender: getLineGender(nextLine.speaker),
          isWord: false,
        });
      }

      void speakChinese(line.cn, {
        gender: lineGender,
        rate: speechRate,
        isWord: false,
        onLoading: () => {
          if (playAllRef.current) {
            setLoadingLineIdx(idx);
            setPlayingLineIdx(null);
          }
        },
        onStart: () => {
          if (playAllRef.current) {
            setLoadingLineIdx(null);
            setPlayingLineIdx(idx);
          }
        },
        onEnd: () => {
          if (playAllRef.current) {
            window.setTimeout(() => {
              if (playAllRef.current) {
                playStep(idx + 1);
              }
            }, 280);
          }
        },
        onError: (msg) => {
          playAllRef.current = false;
          setIsPlayingAll(false);
          setPlayingLineIdx(null);
          setLoadingLineIdx(null);
          onTtsError(msg);
        },
      });
    };

    playStep(0);
  }

  const matchableVocab = useMemo(() => {
    return [...lesson.vocabulary]
      .filter((v) => !v.hanzi.includes('…'))
      .sort((a, b) => b.hanzi.length - a.hanzi.length);
  }, [lesson.vocabulary]);

  function renderChineseLine(sentence: string, lineIdx: number) {
    if (!highlightVocab && !clozeMode) {
      return <span>{sentence}</span>;
    }

    const segments: Array<{ text: string; vocab?: VocabItem }> = [];
    let i = 0;

    while (i < sentence.length) {
      let matched: VocabItem | undefined;
      for (const word of matchableVocab) {
        if (sentence.startsWith(word.hanzi, i)) {
          matched = word;
          break;
        }
      }
      if (matched) {
        segments.push({ text: matched.hanzi, vocab: matched });
        i += matched.hanzi.length;
      } else {
        const last = segments[segments.length - 1];
        if (last && !last.vocab) {
          last.text += sentence[i];
        } else {
          segments.push({ text: sentence[i] });
        }
        i += 1;
      }
    }

    return segments.map((seg, segIdx) => {
      if (!seg.vocab) {
        return <span key={segIdx}>{seg.text}</span>;
      }
      const key = `${activeTextIdx}-${lineIdx}-${segIdx}`;
      const isRevealed = revealedKeys[key];

      if (clozeMode && !isRevealed) {
        return (
          <button
            key={segIdx}
            type="button"
            onClick={() => {
              setRevealedKeys((prev) => ({ ...prev, [key]: true }));
              setSelectedWord(seg.vocab!);
              void speakChinese(seg.vocab!.hanzi, {
                gender: voiceGender,
                rate: speechRate,
                isWord: true,
                onError: onTtsError,
              });
            }}
            title="点击显示并朗读生词"
            className="inline-flex items-center justify-center min-w-[3rem] px-2 py-0.5 mx-0.5 text-sm font-medium bg-slate-100 hover:bg-slate-200 border border-dashed border-slate-400 rounded text-slate-500 transition-colors cursor-pointer align-baseline"
          >
            {seg.vocab.pinyin}
          </button>
        );
      }

      const isSelected = selectedWord?.id === seg.vocab.id;
      return (
        <button
          key={segIdx}
          type="button"
          onClick={() => {
            setSelectedWord(seg.vocab!);
            void speakChinese(seg.vocab!.hanzi, {
              gender: voiceGender,
              rate: speechRate,
              isWord: true,
              onError: onTtsError,
            });
          }}
          className={`inline px-1 py-0.5 mx-0.5 rounded transition-colors cursor-pointer underline decoration-[#C83E31]/45 underline-offset-4 ${
            isSelected
              ? 'bg-[#C83E31]/15 text-[#9A281E]'
              : 'hover:bg-[#C83E31]/10 text-slate-900'
          }`}
        >
          {seg.text}
        </button>
      );
    });
  }

  if (!currentText) return null;

  return (
    <div className="space-y-6">
      {/* Text switcher & Reading Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {lesson.texts.map((text, idx) => (
              <button
                key={text.index}
                type="button"
                onClick={() => {
                  stopAllPlayback();
                  setActiveTextIdx(idx);
                  setRevealedKeys({});
                  setSelectedWord(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTextIdx === idx
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                课文 {text.index} · Text {text.index}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPinyin((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showPinyin
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              拼音 Pinyin
            </button>

            <button
              type="button"
              onClick={() => setShowTranslation((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showTranslation
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              译文 English
            </button>

            <button
              type="button"
              onClick={() => setHighlightVocab((v) => !v)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                highlightVocab
                  ? 'border-[#C83E31] bg-[#C83E31]/10 text-[#9A281E]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              生词标注 Highlights
            </button>

            <button
              type="button"
              onClick={() => {
                setClozeMode((v) => !v);
                setRevealedKeys({});
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                clozeMode
                  ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {clozeMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{clozeMode ? '退出挖空 Exit Cloze' : '挖空自测 Cloze'}</span>
            </button>
          </div>
        </div>

        {/* Audio & Voice Gender Control Bar */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeVoiceGender('female')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceGender === 'female'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                默认女声 Female
              </button>
              <button
                type="button"
                onClick={() => onChangeVoiceGender('male')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceGender === 'male'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                默认男声 Male
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleDialogueAutoGender}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                dialogueAutoGender
                  ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {dialogueAutoGender
                ? '对话自动配音 Auto Voices: 开 On'
                : '对话自动配音 Auto Voices: 关 Off'}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSpeechRate(speechRate < 0.9 ? 1.0 : 0.8)}
              className="px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="切换朗读语速 / Toggle speed"
            >
              {speechRate < 0.9 ? '0.8× 慢速 Slow' : '1.0× 标准 Normal'}
            </button>

            <button
              type="button"
              onClick={handlePlayAll}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isPlayingAll
                  ? 'bg-slate-900 text-white'
                  : 'bg-[#C83E31] hover:bg-[#B03226] text-white'
              }`}
            >
              {isPlayingAll ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span>停止朗读 Stop</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span>朗读整篇 Play All</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Main Reader Grid: Dialogue Stage + Word Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{currentText.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{currentText.setting}</p>
            </div>
            {clozeMode && (
              <span className="text-xs text-[#0F766E] font-medium">
                挖空自测中 · 点击拼音空白处显示汉字 / Click pinyin blanks to reveal Hanzi
              </span>
            )}
          </div>

          <div className="divide-y divide-slate-100">
            {currentText.lines.map((line, idx) => {
              const isActive = playingLineIdx === idx;
              const isLoading = loadingLineIdx === idx;
              const lineGender = getLineGender(line.speaker);

              return (
                <div
                  key={idx}
                  className={`px-6 py-5 transition-colors flex items-start gap-4 ${
                    isActive ? 'bg-[#C83E31]/[0.04]' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handlePlayLine(idx)}
                    aria-label={`朗读第 ${idx + 1} 句`}
                    className={`mt-1 p-2 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                      isActive
                        ? 'border-[#C83E31] bg-[#C83E31] text-white'
                        : isLoading
                        ? 'border-slate-300 bg-slate-100 text-slate-600'
                        : 'border-slate-200 bg-white text-slate-500 hover:text-[#C83E31] hover:border-slate-300'
                    }`}
                  >
                    {isLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      {line.speaker ? (
                        <>
                          <span className="font-medium text-slate-700">{line.speaker}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatGenderLabel(lineGender)}</span>
                        </>
                      ) : (
                        <span>旁白 Narrator · {formatGenderLabel(lineGender)}</span>
                      )}
                    </div>
                    <div className="font-serif-sc text-xl sm:text-[22px] text-slate-900 leading-relaxed">
                      {renderChineseLine(line.cn, idx)}
                    </div>
                    {showPinyin && (
                      <p className="text-sm font-mono text-slate-500 leading-relaxed">
                        {line.pinyin}
                      </p>
                    )}
                    {showTranslation && (
                      <p className="text-sm text-slate-600 leading-relaxed">{line.en}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Side: Click-to-Inspect Word Card + Text New Words */}
        <aside className="xl:col-span-4 space-y-5">
          {selectedWord ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500">{selectedWord.pos}</span>
                  <div className="flex items-baseline gap-2.5 mt-1">
                    <h3 className="font-serif-sc text-2xl font-semibold text-slate-900">
                      {selectedWord.hanzi}
                    </h3>
                    <span className="text-sm font-mono text-[#C83E31]">{selectedWord.pinyin}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void speakChinese(selectedWord.hanzi, {
                      gender: voiceGender,
                      rate: speechRate,
                      isWord: true,
                      onError: onTtsError,
                    })
                  }
                  aria-label={`朗读 ${selectedWord.hanzi}`}
                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-[#C83E31] hover:border-slate-300 transition-colors cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1 text-sm">
                <p className="text-slate-800 font-medium">{selectedWord.meaningCn}</p>
                <p className="text-slate-600">{selectedWord.meaningEn}</p>
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    例句 Example · {formatGenderLabel(voiceGender)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void speakChinese(selectedWord.example.cn, {
                        gender: voiceGender,
                        rate: speechRate,
                        isWord: false,
                        onError: onTtsError,
                      })
                    }
                    className="text-xs text-[#C83E31] hover:underline cursor-pointer"
                  >
                    朗读例句 Play
                  </button>
                </div>
                <p className="font-serif-sc text-sm text-slate-900">{selectedWord.example.cn}</p>
                <p className="text-xs font-mono text-slate-500">{selectedWord.example.pinyin}</p>
                <p className="text-xs text-slate-600">{selectedWord.example.en}</p>
              </div>

              <button
                type="button"
                onClick={() => onToggleMastered(selectedWord.id)}
                className={`w-full py-2 px-4 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  masteredWordIds.includes(selectedWord.id)
                    ? 'bg-[#0F766E] text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {masteredWordIds.includes(selectedWord.id)
                    ? '已标记掌握 Mastered'
                    : '标记为已掌握 Mark as Mastered'}
                </span>
              </button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1.5 text-sm text-slate-600">
              <p>点击课文中有下划线的生词，或点击下方生词列表，即可在此查看详细释义、例句并听取发音。</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Click any underlined word in the dialogue or select an item below to view its meaning, example sentence, and audio.
              </p>
            </div>
          )}

          {/* New Words Introduced in This Text */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">本篇生词 · New Words</h3>
              <span className="text-xs text-slate-500 tabular-nums">
                {textVocab.length} 词 words
              </span>
            </div>

            {textVocab.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {textVocab.map((word) => {
                  const isMastered = masteredWordIds.includes(word.id);
                  const isSelected = selectedWord?.id === word.id;
                  return (
                    <div
                      key={word.id}
                      className={`py-2.5 flex items-center justify-between gap-2 ${
                        isSelected ? 'text-[#9A281E]' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedWord(word);
                          void speakChinese(word.hanzi, {
                            gender: voiceGender,
                            rate: speechRate,
                            isWord: true,
                            onError: onTtsError,
                          });
                        }}
                        className="text-left min-w-0 flex-1 cursor-pointer group"
                      >
                        <div className="flex items-baseline gap-2">
                          <span className="font-serif-sc text-base font-medium text-slate-900 group-hover:text-[#C83E31]">
                            {word.hanzi}
                          </span>
                          <span className="text-xs font-mono text-slate-500">{word.pinyin}</span>
                        </div>
                        <p className="text-xs text-slate-600 truncate">{word.meaningEn}</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleMastered(word.id)}
                        aria-label={`标记 ${word.hanzi} 掌握状态`}
                        className={`p-1.5 rounded-md transition-colors shrink-0 cursor-pointer ${
                          isMastered
                            ? 'text-[#0F766E] bg-[#0F766E]/10'
                            : 'text-slate-300 hover:text-slate-600'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-xs text-slate-500 space-y-1">
                <p>本篇课文主要复习前文及前几课已学词汇。</p>
                <p className="text-slate-400">
                  This passage mainly reviews vocabulary from earlier texts and lessons.
                </p>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

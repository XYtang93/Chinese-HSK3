import React, { useState } from 'react';
import { ArrowRight, BookOpen, Check, Search, Volume2 } from 'lucide-react';
import {
  ALL_HSK3_VOCAB,
  HSK3_LESSONS,
  TOTAL_DRILL_COUNT,
  TOTAL_GRAMMAR_COUNT,
  TOTAL_TEXT_COUNT,
} from '../data';
import { StudyProgress } from '../data/types';
import { VoiceGender } from '../utils/speakerGender';
import { speakChinese } from '../utils/speech';

interface OverviewViewProps {
  progress: StudyProgress;
  currentLessonId: number;
  onSelectLesson: (lessonId: number, tab?: 'texts' | 'vocab' | 'grammar' | 'drills') => void;
  voiceGender: VoiceGender;
  speechRate: number;
  onTtsError: (msg: string) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  progress,
  currentLessonId,
  onSelectLesson,
  voiceGender,
  speechRate,
  onTtsError,
}) => {
  const [query, setQuery] = useState('');
  const [bannerImgError, setBannerImgError] = useState(false);
  const [campusImgError, setCampusImgError] = useState(false);

  const trimmed = query.trim().toLowerCase();
  const matchedVocab = trimmed
    ? ALL_HSK3_VOCAB.filter(
        (v) =>
          v.hanzi.includes(trimmed) ||
          v.pinyin.toLowerCase().includes(trimmed) ||
          v.meaningCn.includes(trimmed) ||
          v.meaningEn.toLowerCase().includes(trimmed)
      ).slice(0, 12)
    : [];

  const matchedLessons = trimmed
    ? HSK3_LESSONS.filter(
        (l) =>
          l.titleCn.includes(trimmed) ||
          l.titlePinyin.toLowerCase().includes(trimmed) ||
          l.titleEn.toLowerCase().includes(trimmed) ||
          l.theme.includes(trimmed) ||
          l.grammar.some((g) => g.title.toLowerCase().includes(trimmed))
      )
    : HSK3_LESSONS;

  const totalVocab = ALL_HSK3_VOCAB.length;
  const masteredCount = progress.masteredWordIds.length;
  const masteryPct = totalVocab > 0 ? Math.round((masteredCount / totalVocab) * 100) : 0;

  return (
    <div className="space-y-10">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-7 sm:p-9">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>HSK 标准教程第三册</span>
              <span aria-hidden="true">·</span>
              <span>HSK Standard Course Book 3</span>
              <span aria-hidden="true">·</span>
              <span>全 20 课 Complete 20 Lessons</span>
            </div>

            <div className="space-y-2 max-w-2xl">
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 leading-tight">
                系统掌握 HSK 3 级核心词汇、会话课文与语法体系
              </h1>
              <p className="text-base sm:text-lg font-medium text-slate-600 leading-snug">
                Master HSK Level 3 core vocabulary, situational dialogues, grammar patterns, and practice drills.
              </p>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed max-w-xl">
              严格同步《HSK标准教程》第三册第 1 至第 20 课结构，收录全书 {totalVocab} 个生词、{TOTAL_TEXT_COUNT} 篇情景课文、{TOTAL_GRAMMAR_COUNT} 项核心语言点拆解及 {TOTAL_DRILL_COUNT} 道配套交互操练。
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => onSelectLesson(currentLessonId, 'texts')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#C83E31] hover:bg-[#B03226] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>继续第 {currentLessonId} 课 · Continue Lesson {currentLessonId}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onSelectLesson(currentLessonId, 'vocab')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>浏览生词卡片 · Vocabulary Cards</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 min-h-[260px]">
          {!bannerImgError ? (
            <img
              src="/src/assets/images/hsk3_study_desk_banner_1796986751787.jpg"
              alt="HSK 3 汉语学习书桌场景"
              referrerPolicy="no-referrer"
              onError={() => setBannerImgError(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200">
              <span className="font-serif-sc text-4xl font-semibold text-slate-700">汉语水平考试 · 三级</span>
              <span className="mt-2 text-sm text-slate-500">HSK Standard Course Book 3</span>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-5 text-white">
            <p className="text-xs text-white/80">第三册学习目标 · Book 3 Learning Goal</p>
            <p className="text-sm font-medium mt-0.5">
              掌握 600+ 累计词汇量 · Build 600+ cumulative words for daily life, study, and work
            </p>
          </div>
        </div>
      </section>

      {/* 4-column Progress Strip below hero split */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">全书课程 · Curriculum</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            20 <span className="text-sm font-normal text-slate-500">课 Lessons</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            已完成 {progress.completedLessonIds.length} 课 · {progress.completedLessonIds.length} completed
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">生词掌握度 · Vocabulary</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {masteredCount} <span className="text-sm font-normal text-slate-500">/ {totalVocab} words</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            总体进度 {masteryPct}% · Overall progress
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">课文与语言点 · Texts & Grammar</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {TOTAL_TEXT_COUNT} <span className="text-sm font-normal text-slate-500">篇 texts</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            含 {TOTAL_GRAMMAR_COUNT} 项语法 · {TOTAL_GRAMMAR_COUNT} grammar points
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs text-slate-500">生词收藏夹 · Bookmarks</p>
          <p className="mt-1.5 text-2xl font-semibold text-slate-900 tabular-nums">
            {progress.bookmarkedWordIds.length} <span className="text-sm font-normal text-slate-500">词 saved</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            已测验 {Object.keys(progress.drillBestScores).length} 课 · {Object.keys(progress.drillBestScores).length} tested
          </p>
        </div>
      </section>

      {/* Global Search across Book 3 */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              全书检索与目录导航 · Search & Course Directory
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              输入汉字、拼音、英文释义或语法名称快速定位课程 · Search by Hanzi, Pinyin, English meaning, or grammar
            </p>
          </div>
          <div className="relative w-full sm:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索汉字、拼音、英文 / Search Hanzi, Pinyin, English..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C83E31]/25 focus:border-[#C83E31]"
            />
          </div>
        </div>

        {trimmed && matchedVocab.length > 0 && (
          <div className="pt-3 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500 mb-3">
              匹配的生词 · Matching Vocabulary (Top {matchedVocab.length})
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchedVocab.map((word) => (
                <div
                  key={word.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-slate-50/50 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onSelectLesson(word.lessonId, 'vocab')}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="font-serif-sc text-base font-semibold text-slate-900">
                        {word.hanzi}
                      </span>
                      <span className="text-xs font-mono text-slate-500">{word.pinyin}</span>
                    </div>
                    <p className="text-xs text-slate-600 truncate mt-0.5">
                      {word.meaningEn} · 第{word.lessonId}课
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void speakChinese(word.hanzi, {
                        gender: voiceGender,
                        rate: speechRate,
                        isWord: true,
                        onError: onTtsError,
                      })
                    }
                    aria-label={`朗读 ${word.hanzi}`}
                    className="p-2 text-slate-500 hover:text-[#C83E31] rounded-md hover:bg-white transition-colors shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 20-Lesson Directory Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 pt-2">
          {matchedLessons.map((lesson) => {
            const lessonMastered = lesson.vocabulary.filter((v) =>
              progress.masteredWordIds.includes(v.id)
            ).length;
            const bestScore = progress.drillBestScores[lesson.id];
            const isCompleted = progress.completedLessonIds.includes(lesson.id);
            const isCurrent = lesson.id === currentLessonId;

            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onSelectLesson(lesson.id, 'texts')}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'border-[#C83E31] bg-[#C83E31]/[0.03]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono tabular-nums font-medium text-slate-700">
                      第 {String(lesson.id).padStart(2, '0')} 课 · L{String(lesson.id).padStart(2, '0')}
                    </span>
                    <span className="truncate">{lesson.theme}</span>
                  </div>
                  <h3 className="font-serif-sc text-base font-semibold text-slate-900 mt-1.5 leading-snug">
                    {lesson.titleCn}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">{lesson.titleEn}</p>
                </div>

                <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                  <span>
                    {lessonMastered}/{lesson.vocabulary.length} 词 · {lesson.grammar.length} 语法
                  </span>
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 text-[#0F766E] font-medium">
                      <Check className="w-3.5 h-3.5" />
                      已完成 Done
                    </span>
                  ) : bestScore !== undefined ? (
                    <span className="text-slate-700 font-medium">最高 Best {bestScore}%</span>
                  ) : (
                    <span className="text-slate-400">待学习 Start</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {matchedLessons.length === 0 && (
          <div className="py-10 text-center text-sm text-slate-500">
            没有找到匹配“{query}”的课程内容，请尝试其他关键词。 / No lessons or words matched &ldquo;{query}&rdquo;.
          </div>
        )}
      </section>

      {/* Study Method & Campus Context */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="lg:col-span-5 min-h-[220px] bg-slate-100">
          {!campusImgError ? (
            <img
              src="/src/assets/images/beijing_campus_study_1796986751291.jpg"
              alt="校园静心阅读环境"
              referrerPolicy="no-referrer"
              onError={() => setCampusImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 text-slate-500 text-sm">
              沉浸式汉语学习指南
            </div>
          )}
        </div>
        <div className="lg:col-span-7 p-7 flex flex-col justify-center space-y-4">
          <h2 className="text-xl font-semibold text-slate-900">
            四步高效学习法 · 4-Step Study Method
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600">
            <div>
              <p className="font-medium text-slate-900">01. 生词预习与听读 · Vocabulary Preview</p>
              <p className="mt-1">使用生词表和闪卡熟悉声调与词性，点击发音图标跟读例句。</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Study tones, parts of speech, and example audio with word lists & flashcards.
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-900">02. 课文情境沉浸 · Situational Dialogues</p>
              <p className="mt-1">在课文页面切换拼音或开启“填空自测”，点击高亮生词即时查义。</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Toggle Pinyin, try cloze quizzes, and click highlighted words for instant lookup.
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-900">03. 语言点结构拆解 · Grammar Breakdown</p>
              <p className="mt-1">掌握把字句、被字句、趋向补语与比较句公式，规避常见偏误。</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Master sentence formulas and avoid common learner mistakes with clear examples.
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-900">04. 综合操练巩固 · Interactive Drills</p>
              <p className="mt-1">通过看对话问答、判断正误、选词填空与连词成句实战演练，检验本课学习成效。</p>
              <p className="mt-0.5 text-xs text-slate-500">
                Reinforce mastery via dialogue Q&A, true/false, fill-in-the-blank, and sentence ordering.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

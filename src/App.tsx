import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Menu,
  Volume2,
  X,
} from 'lucide-react';
import { GrammarExplorerView } from './components/GrammarExplorerView';
import { OverviewView } from './components/OverviewView';
import { PracticeDrillsView } from './components/PracticeDrillsView';
import { TextReaderView } from './components/TextReaderView';
import { VocabStudioView } from './components/VocabStudioView';
import { HSK3_LESSONS } from './data';
import { StudyProgress } from './data/types';
import { VoiceGender } from './utils/speakerGender';
import { speakChinese } from './utils/speech';
import { loadProgress, saveProgress } from './utils/storage';

type AppTab = 'overview' | 'texts' | 'vocab' | 'grammar' | 'drills';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [currentLessonId, setCurrentLessonId] = useState<number>(1);
  const [progress, setProgress] = useState<StudyProgress>(() => loadProgress());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ttsError, setTtsError] = useState<string | null>(null);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const currentLesson = useMemo(
    () => HSK3_LESSONS.find((l) => l.id === currentLessonId) || HSK3_LESSONS[0],
    [currentLessonId]
  );

  function handleSelectLesson(
    lessonId: number,
    tab?: 'texts' | 'vocab' | 'grammar' | 'drills'
  ) {
    setCurrentLessonId(lessonId);
    if (tab) {
      setActiveTab(tab);
    } else if (activeTab === 'overview') {
      setActiveTab('texts');
    }
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleToggleMastered(wordId: string) {
    setProgress((prev) => {
      const exists = prev.masteredWordIds.includes(wordId);
      return {
        ...prev,
        masteredWordIds: exists
          ? prev.masteredWordIds.filter((id) => id !== wordId)
          : [...prev.masteredWordIds, wordId],
      };
    });
  }

  function handleToggleBookmark(wordId: string) {
    setProgress((prev) => {
      const exists = prev.bookmarkedWordIds.includes(wordId);
      return {
        ...prev,
        bookmarkedWordIds: exists
          ? prev.bookmarkedWordIds.filter((id) => id !== wordId)
          : [...prev.bookmarkedWordIds, wordId],
      };
    });
  }

  function handleToggleLessonComplete(lessonId: number) {
    setProgress((prev) => {
      const exists = prev.completedLessonIds.includes(lessonId);
      return {
        ...prev,
        completedLessonIds: exists
          ? prev.completedLessonIds.filter((id) => id !== lessonId)
          : [...prev.completedLessonIds, lessonId],
      };
    });
  }

  function handleRecordDrillScore(lessonId: number, scorePct: number) {
    setProgress((prev) => {
      const prevBest = prev.drillBestScores[lessonId] ?? 0;
      const nextCompleted =
        scorePct >= 60 && !prev.completedLessonIds.includes(lessonId)
          ? [...prev.completedLessonIds, lessonId]
          : prev.completedLessonIds;
      return {
        ...prev,
        drillBestScores: {
          ...prev.drillBestScores,
          [lessonId]: Math.max(prevBest, scorePct),
        },
        completedLessonIds: nextCompleted,
      };
    });
  }

  function handleChangeVoiceGender(gender: VoiceGender) {
    setTtsError(null);
    setProgress((prev) => ({ ...prev, voiceGender: gender }));
  }

  function handleToggleDialogueAutoGender() {
    setTtsError(null);
    setProgress((prev) => ({
      ...prev,
      dialogueAutoGender: !prev.dialogueAutoGender,
    }));
  }

  function handleChangeSpeechRate(rate: number) {
    setProgress((prev) => ({ ...prev, speechRate: rate }));
  }

  const lessonMasteredCount = currentLesson.vocabulary.filter((v) =>
    progress.masteredWordIds.includes(v.id)
  ).length;
  const isLessonCompleted = progress.completedLessonIds.includes(currentLesson.id);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Strict 3-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            HSK 3 标准教程 · Standard Course
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-7 text-xs lg:text-sm font-medium">
            {(
              [
                ['overview', '总览 Overview'],
                ['texts', '课文 Texts'],
                ['vocab', '生词 Vocab'],
                ['grammar', '语言点 Grammar'],
                ['drills', '操练 Practice'],
              ] as const
            ).map(([tabKey, label]) => {
              const isActive = activeTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'border-[#C83E31] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('drills')}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#C83E31] hover:bg-[#B03226] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              快速操练 · Practice
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="打开课程目录 Open menu"
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['overview', '总览 Overview'],
                  ['texts', '课文 Texts'],
                  ['vocab', '生词 Vocab'],
                  ['grammar', '语言点 Grammar'],
                  ['drills', '操练 Practice'],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => {
                    setActiveTab(tabKey);
                    setMobileMenuOpen(false);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                    activeTab === tabKey
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="pt-2 border-t border-slate-100">
              <label htmlFor="mobile-lesson-select" className="block text-xs text-slate-500 mb-1">
                切换课程 · Switch Lesson
              </label>
              <select
                id="mobile-lesson-select"
                value={currentLessonId}
                onChange={(e) => handleSelectLesson(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                {HSK3_LESSONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    第 {l.id} 课 Lesson {l.id} · {l.titleCn} ({l.titleEn})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {ttsError && (
          <div className="bg-white border border-slate-300 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-slate-700">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-[#C83E31] shrink-0" />
              <span>{ttsError}</span>
            </div>
            <button
              type="button"
              onClick={() => setTtsError(null)}
              aria-label="关闭提示"
              className="p-1 rounded hover:bg-slate-100 text-slate-500 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'overview' ? (
          <OverviewView
            progress={progress}
            currentLessonId={currentLessonId}
            onSelectLesson={handleSelectLesson}
            voiceGender={progress.voiceGender}
            speechRate={progress.speechRate}
            onTtsError={(msg) => setTtsError(msg)}
          />
        ) : (
          <div className="flex flex-col lg:flex-row gap-7 items-start">
            {/* Left Lesson Directory Rail */}
            <aside className="hidden lg:block w-72 shrink-0 bg-white border border-slate-200 rounded-xl overflow-hidden sticky top-24">
              <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  全册目录 · 20 Lessons
                </h2>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {progress.completedLessonIds.length}/20
                </span>
              </div>
              <div className="max-h-[calc(100vh-11rem)] overflow-y-auto thin-scroll divide-y divide-slate-100">
                {HSK3_LESSONS.map((lesson) => {
                  const isCurrent = lesson.id === currentLesson.id;
                  const mastered = lesson.vocabulary.filter((v) =>
                    progress.masteredWordIds.includes(v.id)
                  ).length;
                  const done = progress.completedLessonIds.includes(lesson.id);

                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => handleSelectLesson(lesson.id)}
                      className={`w-full text-left px-4 py-3 transition-colors flex items-start justify-between gap-2 cursor-pointer ${
                        isCurrent ? 'bg-[#C83E31]/[0.06]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                          <span
                            className={`font-mono font-medium ${
                              isCurrent ? 'text-[#C83E31]' : 'text-slate-600'
                            }`}
                          >
                            {String(lesson.id).padStart(2, '0')}
                          </span>
                          <span className="truncate">{lesson.theme}</span>
                        </div>
                        <p
                          className={`font-serif-sc text-sm mt-0.5 truncate ${
                            isCurrent ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'
                          }`}
                        >
                          {lesson.titleCn}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {lesson.titleEn}
                        </p>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1 pt-0.5">
                        {done ? (
                          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                        ) : (
                          <span className="text-[11px] font-mono tabular-nums text-slate-400">
                            {mastered}/{lesson.vocabulary.length}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* Active Lesson Workspace */}
            <div className="flex-1 min-w-0 w-full space-y-6">
              {/* Mobile Lesson Selector Strip */}
              <div className="lg:hidden bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between gap-3">
                <select
                  aria-label="选择课程 Select lesson"
                  value={currentLessonId}
                  onChange={(e) => handleSelectLesson(Number(e.target.value))}
                  className="flex-1 min-w-0 px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900"
                >
                  {HSK3_LESSONS.map((l) => (
                    <option key={l.id} value={l.id}>
                      第 {l.id} 课 Lesson {l.id} · {l.titleCn} ({l.titleEn})
                    </option>
                  ))}
                </select>
              </div>

              {/* Lesson Title Card */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 space-y-5">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="font-mono font-medium text-[#C83E31]">
                        第 {currentLesson.id} 课 · Lesson {currentLesson.id}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{currentLesson.theme}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        生词 Vocab {lessonMasteredCount}/{currentLesson.vocabulary.length}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{currentLesson.texts.length} Texts</span>
                      <span aria-hidden="true">·</span>
                      <span>{currentLesson.grammar.length} Grammar</span>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                      <h1 className="font-serif-sc text-2xl sm:text-3xl font-semibold text-slate-900">
                        {currentLesson.titleCn}
                      </h1>
                      <button
                        type="button"
                        onClick={() =>
                          void speakChinese(currentLesson.titleCn, {
                            gender: progress.voiceGender,
                            rate: progress.speechRate,
                            isWord: false,
                            onError: (msg) => setTtsError(msg),
                          })
                        }
                        aria-label="朗读课题"
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-[#C83E31] hover:border-slate-300 transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-sm font-mono text-slate-500">{currentLesson.titlePinyin}</p>
                    <p className="text-sm text-slate-600">{currentLesson.titleEn}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleLessonComplete(currentLesson.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isLessonCompleted
                          ? 'border-[#0F766E] bg-[#0F766E] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isLessonCompleted ? '已完成 · Completed' : '标记完成 · Mark Complete'}</span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={currentLesson.id <= 1}
                        onClick={() => handleSelectLesson(currentLesson.id - 1)}
                        aria-label="上一课 Previous lesson"
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={currentLesson.id >= 20}
                        onClick={() => handleSelectLesson(currentLesson.id + 1)}
                        aria-label="下一课 Next lesson"
                        className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Lesson Workspace Tabs */}
                <div className="pt-4 border-t border-slate-100 flex items-center gap-1.5 overflow-x-auto">
                  {(
                    [
                      ['texts', `课文对话 Texts (${currentLesson.texts.length})`],
                      ['vocab', `生词与闪卡 Vocab (${currentLesson.vocabulary.length})`],
                      ['grammar', `语言点讲解 Grammar (${currentLesson.grammar.length})`],
                      ['drills', `课后操练 Drills (${currentLesson.drills.length})`],
                    ] as const
                  ).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      onClick={() => setActiveTab(tabKey)}
                      className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeTab === tabKey
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Active Module Content */}
              {activeTab === 'texts' && (
                <TextReaderView
                  lesson={currentLesson}
                  masteredWordIds={progress.masteredWordIds}
                  onToggleMastered={handleToggleMastered}
                  voiceGender={progress.voiceGender}
                  dialogueAutoGender={progress.dialogueAutoGender}
                  speechRate={progress.speechRate}
                  onChangeVoiceGender={handleChangeVoiceGender}
                  onToggleDialogueAutoGender={handleToggleDialogueAutoGender}
                  onChangeSpeechRate={handleChangeSpeechRate}
                  onTtsError={(msg) => setTtsError(msg)}
                />
              )}

              {activeTab === 'vocab' && (
                <VocabStudioView
                  lesson={currentLesson}
                  masteredWordIds={progress.masteredWordIds}
                  bookmarkedWordIds={progress.bookmarkedWordIds}
                  onToggleMastered={handleToggleMastered}
                  onToggleBookmark={handleToggleBookmark}
                  voiceGender={progress.voiceGender}
                  speechRate={progress.speechRate}
                  onChangeVoiceGender={handleChangeVoiceGender}
                  onChangeSpeechRate={handleChangeSpeechRate}
                  onTtsError={(msg) => setTtsError(msg)}
                />
              )}

              {activeTab === 'grammar' && (
                <GrammarExplorerView
                  lesson={currentLesson}
                  onSelectLesson={(id) => handleSelectLesson(id, 'grammar')}
                  voiceGender={progress.voiceGender}
                  speechRate={progress.speechRate}
                  onChangeVoiceGender={handleChangeVoiceGender}
                  onChangeSpeechRate={handleChangeSpeechRate}
                  onTtsError={(msg) => setTtsError(msg)}
                />
              )}

              {activeTab === 'drills' && (
                <PracticeDrillsView
                  lesson={currentLesson}
                  bestScore={progress.drillBestScores[currentLesson.id]}
                  onRecordScore={handleRecordDrillScore}
                  voiceGender={progress.voiceGender}
                  dialogueAutoGender={progress.dialogueAutoGender}
                  speechRate={progress.speechRate}
                  onChangeVoiceGender={handleChangeVoiceGender}
                  onChangeSpeechRate={handleChangeSpeechRate}
                  onTtsError={(msg) => setTtsError(msg)}
                />
              )}
            </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            HSK 3 标准教程交互学习平台 · Complete Book 3 Interactive Study Guide (Lessons 1–20)
          </span>
          <span>学习进度自动保存于本地浏览器 · Progress auto-saved locally</span>
        </div>
      </footer>
    </div>
  );
}

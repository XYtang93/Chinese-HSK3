import { StudyProgress } from '../data/types';

const STORAGE_KEY = 'hsk3_standard_course_progress_v1';

const DEFAULT_PROGRESS: StudyProgress = {
  masteredWordIds: [],
  completedLessonIds: [],
  drillBestScores: {},
  bookmarkedWordIds: [],
  voiceGender: 'female',
  dialogueAutoGender: true,
  speechRate: 1.0,
};

export function loadProgress(): StudyProgress {
  if (typeof window === 'undefined') return DEFAULT_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<StudyProgress>;
    return {
      masteredWordIds: Array.isArray(parsed.masteredWordIds) ? parsed.masteredWordIds : [],
      completedLessonIds: Array.isArray(parsed.completedLessonIds) ? parsed.completedLessonIds : [],
      drillBestScores:
        parsed.drillBestScores && typeof parsed.drillBestScores === 'object'
          ? parsed.drillBestScores
          : {},
      bookmarkedWordIds: Array.isArray(parsed.bookmarkedWordIds) ? parsed.bookmarkedWordIds : [],
      voiceGender: parsed.voiceGender === 'male' ? 'male' : 'female',
      dialogueAutoGender:
        typeof parsed.dialogueAutoGender === 'boolean' ? parsed.dialogueAutoGender : true,
      speechRate:
        typeof parsed.speechRate === 'number' && parsed.speechRate >= 0.7 && parsed.speechRate <= 1.2
          ? parsed.speechRate
          : 1.0,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveProgress(progress: StudyProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

import { EXTRA_DRILLS_1_TO_10 } from './extra_drills_1_10';
import { EXTRA_DRILLS_11_TO_20 } from './extra_drills_11_20';
import { lessons1To5 } from './lessons_1_5';
import { lessons6To10 } from './lessons_6_10';
import { lessons11To15 } from './lessons_11_15';
import { lessons16To20 } from './lessons_16_20';
import { DrillType, Lesson, VocabItem } from './types';

const EXTRA_DRILLS_BY_LESSON: Record<number, Lesson['drills']> = {
  ...EXTRA_DRILLS_1_TO_10,
  ...EXTRA_DRILLS_11_TO_20,
};

const DRILL_TYPE_ORDER: Record<DrillType, number> = {
  dialogue_qa: 0,
  dialogue_tf: 1,
  fill: 2,
  choice: 3,
  order: 4,
};

const RAW_LESSONS: Lesson[] = [
  ...lessons1To5,
  ...lessons6To10,
  ...lessons11To15,
  ...lessons16To20,
];

export const HSK3_LESSONS: Lesson[] = RAW_LESSONS.map((lesson) => {
  const combined = [...lesson.drills, ...(EXTRA_DRILLS_BY_LESSON[lesson.id] ?? [])]
    .map((drill) => ({
      ...drill,
      lessonId: lesson.id,
    }))
    .sort((a, b) => DRILL_TYPE_ORDER[a.type] - DRILL_TYPE_ORDER[b.type]);

  return {
    ...lesson,
    drills: combined,
  };
});

export interface IndexedVocab extends VocabItem {
  lessonId: number;
  lessonTitle: string;
}

export const ALL_HSK3_VOCAB: IndexedVocab[] = HSK3_LESSONS.flatMap((lesson) =>
  lesson.vocabulary.map((item) => ({
    ...item,
    lessonId: lesson.id,
    lessonTitle: lesson.titleCn,
  }))
);

export const TOTAL_TEXT_COUNT = HSK3_LESSONS.reduce((acc, l) => acc + l.texts.length, 0);
export const TOTAL_GRAMMAR_COUNT = HSK3_LESSONS.reduce((acc, l) => acc + l.grammar.length, 0);
export const TOTAL_DRILL_COUNT = HSK3_LESSONS.reduce((acc, l) => acc + l.drills.length, 0);

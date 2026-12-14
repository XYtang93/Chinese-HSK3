export interface VocabExample {
  cn: string;
  pinyin: string;
  en: string;
}

export interface VocabItem {
  id: string;
  hanzi: string;
  pinyin: string;
  pos: string;
  meaningCn: string;
  meaningEn: string;
  textRef: number;
  example: VocabExample;
}

export interface DialogueLine {
  speaker?: string;
  cn: string;
  pinyin: string;
  en: string;
}

export interface LessonText {
  index: number;
  title: string;
  setting: string;
  lines: DialogueLine[];
  newWordIds: string[];
}

export interface GrammarPoint {
  id: string;
  title: string;
  formula: string;
  slots: string[];
  explanationCn: string;
  explanationEn: string;
  examples: VocabExample[];
  commonMistake: {
    wrong: string;
    right: string;
    noteCn: string;
    noteEn: string;
  };
}

export type DrillType = 'dialogue_qa' | 'dialogue_tf' | 'fill' | 'order' | 'choice';

export interface DrillQuestion {
  id: string;
  type: DrillType;
  lessonId?: number;
  textRef?: number;
  prompt: string;
  promptSub?: string;
  options?: string[];
  tokens?: string[];
  answer: string;
  explanation: string;
}

export interface Lesson {
  id: number;
  titleCn: string;
  titlePinyin: string;
  titleEn: string;
  theme: string;
  vocabulary: VocabItem[];
  texts: LessonText[];
  grammar: GrammarPoint[];
  drills: DrillQuestion[];
}

export interface StudyProgress {
  masteredWordIds: string[];
  completedLessonIds: number[];
  drillBestScores: Record<number, number>;
  bookmarkedWordIds: string[];
  voiceGender: 'female' | 'male';
  dialogueAutoGender: boolean;
  speechRate: number;
}

export type VoiceGender = 'female' | 'male';

const FEMALE_SPEAKERS = new Set([
  '小丽',
  '妈妈',
  '周太太',
  '女儿',
  '李老师',
  '秘书',
  '服务员',
  '老师',
  '阿姨',
  '奶奶',
]);

const MALE_SPEAKERS = new Set([
  '小刚',
  '儿子',
  '周明',
  '周经理',
  '小周',
  '大山',
  '马可',
  '医生',
  '同事',
  '学生',
  '病人',
  '叔叔',
  '爷爷',
  '司机',
  '经理',
]);

export function resolveSpeakerGender(
  speaker: string | undefined,
  fallbackGender: VoiceGender,
  context?: { lessonId?: number; textIndex?: number }
): VoiceGender {
  if (!speaker) {
    return fallbackGender;
  }

  const trimmed = speaker.trim();
  if (FEMALE_SPEAKERS.has(trimmed)) return 'female';
  if (MALE_SPEAKERS.has(trimmed)) return 'male';

  // Special case: Lesson 5 Text 3 where speaker A talks about wearing skirts
  if (context?.lessonId === 5 && context?.textIndex === 3) {
    return 'female';
  }
  // Special case: Lesson 9 Text 1 where speaker B is Marco (马可)
  if (context?.lessonId === 9 && context?.textIndex === 1) {
    return trimmed === 'B' ? 'male' : 'female';
  }

  // Generic A / B dialogues: pair A and B with contrasting male/female voices
  if (trimmed === 'A') return 'female';
  if (trimmed === 'B') return 'male';

  return fallbackGender;
}

export function formatGenderLabel(gender: VoiceGender): string {
  return gender === 'male' ? '男声 Male' : '女声 Female';
}

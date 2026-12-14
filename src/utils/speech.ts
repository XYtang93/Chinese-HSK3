import { VoiceGender } from './speakerGender';

let activeAudio: HTMLAudioElement | null = null;
let activeRequestId = 0;

// In-memory Blob URL cache keyed by gender + word/sentence flag + text
const audioUrlCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

// Remember if cloud TTS is unavailable in the current environment so we don't spam failed requests
let cloudTtsUnavailableReason: string | null = null;
let hasShownFallbackNotice = false;
let cachedSystemVoices: SpeechSynthesisVoice[] = [];

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const loadVoices = () => {
    const list = window.speechSynthesis.getVoices();
    if (list.length > 0) {
      cachedSystemVoices = list;
    }
  };
  loadVoices();
  window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
}

class TtsApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function base64ToWavUrl(base64: string, mimeType = 'audio/wav'): string {
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}

async function fetchTtsAudioUrl(
  text: string,
  gender: VoiceGender,
  isWord: boolean
): Promise<string> {
  const cleanText = text.trim();
  const cacheKey = `${gender}:${isWord ? 'w' : 's'}:${cleanText}`;

  const existing = audioUrlCache.get(cacheKey);
  if (existing) return existing;

  const pending = inFlightRequests.get(cacheKey);
  if (pending) return pending;

  const promise = (async () => {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleanText,
        gender,
        isWord,
      }),
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const rawBody = await res.text();

    if (!contentType.includes('application/json')) {
      throw new TtsApiError(res.status || 404, 'NON_JSON_RESPONSE');
    }

    let data: {
      audioBase64?: string;
      mimeType?: string;
      error?: string;
      code?: number;
    };

    try {
      data = JSON.parse(rawBody);
    } catch {
      throw new TtsApiError(res.status || 500, 'NON_JSON_RESPONSE');
    }

    if (!res.ok || !data.audioBase64) {
      throw new TtsApiError(
        data.code || res.status,
        data.error || `语音合成服务暂不可用 (${res.status})`
      );
    }

    const url = base64ToWavUrl(data.audioBase64, data.mimeType || 'audio/wav');
    audioUrlCache.set(cacheKey, url);
    return url;
  })().finally(() => {
    inFlightRequests.delete(cacheKey);
  });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

const MALE_VOICE_HINTS = [
  'yunxi',
  'yunjian',
  'yunyang',
  'yunze',
  'yunhao',
  'kangkang',
  'binbin',
  'male',
  '男',
];

const FEMALE_VOICE_HINTS = [
  'xiaoxiao',
  'xiaoyi',
  'xiaohan',
  'xiaomeng',
  'xiaomo',
  'xiaorui',
  'xiaoxuan',
  'huihui',
  'yaoyao',
  'tingting',
  'ting-ting',
  'lili',
  'meijia',
  'sinji',
  'yushu',
  'female',
  '女',
];

function scoreChineseVoice(voice: SpeechSynthesisVoice, targetGender: VoiceGender): number {
  const name = voice.name.toLowerCase();
  const lang = voice.lang.toLowerCase();
  let score = 0;

  // Prefer Mainland Mandarin (zh-CN)
  if (lang === 'zh-cn' || lang === 'cmn-hans-cn') score += 40;
  else if (lang.startsWith('zh')) score += 10;

  // Strongly prefer neural / natural / high-quality platform voices
  if (name.includes('natural') || name.includes('online') || name.includes('neural')) score += 120;
  if (name.includes('google')) score += 75;
  if (name.includes('enhanced') || name.includes('premium') || name.includes('siri')) score += 65;
  if (
    name.includes('xiaoxiao') ||
    name.includes('yunxi') ||
    name.includes('yunjian') ||
    name.includes('tingting') ||
    name.includes('ting-ting')
  ) {
    score += 45;
  }

  // Penalize robotic legacy synthesizers
  if (name.includes('espeak') || name.includes('compact')) score -= 120;

  // Gender matching
  const targetHints = targetGender === 'male' ? MALE_VOICE_HINTS : FEMALE_VOICE_HINTS;
  const oppositeHints = targetGender === 'male' ? FEMALE_VOICE_HINTS : MALE_VOICE_HINTS;

  if (targetHints.some((h) => name.includes(h))) score += 80;
  if (oppositeHints.some((h) => name.includes(h))) score -= 40;

  return score;
}

function pickLocalChineseVoice(gender: VoiceGender): {
  voice: SpeechSynthesisVoice | null;
  matchedDistinctGender: boolean;
} {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return { voice: null, matchedDistinctGender: false };
  }
  const voices =
    cachedSystemVoices.length > 0
      ? cachedSystemVoices
      : window.speechSynthesis.getVoices();

  const zhVoices = voices.filter((v) => {
    const l = v.lang.toLowerCase();
    return l.startsWith('zh') || l.startsWith('cmn');
  });

  if (zhVoices.length === 0) {
    return { voice: null, matchedDistinctGender: false };
  }

  const ranked = [...zhVoices].sort(
    (a, b) => scoreChineseVoice(b, gender) - scoreChineseVoice(a, gender)
  );
  const best = ranked[0];
  const targetHints = gender === 'male' ? MALE_VOICE_HINTS : FEMALE_VOICE_HINTS;
  const matchedDistinctGender = targetHints.some((h) =>
    best.name.toLowerCase().includes(h)
  );

  return { voice: best, matchedDistinctGender };
}

function speakWithBrowserFallback(
  text: string,
  requestId: number,
  options?: {
    gender?: VoiceGender;
    rate?: number;
    isWord?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (msg: string) => void;
  }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (requestId === activeRequestId) {
      options?.onError?.('当前浏览器不支持语音朗读功能。');
    }
    return;
  }

  const gender = options?.gender ?? 'female';
  const baseRate = options?.rate ?? 1.0;

  const startUtterance = () => {
    if (requestId !== activeRequestId) return;

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'zh-CN';
    // Natural, unhurried, full-syllable pacing
    const targetRate = options?.isWord ? baseRate * 0.88 : baseRate * 0.92;
    utterance.rate = Math.max(0.72, Math.min(1.0, targetRate));
    utterance.volume = 1.0;

    const { voice, matchedDistinctGender } = pickLocalChineseVoice(gender);
    if (voice) {
      utterance.voice = voice;
    }

    // Keep pitch shift ultra-subtle so tone stays smooth and never metallic/robotic
    if (!matchedDistinctGender) {
      utterance.pitch = gender === 'male' ? 0.93 : 1.03;
    } else {
      utterance.pitch = 1.0;
    }

    utterance.onstart = () => {
      if (requestId === activeRequestId) {
        options?.onStart?.();
      }
    };

    utterance.onend = () => {
      if (requestId === activeRequestId) {
        options?.onEnd?.();
      }
    };

    utterance.onerror = () => {
      if (requestId === activeRequestId) {
        options?.onEnd?.();
      }
    };

    options?.onStart?.();
    window.speechSynthesis.speak(utterance);
  };

  // Delay slightly after cancel() so the opening syllable is never clipped
  window.setTimeout(startUtterance, 45);
}

export function stopSpeech(): void {
  activeRequestId += 1;
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
  }
}

export function resetCloudTtsAvailability(): void {
  cloudTtsUnavailableReason = null;
  hasShownFallbackNotice = false;
}

export function prefetchChinese(
  text: string,
  options?: {
    gender?: VoiceGender;
    isWord?: boolean;
  }
): void {
  if (cloudTtsUnavailableReason) return;
  const clean = text.trim();
  if (!clean) return;
  const gender = options?.gender ?? 'female';
  const isWord = options?.isWord ?? false;
  void fetchTtsAudioUrl(clean, gender, isWord).catch(() => {
    // Ignore prefetch errors
  });
}

export async function speakChinese(
  text: string,
  options?: {
    gender?: VoiceGender;
    rate?: number;
    isWord?: boolean;
    onLoading?: () => void;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (errorMessage: string) => void;
  }
): Promise<void> {
  const cleanText = text.trim();
  if (!cleanText) return;

  stopSpeech();
  const requestId = activeRequestId;
  const gender = options?.gender ?? 'female';
  const rate = options?.rate ?? 1.0;
  const isWord = options?.isWord ?? cleanText.length <= 6;

  if (cloudTtsUnavailableReason) {
    speakWithBrowserFallback(cleanText, requestId, options);
    return;
  }

  try {
    options?.onLoading?.();
    const audioUrl = await fetchTtsAudioUrl(cleanText, gender, isWord);

    if (requestId !== activeRequestId) {
      return;
    }

    const audio = new Audio(audioUrl);
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    activeAudio = audio;

    audio.onended = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      if (requestId === activeRequestId) {
        options?.onEnd?.();
      }
    };

    audio.onerror = () => {
      if (activeAudio === audio) {
        activeAudio = null;
      }
      if (requestId === activeRequestId) {
        options?.onError?.('音频播放失败，请重试。');
      }
    };

    options?.onStart?.();
    await audio.play();
  } catch (err: unknown) {
    if (requestId !== activeRequestId) {
      return;
    }

    const isNonJsonHtml =
      err instanceof TtsApiError && err.message === 'NON_JSON_RESPONSE';
    const isPermissionOrQuotaError =
      err instanceof TtsApiError &&
      (err.status === 403 || err.status === 404 || err.status === 429);

    if (isNonJsonHtml) {
      cloudTtsUnavailableReason =
        '当前预览环境未启用云端语音接口，已自动使用本地中文男女声朗读（推荐使用 Edge 或 Chrome 浏览器以获得更自然饱满的在线语音）。';
      if (!hasShownFallbackNotice) {
        hasShownFallbackNotice = true;
        options?.onError?.(cloudTtsUnavailableReason);
      }
      speakWithBrowserFallback(cleanText, requestId, options);
      return;
    }

    if (isPermissionOrQuotaError) {
      cloudTtsUnavailableReason =
        '当前项目的 Gemini API 尚未开通计费层，已自动切换为本地中文语音朗读；如需体验最饱满自然的云端 AI 播音员音色，请在 Settings > Secrets 中配置已开通计费的 Gemini API 密钥。';
      if (!hasShownFallbackNotice) {
        hasShownFallbackNotice = true;
        options?.onError?.(cloudTtsUnavailableReason);
      }
      speakWithBrowserFallback(cleanText, requestId, options);
      return;
    }

    const msg =
      err instanceof Error ? err.message : '云端语音服务暂时不可用，已切换本地朗读。';
    options?.onError?.(msg);
    speakWithBrowserFallback(cleanText, requestId, options);
  }
}

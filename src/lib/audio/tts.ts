'use client';

export function isTtsSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

export function stopSpeaking(): void {
  if (!isTtsSupported()) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore browser speechSynthesis errors
  }
}

function sanitizeSpeechText(raw: string): string {
  return raw
    // Replace fill-in-the-blank underscores so TTS pauses naturally instead of reading "underscore"
    .replace(/_{2,}/g, ' ... ')
    // Strip markdown decorators if any
    .replace(/[*`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) {
    return null;
  }
  return (
    voices.find((v) => v.lang === 'en-US' && /google|natural|samantha|aria|jenny/i.test(v.name)) ??
    voices.find((v) => v.lang === 'en-US') ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
    null
  );
}

/**
 * Speaks English text clearly for Grade-6 learners (en-US, rate 0.9) with safe fallback.
 */
export function speakEnglish(text: string): boolean {
  if (!isTtsSupported()) {
    return false;
  }

  const cleaned = sanitizeSpeechText(text);
  if (!cleaned) {
    return false;
  }

  try {
    window.speechSynthesis.cancel();

    const utterance = new window.SpeechSynthesisUtterance(cleaned);
    utterance.lang = 'en-US';
    utterance.rate = 0.9;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const chosenVoice = pickEnglishVoice(voices);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
    }

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

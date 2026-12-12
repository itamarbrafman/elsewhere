'use client';

import { useEffect, useState } from 'react';

function localVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices().filter((voice) => voice.localService);
  const language = navigator.language.split('-')[0];
  return voices.find((voice) => voice.lang.startsWith(language ?? 'en')) ?? voices[0] ?? null;
}

/**
 * Reads text aloud with an on-device voice only. Online voices (Chrome's "Google" voices) would send the story to a
 * server, so when the browser has no local voice the feature stays hidden.
 */
export function useReadAloud() {
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const pick = () => setVoice(localVoice());
    pick();
    window.speechSynthesis.addEventListener('voiceschanged', pick);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', pick);
      window.speechSynthesis.cancel();
    };
  }, []);

  function speak(paragraphs: string[]) {
    if (!voice) return;
    window.speechSynthesis.cancel();
    paragraphs.forEach((paragraph, index) => {
      const utterance = new SpeechSynthesisUtterance(paragraph);
      utterance.voice = voice;
      utterance.rate = 0.88;
      if (index === 0) utterance.onstart = () => setSpeaking(true);
      if (index === paragraphs.length - 1) {
        utterance.onend = () => setSpeaking(false);
        utterance.onerror = () => setSpeaking(false);
      }
      window.speechSynthesis.speak(utterance);
    });
  }

  function stop() {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  return { available: voice !== null, speaking, speak, stop };
}

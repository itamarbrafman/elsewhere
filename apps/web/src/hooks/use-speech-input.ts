'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type Recognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionConstructor(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const speechWindow = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition ?? null;
}

const noSubscription = () => () => undefined;

/**
 * Dictation through the browser's built-in speech recognition. Availability and privacy depend on the browser:
 * Chrome sends audio to Google's servers, Safari can transcribe on the device.
 */
export function useSpeechInput(onFinalText: (text: string) => void) {
  const supported = useSyncExternalStore(noSubscription, () => recognitionConstructor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const onFinal = useRef(onFinalText);

  useEffect(() => {
    onFinal.current = onFinalText;
  });

  useEffect(() => () => recognition.current?.stop(), []);

  function start() {
    const Constructor = recognitionConstructor();
    if (!Constructor || listening) return;
    const instance = new Constructor();
    instance.continuous = true;
    instance.interimResults = true;
    instance.lang = navigator.language;
    instance.onresult = (event) => {
      let pending = '';
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]!;
        if (result.isFinal) onFinal.current(result[0].transcript.trim());
        else pending += result[0].transcript;
      }
      setInterim(pending);
    };
    instance.onerror = (event) => {
      setError(event.error === 'not-allowed' ? 'Microphone access was blocked.' : 'Dictation stopped. You can type instead.');
    };
    instance.onend = () => {
      setListening(false);
      setInterim('');
    };
    recognition.current = instance;
    setError(null);
    setListening(true);
    instance.start();
  }

  function stop() {
    recognition.current?.stop();
  }

  return { supported, listening, interim, error, start, stop };
}

export function appendDictation(current: string, addition: string): string {
  if (!addition) return current;
  return current.trim() ? `${current.trimEnd()} ${addition}` : addition;
}

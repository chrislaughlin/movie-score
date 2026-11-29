import { useCallback, useEffect, useRef, useState } from 'react';

function recognitionCtor(): (new () => SpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function useSpeech(onFinal: (phrases: string[]) => void) {
  const onFinalRef = useRef(onFinal);
  const recRef = useRef<SpeechRecognition | null>(null);
  const finalRef = useRef(false);
  const latestRef = useRef('');
  const [supported, setSupported] = useState(() => recognitionCtor() != null);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    onFinalRef.current = onFinal;
  }, [onFinal]);

  useEffect(() => {
    return () => recRef.current?.abort();
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setSupported(false);
      setError('Speech recognition isn’t available in this browser. Type the title instead.');
      return;
    }
    recRef.current?.abort();
    finalRef.current = false;
    latestRef.current = '';
    const recognition = new Ctor();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 5;
    recognition.onstart = () => {
      setListening(true);
      setError(null);
      setInterim('');
    };
    recognition.onresult = (event) => {
      let text = '';
      for (let index = 0; index < event.results.length; index += 1) {
        text += event.results[index]?.[0]?.transcript ?? '';
      }
      const heard = text.trim();
      latestRef.current = heard;
      setInterim(heard);
      const last = event.results[event.results.length - 1];
      if (!last?.isFinal) return;
      const phrases: string[] = [];
      for (let index = 0; index < last.length; index += 1) {
        const phrase = last[index]?.transcript?.trim();
        if (phrase) phrases.push(phrase);
      }
      if (!phrases.length && heard) phrases.push(heard);
      if (!phrases.length) return;
      finalRef.current = true;
      onFinalRef.current(phrases);
    };
    recognition.onerror = (event) => {
      if (event.error === 'aborted') return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Microphone permission was denied. Type the title instead.');
      } else if (event.error === 'no-speech') {
        setError('Didn’t catch that. Try again, or type the title.');
      } else if (event.error === 'audio-capture') {
        setError('No microphone was found. Type the title instead.');
      } else if (event.error === 'network') {
        setError('Speech recognition needs a network connection. Type the title instead.');
      } else {
        setError('Speech recognition didn’t work. Type the title instead.');
      }
    };
    recognition.onend = () => {
      setListening(false);
      if (!finalRef.current && latestRef.current) {
        finalRef.current = true;
        onFinalRef.current([latestRef.current]);
      }
    };
    recRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
      setError('Speech recognition didn’t start. Type the title instead.');
    }
  }, []);

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  return { supported, listening, interim, error, start, stop };
}

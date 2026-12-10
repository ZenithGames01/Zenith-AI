import { useEffect, useRef, useState } from "react";

type SpokenResult = {
  readonly isFinal: boolean;
  readonly 0?: { readonly transcript: string };
};
type Speech = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult:
    | ((event: {
        resultIndex: number;
        results: ArrayLike<SpokenResult>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Speech;
  webkitSpeechRecognition?: new () => Speech;
};

function browserRecognition() {
  if (typeof window === "undefined" || !window.isSecureContext)
    return undefined;
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function detach(speech: Speech) {
  speech.onresult = null;
  speech.onerror = null;
  speech.onend = null;
}

export function useVoiceInput() {
  const recognition = useRef<Speech | null>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const supported = Boolean(browserRecognition());

  useEffect(
    () => () => {
      const speech = recognition.current;
      if (speech) {
        detach(speech);
        speech.abort();
        recognition.current = null;
      }
    },
    [],
  );

  function toggle(onText: (value: string) => void) {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const Constructor = browserRecognition();
    if (!Constructor) return;
    setError("");
    const speech = new Constructor();
    speech.lang = navigator.language || "en";
    speech.continuous = true;
    speech.interimResults = false;
    recognition.current = speech;
    function finish() {
      if (recognition.current !== speech) return;
      detach(speech);
      recognition.current = null;
      setListening(false);
    }
    speech.onresult = ({ results, resultIndex }) => {
      const words: string[] = [];
      for (let index = resultIndex; index < results.length; index++) {
        const result = results[index];
        const text = result?.isFinal && result[0]?.transcript.trim();
        if (text) words.push(text);
      }
      if (words.length) onText(words.join(" "));
    };
    speech.onend = finish;
    speech.onerror = ({ error: reason }) => {
      if (reason !== "aborted")
        setError(
          reason === "not-allowed" || reason === "service-not-allowed"
            ? "Microphone access is blocked in your browser."
            : reason === "no-speech"
              ? "No speech was detected. You can try again."
              : "Voice input is unavailable. You can still type your message.",
        );
      finish();
    };
    try {
      speech.start();
      setListening(true);
    } catch {
      finish();
      setError("Voice input could not start.");
    }
  }
  return { supported, listening, error, toggle };
}

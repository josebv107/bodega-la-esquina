let yapeAudioCtx: AudioContext | null = null;

/**
 * Emite un timbre alegre de 3 notas + vibración cuando llega un Yape en tiempo real.
 */
export function playYapeChime(): void {
  if (typeof window === "undefined") return;

  try {
    if ("vibrate" in navigator) {
      navigator.vibrate([100, 60, 140]);
    }
  } catch {
    // Algunos navegadores bloquean vibrate sin interacción previa
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    if (!yapeAudioCtx || yapeAudioCtx.state === "closed") {
      yapeAudioCtx = new AudioCtx();
    }
    if (yapeAudioCtx.state === "suspended") {
      void yapeAudioCtx.resume();
    }

    const now = yapeAudioCtx.currentTime;
    const notes = [
      { freq: 659.25, start: 0, dur: 0.14 }, // Mi5
      { freq: 880, start: 0.12, dur: 0.14 }, // La5
      { freq: 1174.66, start: 0.24, dur: 0.24 }, // Re6
    ];

    for (const note of notes) {
      const osc = yapeAudioCtx.createOscillator();
      const gain = yapeAudioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.16, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.start + note.dur);

      osc.connect(gain);
      gain.connect(yapeAudioCtx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.02);
    }
  } catch {
    // Ignorar si el navegador bloquea autoplay de audio
  }
}

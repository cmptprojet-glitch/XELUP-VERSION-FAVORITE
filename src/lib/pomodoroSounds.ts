export interface PomodoroSoundOption {
  id: number;
  name: string;
  subtitle: string;
}

export const POMODORO_SOUNDS: PomodoroSoundOption[] = [
  { id: 1, name: "Carillon cristallin", subtitle: "Deux notes pures et douces" },
  { id: 2, name: "Bol tibétain", subtitle: "Résonance grave apaisante" },
  { id: 3, name: "Accord majeur", subtitle: "Triade harmonieuse Do-Mi-Sol" },
  { id: 4, name: "Harpe ascendante", subtitle: "Arpège lumineux sur 4 notes" },
  { id: 5, name: "Note de piano", subtitle: "Attaque feutrée et descente longue" },
  { id: 6, name: "Cloche d'étude", subtitle: "Timbre académique classique" },
];

function playTone(
  ac: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = "sine",
  peakGain = 0.11
) {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime + startOffset);
  const t = ac.currentTime + startOffset;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(peakGain, t + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

export function playPomodoroSound(soundId: number): void {
  try {
    const Ctx = window.AudioContext;
    if (!Ctx) return;
    const ac = new Ctx();
    const id = Math.max(1, Math.min(6, Math.round(soundId)));

    switch (id) {
      case 1: // Carillon cristallin
        playTone(ac, 659.25, 0, 1.0, "sine", 0.12);
        playTone(ac, 987.77, 0.2, 1.15, "sine", 0.11);
        break;
      case 2: // Bol tibétain
        playTone(ac, 261.63, 0, 1.9, "sine", 0.13);
        playTone(ac, 523.25, 0.02, 1.4, "triangle", 0.05);
        break;
      case 3: // Accord majeur
        playTone(ac, 523.25, 0, 1.1, "sine", 0.09);
        playTone(ac, 659.25, 0.08, 1.1, "sine", 0.09);
        playTone(ac, 783.99, 0.16, 1.25, "sine", 0.09);
        break;
      case 4: // Harpe ascendante
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) =>
          playTone(ac, f, idx * 0.11, 0.9, "triangle", 0.085)
        );
        break;
      case 5: // Note de piano
        playTone(ac, 440, 0, 1.35, "triangle", 0.12);
        playTone(ac, 880, 0, 0.7, "sine", 0.045);
        break;
      case 6: // Cloche d'étude
        playTone(ac, 587.33, 0, 1.3, "sine", 0.12);
        playTone(ac, 1174.66, 0, 0.8, "sine", 0.05);
        playTone(ac, 880, 0.3, 1.1, "sine", 0.08);
        break;
    }

    window.setTimeout(() => {
      void ac.close().catch(() => {});
    }, 2400);
  } catch {
    /* Web Audio optional */
  }
}

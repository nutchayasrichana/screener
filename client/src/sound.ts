// A short "beep" made with the Web Audio API, so we don't need a sound file.
//
// Browsers block sound until the user has clicked or tapped the page once.
// unlockSound() must be called from such a click; after that playBeep() works.

let audio: AudioContext | null = null;

export function unlockSound(): void {
  audio ??= new AudioContext();
  void audio.resume();
}

export function playBeep(): void {
  if (audio?.state !== "running") return;
  const now = audio.currentTime;
  const oscillator = audio.createOscillator(); // makes the tone
  const gain = audio.createGain(); // controls the volume
  oscillator.frequency.value = 880; // a high "A" note
  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3); // fade out
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.3);
}

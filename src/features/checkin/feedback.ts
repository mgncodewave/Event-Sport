let context: AudioContext | null = null;

/** A short tone and a vibration: the agent looks at the crowd, not at the screen. Silent when the phone refuses. */
export function signal(kind: "ok" | "ko"): void {
  try {
    navigator.vibrate?.(kind === "ok" ? 80 : [120, 60, 120]);
  } catch {
    // Vibration is a comfort.
  }
  try {
    context ??= new AudioContext();
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.frequency.value = kind === "ok" ? 880 : 220;
    osc.connect(gain);
    gain.connect(context.destination);
    gain.gain.setValueAtTime(0.15, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (kind === "ok" ? 0.15 : 0.35));
    osc.start();
    osc.stop(context.currentTime + (kind === "ok" ? 0.15 : 0.35));
  } catch {
    // Sound is a comfort too.
  }
}

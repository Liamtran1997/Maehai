import { useSyncExternalStore } from "react";

/** The sound for a new order or slip. On unless this browser turned it off.
 * Browsers only allow sound after the page was touched once, so the player is made at a tap or key. */
const KEY = "maehai.admin.sound";
const RUNG = "maehai.admin.rung";
let player: AudioContext | null = null;
const listeners = new Set<() => void>();

function read(): boolean {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
let on = read();

function wake() {
  try { player ??= new AudioContext(); void player.resume(); } catch { /* no sound on this device: the message still shows */ }
}
// Every time, not once: a phone call or a locked screen stops the player.
for (const e of ["pointerdown", "keydown"]) window.addEventListener(e, () => { if (on && player?.state !== "running") wake(); });

function play() {
  if (!player) return;
  const start = player.currentTime;
  [880, 1175, 880, 1175].forEach((pitch, i) => {
    const tone = player!.createOscillator(), volume = player!.createGain(), at = start + i * 0.22;
    tone.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.35, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    tone.connect(volume).connect(player!.destination);
    tone.start(at); tone.stop(at + 0.21);
  });
}

/** Rings once for each piece of news, also when the back office is open in several tabs. */
export function ring(news: string) {
  try {
    if (localStorage.getItem(RUNG) === news) return;
    localStorage.setItem(RUNG, news);
  } catch { /* storage is blocked: ring in every tab */ }
  if (on) play();
}

export function setSound(to: boolean) {
  on = to;
  try { localStorage.setItem(KEY, to ? "on" : "off"); } catch { /* remembered until the page closes */ }
  listeners.forEach((f) => f());
  if (to) { wake(); play(); }                    // so they know what to listen for
}
export const useSound = () => useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => on);

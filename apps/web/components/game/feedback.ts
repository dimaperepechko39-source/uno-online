'use client';

import { useEffect, useRef } from 'react';
import type { TableState } from './GameTable';

/** Short sounds made in the browser (no audio files to download). */
type SoundName = 'card' | 'draw' | 'turn' | 'uno' | 'reverse' | 'win' | 'lose';

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(a: AudioContext, freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.12, slideTo?: number) {
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, a.currentTime + start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, a.currentTime + start + dur);
  g.gain.setValueAtTime(0.0001, a.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, a.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + dur);
  osc.connect(g).connect(a.destination);
  osc.start(a.currentTime + start);
  osc.stop(a.currentTime + start + dur + 0.02);
}

function noise(a: AudioContext, dur: number, gain = 0.08) {
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = a.createBufferSource();
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2200;
  const g = a.createGain();
  g.gain.value = gain;
  src.buffer = buf;
  src.connect(filter).connect(g).connect(a.destination);
  src.start();
}

export function playSound(name: SoundName) {
  const a = audio();
  if (!a) return;
  switch (name) {
    case 'card':
      noise(a, 0.09, 0.1);
      tone(a, 520, 0, 0.08, 'triangle', 0.05);
      break;
    case 'draw':
      noise(a, 0.14, 0.06);
      tone(a, 300, 0, 0.12, 'triangle', 0.04, 220);
      break;
    case 'turn':
      tone(a, 660, 0, 0.12, 'sine', 0.1);
      tone(a, 880, 0.12, 0.18, 'sine', 0.1);
      break;
    case 'uno':
      tone(a, 523, 0, 0.1, 'square', 0.06);
      tone(a, 784, 0.1, 0.22, 'square', 0.06);
      break;
    case 'reverse':
      tone(a, 700, 0, 0.18, 'sawtooth', 0.04, 350);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone(a, f, i * 0.12, 0.25, 'triangle', 0.1));
      break;
    case 'lose':
      [440, 392, 330].forEach((f, i) => tone(a, f, i * 0.16, 0.28, 'triangle', 0.08));
      break;
  }
}

export interface FeedbackOptions {
  sound: boolean;
  notify: boolean;
  /** Texts for the "your turn" notification. */
  notifyTitle: string;
  notifyBody: string;
}

/**
 * Sounds for what happens on the table and, while the tab is in the background,
 * a browser notification and a blinking tab title when it is the player's turn.
 * Works from table changes, so the demo, online games and replays all get it.
 */
export function useGameFeedback(table: TableState | null, meId: string, dealing: boolean, opts: FeedbackOptions) {
  const prev = useRef<TableState | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  useEffect(() => {
    const before = prev.current;
    prev.current = table;
    if (!table || !before || dealing) return;
    const o = optsRef.current;
    const myTurn = table.currentPlayerId === meId && table.phase !== 'finished';
    const wasMyTurn = before.currentPlayerId === meId && before.phase !== 'finished';

    if (o.sound) {
      if (table.phase === 'finished' && before.phase !== 'finished') playSound(table.winnerId === meId ? 'win' : 'lose');
      else if (table.discardTop.at(-1)?.id !== before.discardTop.at(-1)?.id) {
        playSound(table.direction !== before.direction ? 'reverse' : 'card');
      } else if (table.hand.length > before.hand.length) playSound('draw');
      const unoNow = table.seats.find((s) => s.unoCalled && !before.seats.find((b) => b.id === s.id)?.unoCalled);
      if (unoNow) playSound('uno');
      if (myTurn && !wasMyTurn) setTimeout(() => playSound('turn'), 150);
    }

    if (o.notify && myTurn && !wasMyTurn && document.hidden) {
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const n = new Notification(o.notifyTitle, { body: o.notifyBody, tag: 'uno-turn', icon: '/icon.svg' });
          n.onclick = () => {
            window.focus();
            n.close();
          };
        } catch {
          // Some mobile browsers only allow notifications from a service worker.
        }
      }
      blinkTitle(o.notifyTitle);
    }
  }, [table, meId, dealing]);
}

let blinking: number | null = null;
function blinkTitle(text: string) {
  if (blinking !== null) return;
  const original = document.title;
  let on = false;
  blinking = window.setInterval(() => {
    on = !on;
    document.title = on ? `● ${text}` : original;
  }, 1000);
  const stop = () => {
    if (blinking !== null) window.clearInterval(blinking);
    blinking = null;
    document.title = original;
    document.removeEventListener('visibilitychange', stop);
  };
  document.addEventListener('visibilitychange', stop);
}

/** Asks for permission to show notifications (must be called from a click). */
export async function enableNotifications(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

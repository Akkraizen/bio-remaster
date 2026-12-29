import { $ } from "./dom.js";

let audio = null, soundOn = false;
export const audible = () => soundOn && audio;
export function tone(f, to, dur, gain, type = 'sine', delay = 0) {
  const t = audio.currentTime + delay, o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
}
function brushNoise(dur, gain) {
  const n = audio.sampleRate * dur, b = audio.createBuffer(1, n, audio.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / n);
  const s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
  s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2400; g.gain.value = gain;
  s.connect(f).connect(g).connect(audio.destination); s.start();
}
const voices = {
  core: k => { tone(58, 62, .5 * k, .09 * k, 'sawtooth'); tone(880, 1320, .07, .03 * k, 'square', .1) },
  gym: k => { tone(150, 38, .4 * k, .3 * k); tone(1900, 1500, .25, .03 * k, 'triangle') },
  artists: k => brushNoise(.45 * k, .16 * k),
  chess: k => { tone(720, 260, .07, .2 * k, 'triangle'); tone(180, 90, .09, .2 * k) },
  sanctum: k => { tone(196, 196, 1.6, .05 * k); tone(294, 294, 1.8, .04 * k) }
};
export const play = (id, k = 1) => { if (soundOn && audio) voices[id](k) };
$('sound').onclick = () => {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  soundOn = !soundOn;
  $('sound').setAttribute('aria-pressed', soundOn);
  $('sound').textContent = soundOn ? 'Звук включён' : 'Звук выключен';
  play('sanctum');
};

voices.music = k => [220, 330, 440, 523].forEach((f, i) => tone(f, f, 1.2, .09 * k, 'triangle', i * .07));
voices.drop = k => tone(1500, 560, .18, .05 * k);

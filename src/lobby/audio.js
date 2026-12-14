// All lobby sound, synthesised with WebAudio (no audio files to download):
// an original, looping wintry tune (bells, plucked bass, warm pad, sleigh
// shaker, soft kick/snap) on a lookahead scheduler, plus short SFX for every
// interaction. The context starts on the first user gesture (autoplay rules)
// and suspends while the tab is hidden.
let ctx = null
let master = null
let musicBus = null
let sfxBus = null
let reverb = null
let sfxVerb = null // sfx -> reverb send (echo inside the drained pool)
let noiseBuf = null
const muted = { music: false, sfx: false }
const MUSIC_VOL = 0.32
const SFX_VOL = 0.7

function impulse(seconds = 2.2) {
  const len = Math.floor(ctx.sampleRate * seconds)
  const b = ctx.createBuffer(2, len, ctx.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3)
  }
  return b
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC({ latencyHint: 'interactive' })
  master = ctx.createGain()
  master.gain.value = 0.9 * volume.master
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.ratio.value = 4
  master.connect(comp).connect(ctx.destination)
  musicBus = ctx.createGain()
  musicBus.gain.value = muted.music ? 0 : MUSIC_VOL * volume.music
  sfxBus = ctx.createGain()
  sfxBus.gain.value = muted.sfx ? 0 : SFX_VOL
  musicBus.connect(master)
  sfxBus.connect(master)
  reverb = ctx.createConvolver()
  reverb.buffer = impulse()
  const wet = ctx.createGain()
  wet.gain.value = 0.35
  reverb.connect(wet).connect(master)
  sfxVerb = ctx.createGain()
  sfxVerb.gain.value = 0
  sfxBus.connect(sfxVerb).connect(reverb)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
  const d = noiseBuf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || paused) ctx.suspend()
    else ctx.resume()
  })
  startMusic()
}

export function setMuted(kind, on) {
  muted[kind] = on
  if (!ctx) return
  const bus = kind === 'music' ? musicBus : sfxBus
  bus.gain.setTargetAtTime(on ? 0 : kind === 'music' ? MUSIC_VOL * volume.music : SFX_VOL, ctx.currentTime, 0.1)
}

// The portal's volume sliders: kind 'master' | 'music', v 0..100 (80 is the music's own level).
const volume = { master: 1, music: 1 }
export function setVolume(kind, v) {
  volume[kind] = kind === 'music' ? v / 80 : v / 100
  if (!ctx) return
  if (kind === 'master') master.gain.setTargetAtTime(0.9 * volume.master, ctx.currentTime, 0.1)
  else setMuted('music', muted.music)
}

// Silence during an ad break.
let paused = false
export function setPaused(on) {
  paused = on
  if (!ctx) return
  if (on) ctx.suspend()
  else ctx.resume()
}

// --- Voices --------------------------------------------------------------------------
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12)

function tone(bus, { freq, type = 'sine', t = ctx.currentTime, attack = 0.005, decay = 0.3, vol = 0.3, glide = 0, send = 0, detune = 0, filter = 0 }) {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (glide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * glide), t + attack + decay)
  o.detune.value = detune
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  let out = o.connect(g)
  if (filter) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = filter
    out = g.connect(f)
  }
  out.connect(bus)
  if (send) {
    const s = ctx.createGain()
    s.gain.value = send
    out.connect(s).connect(reverb)
  }
  o.start(t)
  o.stop(t + attack + decay + 0.05)
}

function noise(bus, { t = ctx.currentTime, dur = 0.1, vol = 0.2, type = 'highpass', freq = 6000, q = 1, send = 0 }) {
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx.createGain()
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(bus)
  if (send) {
    const s = ctx.createGain()
    s.gain.value = send
    g.connect(s).connect(reverb)
  }
  src.start(t, Math.random() * 0.5)
  src.stop(t + dur + 0.02)
}

// Glockenspiel-ish bell: fundamental + inharmonic partials, fast decay.
function bell(bus, n, t, vol = 0.18, send = 0.5) {
  const f = midi(n)
  tone(bus, { freq: f, t, decay: 1.1, vol, send })
  tone(bus, { freq: f * 2.76, t, decay: 0.35, vol: vol * 0.35, send })
  tone(bus, { freq: f * 5.4, t, decay: 0.12, vol: vol * 0.15 })
}

// --- Music ------------------------------------------------------------------------------
// 16-step bars, 8-bar loop in C major: C - Am - F - G | C - Em - F - G.
const BPM = 112
const STEP = 60 / BPM / 4
const CHORDS = [
  [48, 52, 55, 60],
  [45, 52, 57, 60],
  [41, 53, 57, 60],
  [43, 50, 55, 59],
  [48, 52, 55, 64],
  [40, 52, 55, 59],
  [41, 53, 57, 60],
  [43, 50, 55, 62],
]
// Melody per bar: [step, midi] pairs (an original tune).
const MELODY = [
  [[0, 76], [3, 79], [6, 76], [8, 74], [12, 72]],
  [[0, 72], [2, 74], [4, 76], [8, 72], [12, 69]],
  [[0, 69], [3, 72], [6, 77], [8, 76], [10, 74], [12, 72]],
  [[0, 74], [4, 71], [8, 74], [12, 79]],
  [[0, 79], [2, 81], [3, 79], [6, 76], [8, 79], [12, 84]],
  [[0, 83], [3, 79], [6, 76], [8, 74], [12, 76]],
  [[0, 77], [2, 76], [4, 74], [6, 72], [8, 69], [12, 72]],
  [[0, 74], [4, 76], [6, 74], [8, 71], [10, 74], [12, 72]],
]
let nextTime = 0
let step = 0
let timer = 0

// Pool-level track: a bouncier, brighter groove in F (an original tune) so the
// job feels different from the plaza. F - Dm - Bb - C | F - Am - Bb - C.
const POOL_CHORDS = [
  [41, 53, 57, 60],
  [38, 53, 57, 62],
  [46, 53, 58, 62],
  [48, 55, 60, 64],
  [41, 53, 57, 65],
  [45, 52, 57, 60],
  [46, 53, 58, 62],
  [48, 52, 55, 64],
]
const POOL_MELODY = [
  [[0, 77], [2, 79], [4, 81], [7, 77], [10, 72], [12, 74]],
  [[0, 74], [3, 77], [6, 81], [8, 79], [12, 77]],
  [[0, 74], [2, 77], [4, 82], [6, 81], [8, 79], [12, 77]],
  [[0, 79], [3, 76], [6, 72], [8, 76], [10, 79], [12, 84]],
  [[0, 81], [2, 84], [4, 81], [6, 79], [8, 77], [12, 81]],
  [[0, 76], [3, 72], [6, 76], [8, 81], [12, 79]],
  [[0, 77], [2, 79], [4, 81], [6, 82], [8, 84], [12, 82]],
  [[0, 81], [4, 79], [6, 76], [8, 79], [12, 77]],
]
let track = 'plaza'
export function setTrack(name) {
  track = name
}
// Pool track layers: 0 = base groove .. 1 = every layer (follows how clean the pool is).
let intensity = 0
export function setPoolIntensity(k) {
  intensity = Math.max(0, Math.min(1, k))
}
// How much the sound effects echo (0 open air .. 1 inside the empty concrete basin).
export function setSpace(k) {
  if (!ctx || !sfxVerb) return
  sfxVerb.gain.setTargetAtTime(Math.max(0, Math.min(1, k)) * 0.55, ctx.currentTime, 0.3)
}

function scheduleStep(s, t) {
  if (track === 'pool') return poolStep(s, t)
  const bar = Math.floor(s / 16) % 8
  const st = s % 16
  const chord = CHORDS[bar]
  const loop = Math.floor(s / 128)
  // Pad: one warm chord per bar.
  if (st === 0) {
    for (const n of chord.slice(1)) tone(musicBus, { freq: midi(n), type: 'sawtooth', t, attack: 0.35, decay: STEP * 15, vol: 0.035, filter: 900, send: 0.4, detune: (n % 3) * 4 - 4 })
  }
  // Bass: root on 1 and 3, fifth on the "and" of 4.
  if (st === 0 || st === 8) tone(musicBus, { freq: midi(chord[0] - 12 + 12), type: 'triangle', t, decay: STEP * 6, vol: 0.22 })
  if (st === 14) tone(musicBus, { freq: midi(chord[0] + 7), type: 'triangle', t, decay: STEP * 2, vol: 0.14 })
  // Arpeggio pluck.
  if (st % 2 === 0) tone(musicBus, { freq: midi(chord[(st / 2) % 4] + 12), type: 'triangle', t, decay: 0.18, vol: 0.05, send: 0.25 })
  // Bells: the melody (every other loop an octave lower for variety).
  for (const [ms, n] of MELODY[bar]) if (ms === st) bell(musicBus, loop % 2 ? n - 12 : n, t, 0.16)
  // Sleigh shaker on 8ths, accented on the off-beat.
  if (st % 2 === 0) noise(musicBus, { t, dur: 0.06, vol: st % 4 === 2 ? 0.05 : 0.025, freq: 7000 })
  // Soft kick + snap.
  if (st === 0 || st === 8 || (st === 10 && bar % 2)) tone(musicBus, { freq: 120, type: 'sine', t, decay: 0.18, vol: 0.35, glide: 0.35 })
  if (st === 4 || st === 12) noise(musicBus, { t, dur: 0.12, vol: 0.08, type: 'bandpass', freq: 1800, q: 0.8, send: 0.2 })
}

function poolStep(s, t) {
  const bar = Math.floor(s / 16) % 8
  const st = s % 16
  const chord = POOL_CHORDS[bar]
  const loop = Math.floor(s / 128)
  // Soft pad + marimba-ish plucks + walking bass + light drums.
  if (st === 0) for (const n of chord.slice(1)) tone(musicBus, { freq: midi(n), type: 'triangle', t, attack: 0.25, decay: STEP * 14, vol: 0.03, filter: 1400, send: 0.35 })
  if (st % 4 === 0) tone(musicBus, { freq: midi(chord[0] + [0, 7, 12, 7][st / 4]), type: 'triangle', t, decay: STEP * 3, vol: 0.2 })
  if (st % 4 === 2) tone(musicBus, { freq: midi(chord[1 + ((st >> 2) % 3)] + 12), type: 'sine', t, decay: 0.14, vol: 0.07, send: 0.2 })
  if (st % 2 === 1 && (loop % 2 || intensity > 0.35)) tone(musicBus, { freq: midi(chord[(st >> 1) % 4] + 24), type: 'sine', t, decay: 0.08, vol: 0.025 + intensity * 0.015 })
  // Cleaner pool -> sparkly bell counter-line and a shaker.
  if (intensity > 0.6 && st % 4 === 0) bell(musicBus, chord[1 + ((st >> 2) % 3)] + 24, t, 0.05 + (intensity - 0.6) * 0.1, 0.5)
  if (intensity > 0.8 && st % 2 === 1) noise(musicBus, { t, dur: 0.05, vol: 0.025, freq: 9000 })
  for (const [ms, n] of POOL_MELODY[bar]) if (ms === st) {
    tone(musicBus, { freq: midi(n), type: 'square', t, decay: 0.22, vol: 0.035, filter: 2600, send: 0.25 })
    tone(musicBus, { freq: midi(n), type: 'sine', t, decay: 0.4, vol: 0.06, send: 0.3 })
  }
  if (st === 0 || st === 6 || st === 8 || (st === 14 && bar % 2)) tone(musicBus, { freq: 110, type: 'sine', t, decay: 0.16, vol: 0.32, glide: 0.35 })
  if (st === 4 || st === 12) noise(musicBus, { t, dur: 0.1, vol: 0.09, type: 'bandpass', freq: 2200, q: 0.9, send: 0.15 })
  if (st % 2 === 0) noise(musicBus, { t, dur: 0.04, vol: st % 4 === 2 ? 0.04 : 0.02, freq: 8000 })
}

function startMusic() {
  nextTime = ctx.currentTime + 0.1
  clearInterval(timer)
  timer = setInterval(() => {
    if (ctx.state !== 'running') return
    while (nextTime < ctx.currentTime + 0.15) {
      scheduleStep(step++, nextTime)
      nextTime += STEP
    }
  }, 30)
}

// --- SFX ------------------------------------------------------------------------------------
const ready = () => ctx && ctx.state === 'running' && !muted.sfx

// Held sounds (scrubbing, draining, spraying): one filtered-noise voice each, faded in/out.
const loops = {}
export function loop(name, on, { freq = 1200, q = 0.8, vol = 0.12, type = 'bandpass', rate = 1 } = {}) {
  if (!ctx || ctx.state !== 'running') return
  let l = loops[name]
  if (!l) {
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    const g = ctx.createGain()
    g.gain.value = 0
    src.connect(f).connect(g).connect(sfxBus)
    src.start()
    l = loops[name] = { src, f, g }
  }
  l.src.playbackRate.value = rate
  l.g.gain.setTargetAtTime(on && !muted.sfx ? vol : 0, ctx.currentTime, on ? 0.05 : 0.12)
  if (on) l.f.frequency.setTargetAtTime(freq, ctx.currentTime, 0.05)
}

// Two-voice scrubbing: a low wet grind (louder on thick grime) and a bright squeak
// (louder as the tiles come clean). speed 0..1 (how fast the brush moves).
export function scrubSound(on, { speed = 0.5, dirt = 1, power = 1 } = {}) {
  const clean = 1 - Math.min(1, dirt)
  const s = Math.min(1, speed)
  loop('scrubGrind', on, { freq: 420 + s * 380 + power * 60, q: 1.1, vol: (0.1 + s * 0.08) * (0.35 + Math.min(1, dirt) * 0.85), type: 'bandpass', rate: 0.8 + s * 0.5 })
  loop('scrubSqueak', on, { freq: 2200 + s * 1400 + clean * 600, q: 3, vol: (0.03 + s * 0.04) * (0.3 + clean), type: 'bandpass', rate: 1.2 + s * 0.6 })
}

// Motor voices (power scrubber whine, robot hum): a saw + square pair through a lowpass,
// glided to the new pitch and faded in/out.
const hums = {}
export function hum(name, on, { freq = 220, vol = 0.05, cutoff = 1800 } = {}) {
  if (!ctx || ctx.state !== 'running') return
  let h = hums[name]
  if (!h) {
    if (!on) return
    const a = ctx.createOscillator()
    a.type = 'sawtooth'
    const b = ctx.createOscillator()
    b.type = 'square'
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.Q.value = 2
    const g = ctx.createGain()
    g.gain.value = 0
    a.connect(f)
    b.connect(f)
    f.connect(g).connect(sfxBus)
    a.start()
    b.start()
    h = hums[name] = { a, b, f, g }
  }
  const t = ctx.currentTime
  h.a.frequency.setTargetAtTime(freq, t, 0.08)
  h.b.frequency.setTargetAtTime(freq * 1.503, t, 0.08)
  h.f.frequency.setTargetAtTime(cutoff, t, 0.08)
  h.g.gain.setTargetAtTime(on && !muted.sfx ? vol : 0, t, on ? 0.06 : 0.15)
}

// Scrubber-slot contact voices. kind: 'poleBrush' (scratchy bristles), 'scraper' (steel rasp),
// 'powerScrubber' (wet grind under the motor); any other kind (or on = false) silences them all.
// A little random flutter per frame gives the bristles/blade a grainy, scratchy texture.
export function toolScrub(kind, on, { speed = 0.5, dirt = 1 } = {}) {
  const s = Math.min(1, speed)
  const d = Math.min(1, dirt)
  const fl = () => 0.55 + Math.random() * 0.9
  const pole = on && kind === 'poleBrush'
  loop('poleScratch', pole, { freq: 3600 + s * 2600, q: 0.9, vol: (0.05 + s * 0.08) * (0.5 + d * 0.6) * fl(), type: 'bandpass', rate: 1.5 + s * 0.8 })
  loop('poleBody', pole, { freq: 900 + s * 500, q: 1.6, vol: (0.04 + s * 0.04) * (0.4 + d) * fl(), type: 'bandpass', rate: 0.9 + s * 0.4 })
  const scr = on && kind === 'scraper'
  loop('scrapeRasp', scr, { freq: 1500 + d * 900 + s * 600, q: 6, vol: (0.06 + s * 0.05) * (0.4 + d) * fl(), type: 'bandpass', rate: 0.6 + s * 0.3 })
  loop('scrapeLow', scr, { freq: 320, q: 0.7, vol: 0.06 * (0.4 + d), type: 'lowpass', rate: 0.5 })
  loop('discGrind', on && kind === 'powerScrubber', { freq: 520 + d * 380, q: 1.3, vol: 0.12 * (0.45 + d * 0.8), type: 'bandpass', rate: 0.9 })
}
// Garden ambience: soft wind + the odd wind chime.
let ambOn = false
let chimeT = 0
export function ambience(on) {
  ambOn = on
  loop('wind', on, { freq: 380, q: 0.5, vol: 0.035, type: 'lowpass', rate: 0.5 })
  if (!on) clearTimeout(chimeT)
  else {
    const chime = () => {
      if (!ambOn) return
      if (ready()) {
        const t = ctx.currentTime
        const notes = [84, 86, 89, 91, 93, 96]
        for (let i = 0; i < 3; i++) bell(sfxBus, notes[Math.floor(Math.random() * notes.length)], t + i * (0.18 + Math.random() * 0.2), 0.025, 0.7)
      }
      chimeT = setTimeout(chime, 7000 + Math.random() * 9000)
    }
    clearTimeout(chimeT)
    chimeT = setTimeout(chime, 3000)
  }
}

// Major pentatonic, climbing with every section finished in a streak.
const PENTA = [0, 2, 4, 7, 9]
export const sfx = {
  clearNote(i = 0) {
    if (!ready()) return
    const t = ctx.currentTime
    const n = 72 + PENTA[i % 5] + 12 * Math.min(2, Math.floor(i / 5))
    bell(sfxBus, n, t, 0.2, 0.55)
    bell(sfxBus, n + 12, t + 0.06, 0.07, 0.5)
    noise(sfxBus, { t, dur: 0.25, vol: 0.04, freq: 9000, send: 0.3 })
  },
  pop() {
    if (!ready()) return
    tone(sfxBus, { freq: 1400 + Math.random() * 1600, type: 'sine', decay: 0.03, vol: 0.035, glide: 1.6 })
  },
  slap() {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 0.09, vol: 0.13, type: 'lowpass', freq: 1300 })
    tone(sfxBus, { freq: 180, type: 'sine', t, decay: 0.07, vol: 0.1, glide: 0.6 })
  },
  squelch() {
    if (!ready()) return
    const t = ctx.currentTime
    for (let i = 0; i < 3; i++) {
      noise(sfxBus, { t: t + i * 0.09, dur: 0.12, vol: 0.09, type: 'bandpass', freq: 600 + i * 250, q: 2 })
      tone(sfxBus, { freq: 260 - i * 30, type: 'sine', t: t + i * 0.09, decay: 0.08, vol: 0.06, glide: 0.5 })
    }
    noise(sfxBus, { t: t + 0.25, dur: 0.5, vol: 0.06, type: 'lowpass', freq: 900 })
  },
  tough() {
    if (!ready()) return
    noise(sfxBus, { dur: 0.06, vol: 0.06, type: 'bandpass', freq: 300 + Math.random() * 200, q: 1.5 })
  },
  crack() {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 0.12, vol: 0.22, type: 'highpass', freq: 2500 })
    noise(sfxBus, { t: t + 0.02, dur: 0.25, vol: 0.14, type: 'bandpass', freq: 700, q: 1 })
    tone(sfxBus, { freq: 140, type: 'sine', t, decay: 0.18, vol: 0.2, glide: 0.5 })
    bell(sfxBus, 91, t + 0.08, 0.16, 0.5)
  },
  // Rain shower starting: a far-off thunder roll.
  thunder() {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 1.6, vol: 0.18, type: 'lowpass', freq: 220, q: 0.7 })
    noise(sfxBus, { t: t + 0.25, dur: 1.2, vol: 0.1, type: 'lowpass', freq: 140, q: 0.7 })
    tone(sfxBus, { freq: 55, type: 'sine', t, decay: 1.4, vol: 0.14, glide: 0.8 })
  },
  rustle() {
    if (!ready()) return
    noise(sfxBus, { dur: 0.16, vol: 0.06, type: 'bandpass', freq: 3000 + Math.random() * 1500, q: 0.8 })
  },
  treasure() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: 300, type: 'sine', t, decay: 0.25, vol: 0.12, glide: 3 })
    ;[79, 83, 86, 91, 95, 98].forEach((n, i) => bell(sfxBus, n, t + 0.12 + i * 0.05, 0.16, 0.6))
  },
  ribbit() {
    if (!ready()) return
    const t = ctx.currentTime
    for (let i = 0; i < 2; i++) tone(sfxBus, { freq: 220, type: 'sawtooth', t: t + i * 0.16, attack: 0.01, decay: 0.1, vol: 0.06, glide: 1.4, filter: 900 })
  },
  pour() {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 0.9, vol: 0.1, type: 'bandpass', freq: 1100, q: 0.7 })
    noise(sfxBus, { t: t + 0.1, dur: 0.6, vol: 0.05, type: 'lowpass', freq: 500 })
  },
  streak(tier = 1) {
    if (!ready()) return
    const t = ctx.currentTime
    const base = 76 + tier * 3
    ;[0, 4, 7, 12].forEach((d, i) => tone(sfxBus, { freq: midi(base + d), type: 'triangle', t: t + i * 0.05, decay: 0.2, vol: 0.12, send: 0.3 }))
  },
  streakLost() {
    if (!ready()) return
    tone(sfxBus, { freq: midi(67), type: 'triangle', decay: 0.3, vol: 0.08, glide: 0.7 })
  },
  star(i = 0) {
    if (!ready()) return
    const t = ctx.currentTime
    bell(sfxBus, [79, 84, 91][Math.min(2, i)], t, 0.24, 0.6)
    noise(sfxBus, { t, dur: 0.3, vol: 0.06, freq: 8000, send: 0.4 })
  },
  splash(size = 1) {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 0.25 + size * 0.15, vol: 0.12 * size, type: 'lowpass', freq: 1800 })
    noise(sfxBus, { t: t + 0.03, dur: 0.18, vol: 0.06 * size, type: 'bandpass', freq: 3500, q: 1.5 })
    tone(sfxBus, { freq: 500 + Math.random() * 300, type: 'sine', t, decay: 0.1, vol: 0.05 * size, glide: 2.4 })
  },
  pickup(combo = 0) {
    if (!ready()) return
    const t = ctx.currentTime
    const n = 72 + [0, 2, 4, 7, 9, 12, 14, 16][Math.min(7, combo)]
    tone(sfxBus, { freq: midi(n), type: 'triangle', t, decay: 0.12, vol: 0.14, send: 0.15 })
    tone(sfxBus, { freq: midi(n + 12), type: 'sine', t: t + 0.03, decay: 0.1, vol: 0.06 })
    noise(sfxBus, { t, dur: 0.08, vol: 0.05, type: 'bandpass', freq: 2500, q: 1.2 })
  },
  full() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: midi(64), type: 'square', t, decay: 0.15, vol: 0.07, filter: 2000 })
    tone(sfxBus, { freq: midi(60), type: 'square', t: t + 0.15, decay: 0.3, vol: 0.07, filter: 2000 })
  },
  dump() {
    if (!ready()) return
    const t = ctx.currentTime
    for (let i = 0; i < 6; i++) noise(sfxBus, { t: t + i * 0.05, dur: 0.12, vol: 0.1, type: 'bandpass', freq: 500 + Math.random() * 900, q: 1.5 })
    tone(sfxBus, { freq: 90, type: 'sine', t: t + 0.25, decay: 0.3, vol: 0.3, glide: 0.5 })
  },
  valve() {
    if (!ready()) return
    const t = ctx.currentTime
    for (let i = 0; i < 4; i++) tone(sfxBus, { freq: 300 + i * 40, type: 'square', t: t + i * 0.12, decay: 0.05, vol: 0.05, filter: 1500 })
    noise(sfxBus, { t: t + 0.5, dur: 1.2, vol: 0.1, type: 'lowpass', freq: 600 })
  },
  sparkle() {
    if (!ready()) return
    const t = ctx.currentTime
    ;[84, 88, 91, 96].forEach((n, i) => bell(sfxBus, n, t + i * 0.04, 0.1, 0.5))
  },
  squeak() {
    if (!ready()) return
    tone(sfxBus, { freq: 900 + Math.random() * 500, type: 'sine', decay: 0.06, vol: 0.04, glide: 1.3 })
  },
  scan() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: 400, type: 'sine', t, attack: 0.05, decay: 0.6, vol: 0.12, glide: 4, send: 0.5 })
    tone(sfxBus, { freq: 800, type: 'triangle', t: t + 0.1, decay: 0.5, vol: 0.05, glide: 3, send: 0.5 })
  },
  door() {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 0.3, vol: 0.12, type: 'lowpass', freq: 700 })
    tone(sfxBus, { freq: 140, type: 'square', t, decay: 0.12, vol: 0.05, filter: 600 })
  },
  click() {
    if (!ready()) return
    tone(sfxBus, { freq: 880, type: 'triangle', decay: 0.06, vol: 0.18, glide: 1.4 })
  },
  open() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: 520, type: 'sine', t, decay: 0.12, vol: 0.2, glide: 1.8 })
    noise(sfxBus, { t, dur: 0.15, vol: 0.05, type: 'bandpass', freq: 2500 })
  },
  close() {
    if (!ready()) return
    tone(sfxBus, { freq: 700, type: 'sine', decay: 0.1, vol: 0.16, glide: 0.5 })
  },
  hover() {
    if (!ready()) return
    tone(sfxBus, { freq: 1200, type: 'sine', decay: 0.04, vol: 0.06 })
  },
  coin(pitch = 0) {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: midi(88 + pitch), type: 'square', t, decay: 0.07, vol: 0.06, filter: 5000 })
    tone(sfxBus, { freq: midi(93 + pitch), type: 'square', t: t + 0.06, decay: 0.22, vol: 0.06, filter: 5000, send: 0.2 })
  },
  buy() {
    if (!ready()) return
    const t = ctx.currentTime
    ;[72, 76, 79, 84].forEach((n, i) => bell(sfxBus, n, t + i * 0.07, 0.22, 0.4))
    noise(sfxBus, { t: t + 0.25, dur: 0.4, vol: 0.06, freq: 8000, send: 0.3 })
  },
  error() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: 220, type: 'square', t, decay: 0.12, vol: 0.08, filter: 1200 })
    tone(sfxBus, { freq: 165, type: 'square', t: t + 0.12, decay: 0.2, vol: 0.08, filter: 1200 })
  },
  chest() {
    if (!ready()) return
    const t = ctx.currentTime
    noise(sfxBus, { t, dur: 0.35, vol: 0.12, type: 'lowpass', freq: 900 })
    tone(sfxBus, { freq: 180, type: 'sawtooth', t, decay: 0.3, vol: 0.06, glide: 2, filter: 1500 })
    ;[79, 83, 86, 91, 95].forEach((n, i) => bell(sfxBus, n, t + 0.25 + i * 0.06, 0.2, 0.6))
  },
  tick(i = 0) {
    if (!ready()) return
    tone(sfxBus, { freq: 1500 + (i % 2) * 120, type: 'square', decay: 0.025, vol: 0.05, filter: 4000 })
  },
  win(big = false) {
    if (!ready()) return
    const t = ctx.currentTime
    const notes = big ? [72, 76, 79, 84, 88, 91, 96] : [76, 79, 84, 88]
    notes.forEach((n, i) => bell(sfxBus, n, t + i * 0.08, 0.22, 0.6))
    tone(sfxBus, { freq: midi(48), type: 'triangle', t, decay: 0.8, vol: 0.2 })
    noise(sfxBus, { t: t + 0.1, dur: 0.8, vol: 0.05, freq: 9000, send: 0.4 })
  },
  join() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: midi(67), type: 'sine', t, decay: 0.2, vol: 0.18, send: 0.3 })
    tone(sfxBus, { freq: midi(74), type: 'sine', t: t + 0.09, decay: 0.3, vol: 0.18, send: 0.3 })
  },
  count(final = false) {
    if (!ready()) return
    tone(sfxBus, { freq: final ? 1320 : 880, type: 'sine', decay: final ? 0.4 : 0.12, vol: 0.16, send: 0.2 })
  },
  whoosh() {
    if (!ready()) return
    const t = ctx.currentTime
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    const f = ctx.createBiquadFilter()
    f.type = 'bandpass'
    f.Q.value = 1.2
    f.frequency.setValueAtTime(300, t)
    f.frequency.exponentialRampToValueAtTime(3000, t + 0.5)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.2)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7)
    src.connect(f).connect(g).connect(sfxBus)
    src.start(t)
    src.stop(t + 0.75)
  },
  engine() {
    if (!ready()) return
    const t = ctx.currentTime
    tone(sfxBus, { freq: 55, type: 'sawtooth', t, attack: 0.2, decay: 1.6, vol: 0.12, glide: 1.8, filter: 400 })
    tone(sfxBus, { freq: 82, type: 'square', t: t + 0.1, attack: 0.2, decay: 1.4, vol: 0.05, glide: 1.6, filter: 300 })
  },
  step() {
    if (!ready()) return
    noise(sfxBus, { dur: 0.07, vol: 0.05 + Math.random() * 0.03, type: 'bandpass', freq: 1400 + Math.random() * 900, q: 0.7 })
  },
  jump() {
    if (!ready()) return
    tone(sfxBus, { freq: 300, type: 'sine', decay: 0.15, vol: 0.1, glide: 2.2 })
  },
  levelUp() {
    if (!ready()) return
    const t = ctx.currentTime
    ;[60, 64, 67, 72, 76, 79, 84].forEach((n, i) => bell(sfxBus, n, t + i * 0.05, 0.2, 0.5))
  },
}

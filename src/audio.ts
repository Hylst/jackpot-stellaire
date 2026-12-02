// ════════════════════════════════════════════════════════
//  MOTEUR AUDIO : musique d'ambiance + effets sonores
//  Tout est généré procéduralement via la Web Audio API.
// ════════════════════════════════════════════════════════

type WindowWithWebkit = Window & { webkitAudioContext?: typeof AudioContext };

const n2f = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// Progression d'accords (La mineur, Fa, Do, Sol) : 4 mesures
const PROG = [
  { root: 45, tri: [57, 60, 64] },
  { root: 41, tri: [53, 57, 60] },
  { root: 48, tri: [60, 64, 67] },
  { root: 43, tri: [55, 59, 62] },
];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master?: GainNode;
  private musicGain?: GainNode;
  private sfxGain?: GainNode;
  private noise?: AudioBuffer;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  private tempo = 108;
  private buffers = new Map<string, AudioBuffer>();
  private musicBuffer: AudioBuffer | null = null;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicWanted = false;
  private preloadStarted = false;
  musicEnabled = true;
  sfxEnabled = true;

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || (window as WindowWithWebkit).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.16;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.55;
    this.sfxGain.connect(this.master);

    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;

    this.preloadSamples();
  }

  // Les MP3 locaux sont preferes aux sons de synthese. Si un fichier manque
  // ou si le navigateur refuse de le decoder, chaque methode retombe sur son
  // ancienne synthese Web Audio : aucun silence, aucun plantage.
  private preloadSamples() {
    if (this.preloadStarted || !this.ctx) return;
    this.preloadStarted = true;
    const ctx = this.ctx;
    const names = ["click", "lever", "reel-stop", "coin", "win", "big-win", "jackpot", "no-credits", "wheel-tick", "free-spins"];

    const decode = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const response = await fetch(url);
        if (!response.ok) return null;
        const data = await response.arrayBuffer();
        return await ctx.decodeAudioData(data);
      } catch {
        return null;
      }
    };

    names.forEach((name) => {
      decode(`audio/${name}.mp3`).then((buffer) => {
        if (buffer) this.buffers.set(name, buffer);
      });
    });

    decode("audio/music-loop.mp3").then((buffer) => {
      if (!buffer) return;
      this.musicBuffer = buffer;
      // La musique a pu demarrer en synthese avant la fin du chargement.
      if (this.musicWanted && this.musicEnabled && this.ctx) {
        this.stopProceduralMusic();
        this.startSampleMusic();
      }
    });
  }

  private playSample(name: string, volume = 1): boolean {
    if (!this.ctx || !this.sfxEnabled) return false;
    const buffer = this.buffers.get(name);
    if (!buffer) return false;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain).connect(this.sfxGain ?? this.master ?? this.ctx.destination);
    source.start();
    return true;
  }

  private startSampleMusic(): boolean {
    if (!this.ctx || !this.musicBuffer || !this.master || this.musicSource) return false;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = this.musicBuffer;
    source.loop = true;
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.55, this.ctx.currentTime + 0.6);
    source.connect(gain).connect(this.master);
    source.start();
    this.musicSource = source;
    return true;
  }

  private stopSampleMusic() {
    if (!this.musicSource) return;
    try {
      this.musicSource.stop();
    } catch {
      // deja arrete
    }
    this.musicSource = null;
  }

  private stopProceduralMusic() {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  resume() {
    this.ensure();
    this.ctx?.resume();
  }

  // ─── musique ──────────────────────────────────────────
  startMusic() {
    this.ensure();
    if (!this.ctx || !this.musicEnabled) return;
    this.musicWanted = true;
    if (this.startSampleMusic()) return;
    if (this.timer !== null) return;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), 25);
  }
  stopMusic() {
    this.musicWanted = false;
    this.stopProceduralMusic();
    this.stopSampleMusic();
  }
  toggleMusic(): boolean {
    this.musicEnabled = !this.musicEnabled;
    if (this.musicEnabled) this.startMusic();
    else this.stopMusic();
    return this.musicEnabled;
  }
  toggleSfx(): boolean {
    this.sfxEnabled = !this.sfxEnabled;
    return this.sfxEnabled;
  }

  private schedule() {
    if (!this.ctx || !this.musicEnabled) return;
    const stepDur = 60 / this.tempo / 4;
    while (this.nextTime < this.ctx.currentTime + 0.14) {
      this.musicStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  private musicStep(step: number, time: number, dur: number) {
    if (!this.musicGain) return;
    const bar = Math.floor(step / 16) % 4;
    const pos = step % 16;
    const chord = PROG[bar];
    const mg = this.musicGain;

    if (pos === 0 || pos === 8) this.tone(n2f(chord.root), time, dur * 3.6, "triangle", 0.42, mg);
    if (pos % 2 === 0) {
      const note = chord.tri[(pos / 2) % chord.tri.length];
      this.tone(n2f(note), time, dur * 1.7, "sine", 0.2, mg);
    }
    if (pos === 6 || pos === 14) this.tone(n2f(chord.tri[2] + 12), time, dur * 2.2, "sine", 0.1, mg);
    if (pos % 4 === 0) this.kick(time);
    if (pos % 2 === 1) this.hat(time, 0.045);
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, gain: number, dest: AudioNode) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  private kick(t: number) {
    if (!this.ctx || !this.musicGain) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(135, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.12);
    g.gain.setValueAtTime(0.42, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(this.musicGain);
    o.start(t);
    o.stop(t + 0.2);
  }
  private hat(t: number, gain: number) {
    if (!this.ctx || !this.musicGain || !this.noise) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    s.connect(f).connect(g).connect(this.musicGain);
    s.start(t);
    s.stop(t + 0.05);
  }
  private noiseHit(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, gain: number) {
    if (!this.ctx || !this.noise) return;
    const dest = this.sfxGain ?? this.master ?? this.ctx.destination;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  // ─── effets sonores (SFX) ─────────────────────────────
  private now() {
    this.ensure();
    return (this.ctx?.currentTime ?? 0);
  }
  click() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("click", 0.7)) return;
    const t = this.now();
    this.tone(880, t, 0.06, "square", 0.18, this.sfxGain!);
  }
  lever() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("lever", 0.85)) return;
    const t = this.now();
    this.noiseHit(t, 0.5, "bandpass", 900, 1.2, 0.22);
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.45);
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g).connect(this.sfxGain!);
    o.start(t);
    o.stop(t + 0.5);
  }
  spinStart() {
    if (!this.sfxEnabled) return;
    const t = this.now();
    this.noiseHit(t, 0.5, "bandpass", 1600, 0.8, 0.14);
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.4);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g).connect(this.sfxGain!);
    o.start(t);
    o.stop(t + 0.5);
  }
  reelStop(i: number) {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("reel-stop", 0.75)) return;
    const t = this.now() + i * 0.001;
    this.tone(190 - i * 14, t, 0.14, "sine", 0.4, this.sfxGain!);
    this.noiseHit(t, 0.05, "highpass", 3000, 1, 0.18);
  }
  coin() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("coin", 0.7)) return;
    const t = this.now();
    this.tone(1320, t, 0.07, "sine", 0.22, this.sfxGain!);
    this.tone(1760, t + 0.06, 0.09, "sine", 0.2, this.sfxGain!);
  }
  win() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("win", 0.8)) return;
    const t = this.now();
    [72, 76, 79, 84].forEach((n, i) => this.tone(n2f(n), t + i * 0.08, 0.22, "sine", 0.22, this.sfxGain!));
  }
  bigWin() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("big-win", 0.85)) return;
    const t = this.now();
    [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => this.tone(n2f(n), t + i * 0.07, 0.28, "triangle", 0.22, this.sfxGain!));
  }
  jackpot() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("jackpot", 0.9)) return;
    const t = this.now();
    [60, 64, 67, 72, 76, 79, 84, 88, 91].forEach((n, i) =>
      this.tone(n2f(n), t + i * 0.09, 0.45, "triangle", 0.24, this.sfxGain!)
    );
    for (let i = 0; i < 18; i++) {
      this.tone(n2f(88 + Math.floor(Math.random() * 12)), t + 0.4 + Math.random() * 0.8, 0.12, "sine", 0.06, this.sfxGain!);
    }
  }
  levelUp() {
    if (!this.sfxEnabled) return;
    const t = this.now();
    [55, 60, 64, 67, 72, 76, 79, 84].forEach((n, i) =>
      this.tone(n2f(n), t + i * 0.08, 0.5, "triangle", 0.24, this.sfxGain!)
    );
  }
  noCredits() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("no-credits", 0.75)) return;
    const t = this.now();
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "square";
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(80, t + 0.3);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g).connect(this.sfxGain!);
    o.start(t);
    o.stop(t + 0.32);
  }

  holdToggle(on: boolean) {
    if (!this.sfxEnabled) return;
    const t = this.now();
    this.tone(on ? 620 : 440, t, 0.07, "triangle", 0.25, this.sfxGain!);
  }

  wheelTick() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("wheel-tick", 0.65)) return;
    const t = this.now();
    this.noiseHit(t, 0.02, "highpass", 4000, 1, 0.2);
    this.tone(920, t, 0.02, "sine", 0.1, this.sfxGain!);
  }

  wheelWin() {
    if (!this.sfxEnabled) return;
    const t = this.now();
    [64, 69, 72, 76, 81].forEach((n, i) => this.tone(n2f(n), t + i * 0.08, 0.3, "triangle", 0.25, this.sfxGain!));
  }

  freeSpinsStart() {
    if (!this.sfxEnabled) return;
    this.ensure();
    if (this.playSample("free-spins", 0.8)) return;
    const t = this.now();
    [60, 62, 64, 67, 69, 72, 74, 76, 79, 84].forEach((n, i) => this.tone(n2f(n), t + i * 0.06, 0.25, "sawtooth", 0.2, this.sfxGain!));
  }

  questComplete() {
    if (!this.sfxEnabled) return;
    const t = this.now();
    [72, 79, 84].forEach((n, i) => this.tone(n2f(n), t + i * 0.1, 0.35, "sine", 0.3, this.sfxGain!));
  }

  winRollupStep(pitchOffset: number) {
    if (!this.sfxEnabled) return;
    const t = this.now();
    this.tone(440 + pitchOffset * 12, t, 0.04, "sine", 0.12, this.sfxGain!);
  }
}

export const audio = new AudioEngine();

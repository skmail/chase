import type { Camera } from '../camera/camera.ts';

/** A place in the world. The sound follows it when it moves. The world goes along -z. */
export interface SoundPlace { x: number; y: number; s: number }
export interface Shot {
  buffer: AudioBuffer;
  /** The part of the buffer that sounds, in seconds. */
  from: number;
  seconds: number;
  gain: number;
  /** 1 is the tone of the recording. */
  rate: number;
  /** How much of it the place gives back. */
  echo: number;
  /** Metres in which it stays as loud as the recording. */
  near: number;
  /** For a small sound at the ground: much louder and clearer when the camera comes close than from some metres away. `near` is then where it is as loud as the recording. */
  isClose: boolean;
  /** Seconds until it must be heard. */
  after: number;
}

/** Sounds at the same time. When all are busy, the softest one gives its place, and a sound that is softer still is not heard at all. */
const VOICES = 32;
/** Seconds in which a moving sound glides to its new place: about two frames. */
const GLIDE = 0.03;

/** How a small sound falls off: the metres below which it gets no louder, and how steeply. */
const CLOSE = { from: 1.5, steep: 1.6 };
/** Air and grass take the bright part of a sound: the highest tone in Hz beside the ear, and the metres in which half of it is lost. */
const CLEAR = { most: 18000, half: 5, least: 1500 };
/** The same for a voice or a wing: it is heard over the land, and only far away it is dull. */
const WIDE = { most: 18000, half: 42, least: 1200 };

interface Voice { panner: PannerNode; dull: BiquadFilterNode; isClose: boolean; gain: GainNode; echo: GainNode; source: AudioBufferSourceNode | null; place: SoundPlace; until: number; /** How loud it was at the ear when it was planned. */ loud: number }

/** `start`: from this second of the piece on. A second below 0 is so far in the future. */
export interface Music { readonly level: AudioParam; readonly start: (from: number) => void }
export interface Source { readonly panner: PannerNode; readonly place: SoundPlace; readonly level: AudioParam }

/** The ears are the camera. All sounds go through one mix that cannot get too loud. */
export class AudioOut {
  readonly context: BaseAudioContext;
  private readonly mix: DynamicsCompressorNode;
  private readonly master: GainNode;
  private readonly sent: GainNode;
  private readonly voices: Voice[];
  private readonly sources: Source[] = [];
  private readonly ears: [x: number, y: number, z: number] = [0, 0, 0];

  constructor(context: BaseAudioContext, level: number) {
    this.context = context;
    // It only catches a rare peak. When it works all the time, the whole wood pumps with each step.
    this.mix = new DynamicsCompressorNode(context, { threshold: -9, ratio: 6, knee: 6, attack: 0.004, release: 0.18 });
    this.master = new GainNode(context, { gain: level });
    this.sent = new GainNode(context);
    this.master.connect(this.mix).connect(context.destination);
    this.voices = Array.from({ length: VOICES }, () => this.makeVoice());
  }

  private makeVoice(): Voice {
    const { context } = this;
    const panner = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 4, rolloffFactor: 1 });
    const gain = new GainNode(context);
    const echo = new GainNode(context);
    const dull = new BiquadFilterNode(context, { type: 'lowpass', frequency: CLEAR.most, Q: 0.5 });
    gain.connect(dull).connect(panner).connect(this.master);
    gain.connect(echo).connect(this.sent);
    return { panner, dull, isClose: false, gain, echo, source: null, place: { x: 0, y: 0, s: 0 }, until: 0, loud: 0 };
  }

  /** A place that gives sound back. The answer sets how much of it is heard. */
  addEcho(samples: Float32Array<ArrayBuffer>): AudioParam {
    const { context } = this;
    const long = samples.length / 2;
    const buffer = new AudioBuffer({ length: long, numberOfChannels: 2, sampleRate: context.sampleRate });
    for (let side = 0; side < 2; side++) buffer.copyToChannel(samples.subarray(side * long, (side + 1) * long), side);
    const back = new GainNode(context, { gain: 0 });
    this.sent.connect(new ConvolverNode(context, { buffer })).connect(back).connect(this.master);
    return back.gain;
  }

  /** A loop around the listener that never ends. The answer is its level. */
  addBed(buffer: AudioBuffer): AudioParam {
    const { context } = this;
    const gain = new GainNode(context, { gain: 0 });
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    // The other side hears the same wind a few seconds later: that makes one microphone wide.
    const later = new AudioBufferSourceNode(context, { buffer, loop: true });
    source.connect(new StereoPannerNode(context, { pan: -0.75 })).connect(gain);
    later.connect(new StereoPannerNode(context, { pan: 0.75 })).connect(gain);
    gain.connect(this.master);
    source.start();
    later.start(0, buffer.duration * 0.43);
    return gain.gain;
  }

  /** Music: it has no place in the world. Each start replaces the last one, and `gain` is silent until the game sets it. */
  addMusic(buffer: AudioBuffer, loop: boolean): Music {
    const { context } = this;
    const gain = new GainNode(context, { gain: 0 });
    gain.connect(this.master);
    let source: AudioBufferSourceNode | null = null;
    const start = (from: number): void => {
      source?.disconnect();
      source = null;
      // A piece that lies in the future waits, and one that is over stays silent.
      if (!loop && from >= buffer.duration) return;
      source = new AudioBufferSourceNode(context, { buffer, loop });
      source.connect(gain);
      source.start(context.currentTime + Math.max(-from - this.late(), 0), from < 0 ? 0 : from % buffer.duration);
    };
    return { level: gain.gain, start };
  }

  /** A loop with a place in the world, like water. It is as loud as the recording up to `near` metres. Change its `place` and its `level`. */
  addSource(buffer: AudioBuffer, near: number): Source {
    const { context } = this;
    const panner = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: near, rolloffFactor: 1.4 });
    const gain = new GainNode(context, { gain: 0 });
    const node = new AudioBufferSourceNode(context, { buffer, loop: true });
    node.connect(gain).connect(panner).connect(this.master);
    node.start();
    const source: Source = { panner, place: { x: 0, y: 0, s: 0 }, level: gain.gain };
    this.sources.push(source);
    return source;
  }

  /** Seconds that the loudspeaker needs: long with a wireless one. */
  private late(): number { return (this.context as Partial<AudioContext>).outputLatency ?? 0; }

  /** A free voice, or the one of the softest sound. A herd far away must never cut the step of the lion beside the camera. */
  private voiceFor(loud: number): Voice | null {
    const now = this.context.currentTime;
    let softest = this.voices[0];
    for (const voice of this.voices) {
      if (voice.until <= now) return voice;
      if (voice.loud < softest.loud) softest = voice;
    }
    return softest.loud < loud ? softest : null;
  }

  play(shot: Shot, place: SoundPlace): void {
    const { context } = this;
    const now = context.currentTime;
    const start = now + Math.max(shot.after - this.late(), 0);
    const far = this.away(place);
    const loud = shot.gain * (shot.isClose ? (shot.near / Math.max(far, CLOSE.from)) ** CLOSE.steep : shot.near / Math.max(far, shot.near));
    const voice = this.voiceFor(loud);
    if (!voice) return;
    voice.loud = loud;
    voice.source?.disconnect();
    const source = new AudioBufferSourceNode(context, { buffer: shot.buffer, playbackRate: shot.rate });
    source.connect(voice.gain);
    voice.source = source;
    voice.place = place;
    voice.until = start + shot.seconds / shot.rate;
    voice.isClose = shot.isClose;
    voice.gain.gain.value = shot.gain * (shot.isClose ? (shot.near / CLOSE.from) ** CLOSE.steep : 1);
    voice.echo.gain.value = shot.echo;
    voice.panner.distanceModel = shot.isClose ? 'exponential' : 'inverse';
    voice.panner.refDistance = shot.isClose ? CLOSE.from : shot.near;
    voice.panner.rolloffFactor = shot.isClose ? CLOSE.steep : 1;
    this.put(voice, 0);
    this.clear(voice, 0);
    source.start(start, shot.from, shot.seconds);
  }

  /** Each frame: the ears go with the camera, and each sound stays at its place in the world. */
  hear({ position, yaw, pitch }: Camera): void {
    const { listener, currentTime: now } = this.context;
    for (let k = 0; k < 3; k++) this.ears[k] = position[k];
    const flat = Math.cos(pitch);
    listener.forwardX.setTargetAtTime(-Math.sin(yaw) * flat, now, GLIDE);
    listener.forwardY.setTargetAtTime(Math.sin(pitch), now, GLIDE);
    listener.forwardZ.setTargetAtTime(-Math.cos(yaw) * flat, now, GLIDE);
    for (const voice of this.voices) {
      if (voice.until <= now) continue;
      this.put(voice, GLIDE);
      this.clear(voice, GLIDE);
    }
    for (const source of this.sources) this.put(source, GLIDE);
  }

  /** A step beside the camera is bright, and one far ahead is only a dull thud. */
  private clear({ dull, isClose, place }: Voice, glide: number): void {
    const { context: { currentTime: now } } = this;
    const { most, half, least } = isClose ? CLEAR : WIDE;
    const tone = Math.max(most * 0.5 ** (this.away(place) / half), least);
    if (glide > 0) dull.frequency.setTargetAtTime(tone, now, glide);
    else dull.frequency.cancelScheduledValues(now).setValueAtTime(tone, now);
  }

  /** Metres from the ears. */
  private away(place: SoundPlace): number { return Math.hypot(place.x - this.ears[0], place.y - this.ears[1], -place.s - this.ears[2]); }

  /** Relative to the camera, so an endless world stays exact. */
  private put({ panner, place }: Pick<Voice, 'panner' | 'place'>, glide: number): void {
    const now = this.context.currentTime;
    const { positionX, positionY, positionZ } = panner;
    const [x, y, z] = [place.x - this.ears[0], place.y - this.ears[1], -place.s - this.ears[2]];
    if (glide > 0) {
      positionX.setTargetAtTime(x, now, glide);
      positionY.setTargetAtTime(y, now, glide);
      positionZ.setTargetAtTime(z, now, glide);
      return;
    }
    for (const param of [positionX, positionY, positionZ]) param.cancelScheduledValues(now);
    positionX.setValueAtTime(x, now);
    positionY.setValueAtTime(y, now);
    positionZ.setValueAtTime(z, now);
  }
}

/** A browser lets a page sound only after a click or a key. A hidden page is silent, because its game waits too. */
export function wakeWithPlayer(context: AudioContext): void {
  const follow = () => { void (document.hidden ? context.suspend() : context.resume()); };
  for (const event of ['pointerdown', 'keydown', 'touchend'] as const) addEventListener(event, follow, { passive: true });
  document.addEventListener('visibilitychange', follow);
}

/* 浏览器录音 → 16kHz 单声道 16-bit PCM WAV（DeepSeek 语音识别接口要求 WAV 或 Ogg Opus，≤120 秒、≤8MB） */

const TARGET_RATE = 16000;
const MAX_SECONDS = 118;

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const dv = new DataView(buf);
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  dv.setUint32(4, 36 + samples.length * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 2, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  w(36, 'data');
  dv.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    dv.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function mergeChunks(chunks: Float32Array[]): Float32Array {
  let len = 0;
  for (const c of chunks) len += c.length;
  const out = new Float32Array(len);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = pos - i0;
    out[i] = (input[i0] || 0) * (1 - frac) + (input[i1] || 0) * frac;
  }
  return out;
}

export class WavRecorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private proc: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private sampleRate = 44100;
  private maxTimer: number | null = null;
  private startedAt = 0;
  onAutoStop: (() => void) | null = null;
  recording = false;

  static supported(): boolean {
    return typeof window !== 'undefined' && !!navigator.mediaDevices && !!navigator.mediaDevices.getUserMedia && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  }

  async start() {
    if (!WavRecorder.supported()) throw new Error('当前环境无法使用麦克风：请通过 HTTPS 访问，并使用支持录音的浏览器');
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    try {
      await ctx.resume();
    } catch {
      /* ignore */
    }
    const source = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    this.chunks = [];
    this.sampleRate = ctx.sampleRate;
    proc.onaudioprocess = (e) => {
      if (!this.recording) return;
      const d = e.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(d));
    };
    source.connect(proc);
    proc.connect(ctx.destination);
    this.ctx = ctx;
    this.stream = stream;
    this.source = source;
    this.proc = proc;
    this.recording = true;
    this.startedAt = Date.now();
    this.maxTimer = window.setTimeout(() => {
      if (this.recording) this.onAutoStop?.();
    }, MAX_SECONDS * 1000);
  }

  elapsedSeconds(): number {
    return this.recording ? Math.min(MAX_SECONDS, Math.floor((Date.now() - this.startedAt) / 1000)) : 0;
  }

  private teardown() {
    this.recording = false;
    if (this.maxTimer !== null) {
      window.clearTimeout(this.maxTimer);
      this.maxTimer = null;
    }
    try {
      this.proc?.disconnect();
      this.source?.disconnect();
    } catch {
      /* ignore */
    }
    try {
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      /* ignore */
    }
    try {
      this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.proc = null;
    this.source = null;
    this.stream = null;
    this.ctx = null;
  }

  /** 结束录音并返回 WAV Blob */
  async stop(): Promise<Blob> {
    const chunks = this.chunks;
    const rate = this.sampleRate;
    this.teardown();
    const merged = mergeChunks(chunks);
    const pcm16k = resample(merged, rate, TARGET_RATE);
    return encodeWav(pcm16k, TARGET_RATE);
  }

  cancel() {
    this.teardown();
    this.chunks = [];
  }
}

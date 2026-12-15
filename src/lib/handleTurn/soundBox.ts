/*
 * 소리 설계도(sound.ts)를 실제로 내는 곳(#505) — Web Audio. 파일도 라이브러리도 쓰지 않아 앱 용량이 늘지 않는다.
 * 브라우저는 사람이 화면을 누르기 전에는 소리를 못 내게 막아서, 소리를 켜는 버튼을 누르는 순간 `unlock()` 을 불러야 한다.
 * 한 번 켜진 뒤에는 손가락을 움직이다 나는 소리(누르기가 아닌 움직임)도 난다.
 */

import type { SoundPlan } from "./sound";

/** 설계도의 한 조각은 이 시간(초) 안에 커졌다가 */
const ATTACK = 0.0015;
/** 이 세기까지 줄어든다(거의 안 들리는 값. 0 은 지수 감쇠가 못 간다) */
const FLOOR = 0.001;
/** 전체 소리에 곱하는 값. 소리 크기(작게·보통·크게)가 여기에 곱해진다 */
const MASTER = 0.8;
/**
 * 설계도의 세기는 여러 조각이 겹쳐도 합이 1을 넘지 않게 낮게 짠 값이다(sound.test.ts). 오프라인으로 그려 보니
 * 그대로는 최고 0.05~0.16이라 휴대폰 스피커에서 작게 들린다. 낼 때 이만큼 키우고, 넘치는 것은 아래 한계 장치가 눌러 준다.
 */
const BOOST = 3;
const NOISE_SECONDS = 0.6;

/** 같은 값이 나오는 난수(mulberry32). 시험할 때마다 소리가 달라지지 않게 한다 */
function seededNoise(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
    };
}

/** 잡음 소리의 재료 — 흰 잡음 0.6초 */
export function createNoiseBuffer(ctx: BaseAudioContext, seed = 1): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const next = seededNoise(seed);
    for (let i = 0; i < length; i++) data[i] = next();
    return buffer;
}

/**
 * 소리가 나가는 길 — 전체 크기를 정하는 마스터 → 한계 장치 → 스피커. 한계 장치는 소리가 겹쳐 커져도 깨지지 않게 눌러 준다.
 * 실제 기기와 소리를 그려 보는 곳이 같은 길을 쓴다. 돌려주는 것이 소리를 이어 붙일 자리다.
 */
export function createOutput(ctx: BaseAudioContext, volume: number): GainNode {
    const master = ctx.createGain();
    master.gain.value = volume * MASTER;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.06;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    return master;
}

function envelope(param: AudioParam, start: number, end: number, peak: number) {
    param.setValueAtTime(FLOOR, start);
    param.linearRampToValueAtTime(peak, start + ATTACK);
    param.exponentialRampToValueAtTime(FLOOR, end);
}

/**
 * 설계도 한 장을 `when`(초, 그 컨텍스트의 시계) 에 맞춰 낸다.
 * 실제 기기(AudioContext)와 소리를 그려 보는 곳(OfflineAudioContext)이 같은 함수를 쓴다.
 */
export function schedulePlan(
    ctx: BaseAudioContext,
    out: AudioNode,
    plan: SoundPlan,
    when: number,
    noise: AudioBuffer,
): void {
    for (const part of plan.parts) {
        const start = when + part.at / 1000;
        const end = start + part.dur / 1000;
        const gain = ctx.createGain();
        envelope(gain.gain, start, end, part.gain * BOOST);
        gain.connect(out);

        if (part.kind === "tone") {
            const osc = ctx.createOscillator();
            osc.type = part.wave;
            osc.frequency.setValueAtTime(part.from, start);
            if (part.to !== part.from) osc.frequency.exponentialRampToValueAtTime(part.to, end);
            osc.connect(gain);
            osc.start(start);
            osc.stop(end + 0.02);
            osc.onended = () => {
                osc.disconnect();
                gain.disconnect();
            };
        } else {
            const source = ctx.createBufferSource();
            source.buffer = noise;
            source.loop = true;
            const filter = ctx.createBiquadFilter();
            filter.type = part.filter;
            filter.Q.value = part.q;
            filter.frequency.setValueAtTime(part.freq, start);
            if (part.freqTo !== undefined) filter.frequency.exponentialRampToValueAtTime(part.freqTo, end);
            source.connect(filter);
            filter.connect(gain);
            source.start(start);
            source.stop(end + 0.02);
            source.onended = () => {
                source.disconnect();
                filter.disconnect();
                gain.disconnect();
            };
        }
    }
}

type AudioContextConstructor = typeof AudioContext;

/** 사파리가 예전 이름만 쓰는 오래된 기기까지 */
function audioContextConstructor(): AudioContextConstructor | undefined {
    if (typeof window === "undefined") return undefined;
    return (
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
    );
}

export interface LatencyInfo {
    /** 소리를 만들어 내보내기까지(초). 브라우저가 알려 주지 않으면 null */
    base: number | null;
    /** 소리가 스피커까지 가는 데 걸리는 시간(초). 알려 주지 않는 브라우저가 많다 */
    output: number | null;
    sampleRate: number | null;
}

export class SoundBox {
    private ctx: AudioContext | null = null;
    private master: GainNode | null = null;
    private noise: AudioBuffer | null = null;
    private volume = 0.75;

    /** 소리를 낼 수 있는 기기인가 */
    static supported(): boolean {
        return audioContextConstructor() !== undefined;
    }

    /** 화면을 누르는 순간에 부른다. 처음이면 소리 장치를 만들고, 멈춰 있으면 깨운다. 잘 되면 true */
    unlock(): boolean {
        if (!this.ctx) {
            const Constructor = audioContextConstructor();
            if (!Constructor) return false;
            try {
                this.ctx = new Constructor({ latencyHint: "interactive" });
            } catch {
                return false;
            }
            this.master = createOutput(this.ctx, this.volume);
            this.noise = createNoiseBuffer(this.ctx);
        }
        if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
        return true;
    }

    /** 소리 장치의 상태. 만들기 전에는 "none" */
    get state(): "none" | AudioContextState {
        return this.ctx?.state ?? "none";
    }

    /** 전체 소리 크기(0~1). 켜 둔 채로 바꿀 수 있다 */
    setVolume(volume: number): void {
        this.volume = Math.min(1, Math.max(0, volume));
        if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.volume * MASTER, this.ctx.currentTime, 0.01);
    }

    /** 설계도를 `delayMs` 뒤에 낸다. 소리 장치가 없으면 false */
    play(plan: SoundPlan, delayMs = 0): boolean {
        if (!this.ctx || !this.master || !this.noise) return false;
        if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => undefined);
        // 지금 시각에 바로 내면 앞부분이 잘릴 수 있어 4ms 뒤로 잡는다
        schedulePlan(this.ctx, this.master, plan, this.ctx.currentTime + 0.004 + delayMs / 1000, this.noise);
        return true;
    }

    latency(): LatencyInfo {
        const ctx = this.ctx;
        if (!ctx) return { base: null, output: null, sampleRate: null };
        const output = (ctx as AudioContext & { outputLatency?: number }).outputLatency;
        return {
            base: typeof ctx.baseLatency === "number" ? ctx.baseLatency : null,
            output: typeof output === "number" && output > 0 ? output : null,
            sampleRate: ctx.sampleRate,
        };
    }

    close(): void {
        void this.ctx?.close().catch(() => undefined);
        this.ctx = null;
        this.master = null;
        this.noise = null;
    }
}

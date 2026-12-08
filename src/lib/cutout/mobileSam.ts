import { ORT_BASE } from "./engine";
import type { Mask } from "./mask";

/*
 * MobileSAM(#380) — 사진 속 물건을 눌러서 오린다. 자동 오리기가 잘 안 될 때 사용자가 직접 오리는 길로 쓴다
 * (평소에는 `engine.ts` 의 자동 오리기를 쓴다 — 사용자 결정).
 *
 * 인코더(약 28MB)가 사진을 한 번 읽고, 디코더(약 16MB)가 누른 점마다 모양을 낸다. 인코더는 느리고(데스크톱 2초 남짓,
 * 휴대폰은 더 걸린다) 디코더는 빠르다(0.1초) — 사진마다 인코더를 한 번만 돌리고 점은 몇 번이고 바꿔 누를 수 있다.
 * 파일은 Apache-2.0(MobileSAM, Segment Anything)이다. 아래 값은 실제로 받아 열어 본 것이다:
 * - 인코더 입력: [높이, 너비, 3] 부동소수, **0~255 그대로**(0~1 로 주면 사진 전체가 물건이 된다). 정규화는 모델 안에서 한다
 * - 점의 좌표: 긴 변을 1024 로 맞춘 틀 기준, 마지막에 "점 아님"(라벨 -1)을 하나 붙인다
 * - 디코더(multi) 출력: 후보 4개 — 첫째는 한 개짜리 결과, 나머지 셋은 부분 → 전체 순서. 한 점만 눌러도 전체가 필요하면
 *   가장 큰 후보를 고른다. 입을 눌렀을 때 한 개짜리는 입만(2.2%), 마지막 후보는 오리 전체(16.5%)였다(#380)
 */

/** 받은 파일이 바뀌지 않게 커밋을 고정한다. 앱에서 쓸 때는 우리 주소에 두고 이 해시로 확인한다 */
export const SAM_REVISION = "465be8e75889fea5afd37924f678ad6559ed5439";
const SAM_BASE = `https://huggingface.co/Heliosoph/sam-onnx/resolve/${SAM_REVISION}/`;

export const SAM_FILES = {
    encoder: {
        url: `${SAM_BASE}mobile_sam_image_encoder.onnx`,
        bytes: 28_157_093,
        sha256: "580f5fb648ea1062c0aabc26217aed56921985f03f0cbbd852bba81d760cc749",
    },
    decoder: {
        url: `${SAM_BASE}sam_mask_decoder_multi.onnx`,
        bytes: 16_496_559,
        sha256: "8976b90a87ba50a6a72217a5ff994f7d25ce16f2229fcc1ed259e1294c622ffe",
    },
} as const;

/** 처음 한 번 받는 크기(바이트) — 인코더와 디코더. 실행 파일(onnxruntime)은 자동 오리기와 같은 것을 쓴다 */
export const SAM_DOWNLOAD_BYTES = SAM_FILES.encoder.bytes + SAM_FILES.decoder.bytes;

/** 인코더가 받는 정사각형의 한 변 */
export const SAM_EDGE = 1024;

export interface SamLayout {
    /** 원래 사진 → 1024 틀의 배율 */
    scale: number;
    /** 1024 틀 안에서 사진이 차지하는 크기 */
    width: number;
    height: number;
}

/** 긴 변을 1024 로 맞춘다. 사진이 작아도 늘려서 맞춘다(모델이 그렇게 학습됐다) */
export function samLayout(width: number, height: number): SamLayout {
    const scale = SAM_EDGE / Math.max(width, height);
    return {
        scale,
        width: Math.min(SAM_EDGE, Math.round(width * scale)),
        height: Math.min(SAM_EDGE, Math.round(height * scale)),
    };
}

/**
 * 1024 틀로 줄인 사진(RGBA)을 인코더 입력으로: 높이×너비×3(HWC) 부동소수, 0~255 그대로, 남는 곳은 0.
 * `rgba` 의 크기는 `layout.width`×`layout.height` 이다.
 */
export function toSamInput(rgba: Uint8ClampedArray, layout: SamLayout): Float32Array {
    const out = new Float32Array(SAM_EDGE * SAM_EDGE * 3);
    for (let y = 0; y < layout.height; y++) {
        for (let x = 0; x < layout.width; x++) {
            const from = (y * layout.width + x) * 4;
            const to = (y * SAM_EDGE + x) * 3;
            out[to] = rgba[from];
            out[to + 1] = rgba[from + 1];
            out[to + 2] = rgba[from + 2];
        }
    }
    return out;
}

/** 사용자가 누른 점. 좌표는 원래 사진 기준 0~1 이고, 라벨 1 은 "여기가 물건", 0 은 "여기는 물건이 아님" */
export interface SamPoint {
    x: number;
    y: number;
    label: 0 | 1;
}

/** 디코더에 넣을 점: 1024 틀의 좌표로 바꾸고, 마지막에 "점 아님"(0,0, 라벨 -1)을 붙인다 */
export function toSamPrompt(
    points: readonly SamPoint[],
    layout: SamLayout,
    width: number,
    height: number,
): { coords: Float32Array; labels: Float32Array; count: number } {
    const count = points.length + 1;
    const coords = new Float32Array(count * 2);
    const labels = new Float32Array(count);
    points.forEach((point, index) => {
        coords[index * 2] = point.x * width * layout.scale;
        coords[index * 2 + 1] = point.y * height * layout.scale;
        labels[index] = point.label;
    });
    labels[count - 1] = -1;
    return { coords, labels, count };
}

/**
 * 후보 가운데 보여 줄 것을 고른다. 첫째(한 개짜리)를 뺀 나머지 중에서, 모델이 맞다고 본 정도(`ious`)가 `minIou` 이상인 것 가운데
 * 가장 큰 것 — 한 점만 눌러도 물건 전체가 나오게. 그런 것이 없으면 맞다고 본 정도가 가장 높은 것. 후보가 하나뿐이면 그것.
 */
export function pickWholeCandidate(areas: readonly number[], ious: readonly number[], minIou = 0.85): number {
    if (areas.length <= 1) return 0;
    let best = -1;
    for (let i = 1; i < areas.length; i++) {
        if (ious[i] >= minIou && (best < 0 || areas[i] > areas[best])) best = i;
    }
    if (best >= 0) return best;
    let top = 1;
    for (let i = 2; i < areas.length; i++) if (ious[i] > ious[top]) top = i;
    return top;
}

/** 디코더가 내놓은 점수(logit)를 0~1 마스크로. 0 이 경계이고 값이 클수록 확실히 물건이다 */
export function samMaskFromLogits(logits: Float32Array, offset: number, width: number, height: number): Mask {
    const data = new Float32Array(width * height);
    for (let i = 0; i < data.length; i++) data[i] = 1 / (1 + Math.exp(-logits[offset + i]));
    return { width, height, data };
}

// ───────────────────────────── 아래는 브라우저에서만 돈다 ─────────────────────────────

interface Tensor {
    data: Float32Array;
    dims: readonly number[];
}

interface OrtSession {
    run(feeds: Record<string, unknown>): Promise<Record<string, Tensor>>;
}

interface OrtModule {
    env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
    Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
    InferenceSession: { create(model: Uint8Array, options: unknown): Promise<OrtSession> };
}

interface SamRuntime {
    ort: OrtModule;
    encoder: OrtSession;
    decoder: OrtSession;
}

let runtime: Promise<SamRuntime> | null = null;
/** 한 번에 하나씩 돌린다 — 실행기는 한 세션을 동시에 두 번 돌리지 못한다 */
let queue: Promise<unknown> = Promise.resolve();

const CACHE_NAME = "nemo-lab-sam";

const sha256Hex = async (bytes: Uint8Array) =>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
        b.toString(16).padStart(2, "0"),
    ).join("");

/** 파일을 받는다. 시험 화면에서는 브라우저 캐시 저장소에 담아 다시 받지 않게 한다. 받는 동안 진행을 알린다 */
async function download(
    file: { url: string; bytes: number; sha256: string },
    onBytes: (loaded: number) => void,
): Promise<Uint8Array> {
    const cache = typeof caches === "undefined" ? null : await caches.open(CACHE_NAME);
    const hit = await cache?.match(file.url);
    const response = hit ?? (await fetch(file.url));
    if (!response.ok || !response.body) throw new Error(`모델을 받지 못했어요 (${response.status})`);

    const reader = response.clone().body!.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        onBytes(loaded);
    }
    const bytes = new Uint8Array(loaded);
    let at = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, at);
        at += chunk.length;
    }
    // 반쯤 받은 파일이나 바뀐 파일을 쓰지 않게 한다. crypto.subtle 은 HTTPS·localhost 에만 있다
    if (globalThis.crypto?.subtle && (await sha256Hex(bytes)) !== file.sha256) {
        throw new Error("받은 모델 파일이 맞지 않아요");
    }
    if (!hit) await cache?.put(file.url, response);
    return bytes;
}

/** 이 기기에 받아 둔 MobileSAM 파일을 지운다(시험 화면의 저장 공간 정리) */
export async function clearSamDownloads(): Promise<void> {
    runtime = null;
    if (typeof caches !== "undefined") await caches.delete(CACHE_NAME);
}

/** 받아 둔 MobileSAM 파일이 있는가 */
export async function hasSamDownloads(): Promise<boolean> {
    if (typeof caches === "undefined") return false;
    const cache = await caches.open(CACHE_NAME);
    return (
        (await cache.match(SAM_FILES.encoder.url)) !== undefined &&
        (await cache.match(SAM_FILES.decoder.url)) !== undefined
    );
}

/**
 * 모델 두 개를 받아 준비한다. 여러 번 불러도 한 번만 받는다. 실패하면 다음에 다시 해 볼 수 있게 잊는다.
 * 처음이면 약 45MB 를 받는다 — 사용자가 누를 때만 부를 것(결정 기록 0010 "처음 한 번만 묻는다").
 */
export function prepareSam(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    runtime ??= (async () => {
        let encoderBytes = 0;
        let decoderBytes = 0;
        const report = () => onProgress?.(encoderBytes + decoderBytes, SAM_DOWNLOAD_BYTES);
        const [ort, encoderModel, decoderModel] = await Promise.all([
            import(/* webpackIgnore: true */ `${ORT_BASE}ort.wasm.min.mjs`) as Promise<OrtModule>,
            download(SAM_FILES.encoder, (loaded) => {
                encoderBytes = loaded;
                report();
            }),
            download(SAM_FILES.decoder, (loaded) => {
                decoderBytes = loaded;
                report();
            }),
        ]);
        ort.env.wasm.wasmPaths = ORT_BASE;
        ort.env.wasm.numThreads = 1;
        // 인코더가 휴대폰에서 몇 초 걸리므로 작업자에서 돌려 화면이 멈추지 않게 한다(자동 오리기와 같다)
        ort.env.wasm.proxy = true;
        const options = { executionProviders: ["wasm"] };
        const encoder = await ort.InferenceSession.create(encoderModel, options);
        const decoder = await ort.InferenceSession.create(decoderModel, options);
        return { ort, encoder, decoder };
    })();
    const pending = runtime;
    pending.catch(() => {
        if (runtime === pending) runtime = null;
    });
    return pending.then(() => undefined);
}

function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const job = queue.then(work);
    queue = job.catch(() => undefined);
    return job;
}

/** 인코더가 사진을 읽은 결과. 점을 바꿔 누를 때마다 다시 쓴다 */
export interface SamEmbedding {
    layout: SamLayout;
    /** 원래 사진(캔버스)의 크기 */
    width: number;
    height: number;
    /**
     * 인코더 결과의 복사본. 텐서를 그대로 들고 있으면 안 된다 — 작업자로 넘기는 순간 메모리가 넘어가 버려서(detached)
     * 같은 사진에 점을 다시 누르는 두 번째 실행부터 멈춘다. 쓸 때마다 이 복사본으로 새 텐서를 만든다.
     */
    embedding: { data: Float32Array; dims: number[] };
    /** 인코더가 걸린 시간(ms) */
    ms: number;
}

/** 사진 한 장을 인코더에 넣는다. 느리다 — 사진마다 한 번만 부른다 */
export function embedImage(source: HTMLCanvasElement): Promise<SamEmbedding> {
    return enqueue(async () => {
        await prepareSam();
        const { ort, encoder } = await runtime!;
        const startedAt = performance.now();
        const layout = samLayout(source.width, source.height);
        const small = document.createElement("canvas");
        small.width = layout.width;
        small.height = layout.height;
        const context = small.getContext("2d", { willReadFrequently: true });
        if (!context) throw new Error("캔버스를 쓸 수 없어요");
        context.drawImage(source, 0, 0, layout.width, layout.height);
        const input = toSamInput(context.getImageData(0, 0, layout.width, layout.height).data, layout);
        const outputs = await encoder.run({ input_image: new ort.Tensor("float32", input, [SAM_EDGE, SAM_EDGE, 3]) });
        return {
            layout,
            width: source.width,
            height: source.height,
            embedding: {
                data: new Float32Array(outputs.image_embeddings.data),
                dims: [...outputs.image_embeddings.dims],
            },
            ms: Math.round(performance.now() - startedAt),
        };
    });
}

export interface SamResult {
    /** 디코더가 내놓은 후보 모양 전부. 첫째는 한 개짜리 결과, 나머지는 부분 → 전체 */
    candidates: Mask[];
    /** 후보마다 모델이 맞다고 본 정도(0~1) */
    ious: number[];
    /** 보여 줄 후보 번호 — 가장 큰 것(전체) */
    chosen: number;
    /** 디코더가 걸린 시간(ms) */
    ms: number;
}

/** 누른 점들로 모양을 낸다. 점이 하나도 없으면 던진다 */
export function segmentWithPoints(embedded: SamEmbedding, points: readonly SamPoint[]): Promise<SamResult> {
    if (points.length === 0) return Promise.reject(new Error("누른 점이 없어요"));
    return enqueue(async () => {
        const { ort, decoder } = await runtime!;
        const startedAt = performance.now();
        const { width, height } = embedded;
        const prompt = toSamPrompt(points, embedded.layout, width, height);
        const outputs = await decoder.run({
            image_embeddings: new ort.Tensor("float32", embedded.embedding.data.slice(), embedded.embedding.dims),
            point_coords: new ort.Tensor("float32", prompt.coords, [1, prompt.count, 2]),
            point_labels: new ort.Tensor("float32", prompt.labels, [1, prompt.count]),
            mask_input: new ort.Tensor("float32", new Float32Array(256 * 256), [1, 1, 256, 256]),
            has_mask_input: new ort.Tensor("float32", Float32Array.from([0]), [1]),
            orig_im_size: new ort.Tensor("float32", Float32Array.from([height, width]), [2]),
        });
        const masks = outputs.masks;
        const candidates = masks.dims[1];
        const area = width * height;
        const list: Mask[] = [];
        const areas: number[] = [];
        for (let k = 0; k < candidates; k++) {
            const mask = samMaskFromLogits(masks.data, k * area, width, height);
            list.push(mask);
            let on = 0;
            for (let i = 0; i < area; i++) if (masks.data[k * area + i] > 0) on += 1;
            areas.push(on);
        }
        const ious = Array.from(outputs.iou_predictions.data);
        return {
            candidates: list,
            ious,
            chosen: pickWholeCandidate(areas, ious),
            ms: Math.round(performance.now() - startedAt),
        };
    });
}

import { isAssetCached } from "@/lib/models/prefetch";
import { assetBytes, findAsset } from "@/lib/models/registry";

import { GOODS_OPTIONS, findCandidates, type Found } from "./goods";
import { componentsAt, coverage, keepSoft, normalizeRange, resizeMask, type Mask } from "./mask";
import { loadToCanvas, maskToPng } from "./render";

/*
 * 누끼의 자동 오리기(#261, 결정 기록 0010). U²-Netp 를 onnxruntime-web(wasm)으로 기기 안에서 돌린다.
 * 사진은 기기 밖으로 나가지 않는다.
 *
 * 모델과 실행 파일은 앱 주소에서 받는다(public/models, public/vendor). 번들러를 거치지 않고 그 주소에서 바로
 * 불러오므로(webpackIgnore) 앱 번들이 커지지 않고, 쓰는 사람만 처음 한 번 받는다. 서비스 워커가 받은 것을 담아 두어
 * 그 뒤에는 오프라인에서도 돈다(sw.ts 의 cutout-model).
 */

/** package.json 의 onnxruntime-web 버전과 같아야 한다 — scripts/vendor-ort.mjs 가 이 버전 폴더에 복사한다. 테스트가 맞춰 본다 */
export const ORT_VERSION = "1.31.1";
export const ORT_BASE = `/vendor/onnxruntime-web/${ORT_VERSION}/`;
/** 파일 이름에 해시 앞자리를 넣어, 모델을 바꾸면 주소도 바뀌게 한다(서비스 워커 캐시가 옛 파일을 내주지 않게) */
export const MODEL_URL = "/models/u2netp-309c8469.onnx";
export const MODEL_SHA256 = "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8";
/** 오리기에 쓰는 파일의 목록(src/lib/models/registry.json). 미리 받아 두는 일(#340)도 이 목록을 쓴다 */
export const CUTOUT_ASSET = findAsset("cutout");
/** 처음 한 번 받는 크기(바이트) — 모델과 실행 파일 셋. 안내 문구에 쓴다. 테스트가 실제 파일 크기와 맞춰 본다 */
export const FIRST_DOWNLOAD_BYTES = assetBytes(CUTOUT_ASSET);

/** 한 번 준비를 마친 기기에 남기는 표시. 버전이 바뀌면 다시 묻도록 값에 버전을 넣는다 */
const READY_KEY = "nemo:cutout-ready";
const READY_VALUE = `${ORT_VERSION}|${MODEL_URL}`;
const SIZE = 320;
const IMAGENET_MEAN = [0.485, 0.456, 0.406];
const IMAGENET_STD = [0.229, 0.224, 0.225];

/** 물건이 이보다 작거나(거의 못 찾음) 크면(사진 전체를 물건으로 봄) 오린 것으로 치지 않는다 */
const MIN_COVERAGE = 0.02;
const MAX_COVERAGE = 0.95;

interface OrtModule {
    env: { wasm: { wasmPaths: string; numThreads: number; proxy: boolean } };
    Tensor: new (type: "float32", data: Float32Array, dims: number[]) => unknown;
    InferenceSession: {
        create(model: Uint8Array, options: unknown): Promise<Session>;
    };
}

interface Session {
    inputNames: string[];
    outputNames: string[];
    run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>>;
}

interface Cutter {
    ort: OrtModule;
    session: Session;
}

export interface AutoCutout {
    /** 사진(긴 변 WORK_EDGE 로 줄인 것)과 같은 크기의 마스크 */
    mask: Mask;
    /** 사진 기록에 저장할 마스크 PNG */
    png: Blob;
    /** 물건이 차지한 비율 */
    coverage: number;
    runMs: number;
}

/** RGBA(320×320) → U²-Net 입력(1×3×320×320, 채널별 정규화). rembg 와 같은 전처리 */
export function toU2netInput(rgba: Uint8ClampedArray, size = SIZE): Float32Array {
    const plane = size * size;
    const input = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) {
        for (let c = 0; c < 3; c++) input[c * plane + i] = (rgba[i * 4 + c] / 255 - IMAGENET_MEAN[c]) / IMAGENET_STD[c];
    }
    return input;
}

/** 오린 결과를 쓸 만한가 — 물건을 거의 못 찾았거나 사진 전체를 물건으로 봤으면 아니다 */
export function isUsableCutout(share: number): boolean {
    return share >= MIN_COVERAGE && share <= MAX_COVERAGE;
}

const sha256Hex = async (bytes: Uint8Array) =>
    Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (b) =>
        b.toString(16).padStart(2, "0"),
    ).join("");

let cutter: Promise<Cutter> | null = null;

/**
 * 모델과 실행 파일을 받아 준비한다. 여러 번 불러도 한 번만 받는다. 실패하면 다음에 다시 해 볼 수 있게 잊는다.
 * 처음이면 약 19MB 를 받는다 — 사용자가 누를 때만 부를 것(결정 기록 0010 "처음 한 번만 묻는다").
 */
export function prepareCutter(): Promise<void> {
    cutter ??= (async () => {
        const [ort, response] = await Promise.all([
            import(/* webpackIgnore: true */ `${ORT_BASE}ort.wasm.min.mjs`) as Promise<OrtModule>,
            fetch(MODEL_URL),
        ]);
        if (!response.ok) throw new Error(`모델을 받지 못했어요 (${response.status})`);
        const model = new Uint8Array(await response.arrayBuffer());
        // 캐시에 반쯤 받은 파일이 남는 일 등을 막는다. crypto.subtle 은 HTTPS·localhost 에만 있다
        if (globalThis.crypto?.subtle && (await sha256Hex(model)) !== MODEL_SHA256) {
            throw new Error("받은 모델 파일이 맞지 않아요");
        }
        ort.env.wasm.wasmPaths = ORT_BASE;
        // 여러 스레드는 cross-origin isolation 헤더가 있어야 한다. 이 앱은 그 헤더를 두지 않으니 하나로 돈다
        ort.env.wasm.numThreads = 1;
        // 작업자(Worker)에서 돌린다. 화면 스레드에서 돌리면 한 번 오리는 동안(휴대폰에서 3초 남짓) 화면이 통째로 멈춘다 —
        // 반응 카드의 기계 움직임도 멈춘다. 휴대폰 흉내(CPU 4배 느리게)에서 화면 스레드가 멈춘 가장 긴 시간이
        // 3.2초 → 17ms 가 됐다(#262). 작업자도 같은 주소의 파일을 쓰므로 서비스 워커 캐시를 그대로 탄다
        ort.env.wasm.proxy = true;
        const session = await ort.InferenceSession.create(model, { executionProviders: ["wasm"] });
        try {
            localStorage.setItem(READY_KEY, READY_VALUE);
        } catch {
            // 저장소를 못 쓰면 다음에 다시 물을 뿐이다
        }
        return { ort, session };
    })();
    const pending = cutter;
    pending.catch(() => {
        if (cutter === pending) cutter = null;
    });
    return pending.then(() => undefined);
}

/**
 * 이 기기에서 묻지 않고 바로 오려도 되는가 — 모델과 실행 파일이 모두 기기에 받아져 있으면 된다.
 * 앱이 한가할 때 미리 받아 두거나(#340) 전에 한 번 받았으면 네트워크를 쓰지 않으니 물을 까닭이 없다.
 * 저장 공간 정리 등으로 캐시가 지워졌으면 다시 19MB 를 받아야 하니 false 다.
 */
export async function isCutterReady(): Promise<boolean> {
    // 서비스 워커가 없으면(개발 서버 등) 브라우저 캐시에 맡긴다 — 전에 준비를 마쳤는지만 본다
    if (typeof caches === "undefined" || !navigator.serviceWorker?.controller) {
        try {
            return localStorage.getItem(READY_KEY) === READY_VALUE;
        } catch {
            return false;
        }
    }
    return isAssetCached(CUTOUT_ASSET);
}

/** 한 번에 하나씩 돌린다 — 실행기는 한 세션을 동시에 두 번 돌리지 못한다 */
let queue: Promise<unknown> = Promise.resolve();

/** 줄에 세워 차례로 돌린다. 하나가 실패해도 다음 것은 돈다 */
function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const job = queue.then(work);
    queue = job.catch(() => undefined);
    return job;
}

/** 준비를 마친 모델로 사진 한 장의 "물건일 가능성" 지도를 얻는다. 사진 크기로 늘린 0~1 값이다 */
async function runSaliency(source: HTMLCanvasElement): Promise<Mask> {
    const { ort, session } = await cutter!;
    const small = document.createElement("canvas");
    small.width = SIZE;
    small.height = SIZE;
    const context = small.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("캔버스를 쓸 수 없어요");
    context.drawImage(source, 0, 0, SIZE, SIZE);
    const tensor = new ort.Tensor("float32", toU2netInput(context.getImageData(0, 0, SIZE, SIZE).data), [
        1,
        3,
        SIZE,
        SIZE,
    ]);
    const outputs = await session.run({ [session.inputNames[0]]: tensor });
    // 여러 출력 중 첫째가 합친(fused) 결과다
    const saliency = normalizeRange(outputs[session.outputNames[0]].data, SIZE, SIZE);
    return resizeMask(saliency, source.width, source.height);
}

/**
 * 캔버스의 사진 한 장에서 모델이 본 "물건일 가능성" 지도를 얻는다(0~1, 사진과 같은 크기). 덩어리 정리는 하지 않는다.
 * 지금 방식(`autoCutout`)과 같은 모델·같은 전처리라서, 시험 화면(#380)이 방법을 바꿔 가며 견주는 데 쓴다.
 * 준비되지 않았으면 먼저 준비한다(prepareCutter).
 */
export function saliencyOf(source: HTMLCanvasElement): Promise<Mask> {
    return enqueue(async () => {
        await prepareCutter();
        return runSaliency(source);
    });
}

/** 모델이 본 지도에서 오린 모양을 만든다. 쓸 만하지 않으면 null */
async function cutoutFromSoft(soft: Mask, startedAt: number): Promise<AutoCutout | null> {
    // 가장 큰 덩어리 둘레만 남겨 부스러기를 치운다. 가장자리의 부드러움은 그대로 둔다
    const mask = keepSoft(soft, componentsAt(soft, []));
    const share = coverage(mask);
    if (!isUsableCutout(share)) return null;
    return { mask, png: await maskToPng(mask), coverage: share, runMs: Math.round(performance.now() - startedAt) };
}

/**
 * 사진에서 물건을 자동으로 오린다. 준비되지 않았으면 먼저 준비한다(prepareCutter).
 * 쓸 만하지 않으면(isUsableCutout) null — 이때는 아무것도 저장하지 않는다.
 */
export function autoCutout(photo: Blob): Promise<AutoCutout | null> {
    return enqueue(async () => {
        await prepareCutter();
        const startedAt = performance.now();
        const source = await loadToCanvas(photo);
        return cutoutFromSoft(await runSaliency(source), startedAt);
    });
}

export interface CutoutAndGoods {
    /** 가장 두드러진 물건을 오린 모양. 쓸 만하지 않으면 null */
    cutout: AutoCutout | null;
    /** 같은 지도에서 찾은 물건 후보들(#495) */
    found: Found;
}

/**
 * `autoCutout` 과 같은 한 번의 모델 실행으로 사진 안의 물건 후보도 함께 찾는다 — 사진 한 장에 물건이 여럿인지 알리려고
 * 모델을 한 번 더 돌리지 않게.
 */
export function autoCutoutAndGoods(photo: Blob): Promise<CutoutAndGoods> {
    return enqueue(async () => {
        await prepareCutter();
        const startedAt = performance.now();
        const source = await loadToCanvas(photo);
        const soft = await runSaliency(source);
        return { cutout: await cutoutFromSoft(soft, startedAt), found: findCandidates(soft, GOODS_OPTIONS) };
    });
}

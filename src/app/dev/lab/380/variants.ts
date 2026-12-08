import { isUsableCutout, saliencyOf } from "@/lib/cutout/engine";
import { componentsAt, coverage, keepSoft, maskBox, type Mask } from "@/lib/cutout/mask";
import { embedImage, segmentWithPoints } from "@/lib/cutout/mobileSam";
import {
    expandBox,
    fillSmallHoles,
    guidedRefine,
    deepestPoint,
    keepNearComponents,
    pasteMask,
} from "@/lib/cutout/refine";

/*
 * 누끼를 따는 방법들(#380). 같은 사진에 방법을 바꿔 가며 돌려 견준다. 브라우저에서만 돈다(캔버스, 모델).
 * 자르고 붙이는 계산은 `@/lib/cutout/refine` 의 순수 함수가 맡고, 여기서는 순서만 짠다.
 */

export interface Variant {
    id: string;
    label: string;
    /** 한 줄 설명 */
    description: string;
}

export const VARIANTS: readonly Variant[] = [
    { id: "now", label: "지금 방식", description: "320px 로 한 번 보고, 가장 큰 덩어리만 남긴다." },
    { id: "zoom", label: "확대해 다시", description: "물건 위치를 찾은 뒤 그 부분만 확대해 한 번 더 본다." },
    {
        id: "pieces",
        label: "조각·구멍",
        description: "가까운 작은 조각(체인·고리)과 같이 찍힌 두 번째 물건을 남기고, 안쪽의 작은 구멍을 메운다.",
    },
    { id: "edge", label: "가장자리", description: "원본 사진의 밝기를 보고 흐릿한 가장자리를 윤곽에 붙인다." },
    { id: "all", label: "합친 것", description: "확대해 다시 → 조각·구멍 → 가장자리를 차례로." },
];

/** MobileSAM 은 모델을 따로 받아야 해서 켰을 때만 돌린다(`runVariants` 의 `sam` 옵션) */
export const SAM_VARIANT: Variant = {
    id: "sam",
    label: "MobileSAM(누름)",
    description:
        "자동으로 오린 모양에서 가장 두꺼운 곳(경계에서 가장 먼 점)을 사람이 한 번 누른 것처럼 오린다. 시간은 사람이 누르는 시간을 뺀 모델 시간(사진 읽기 + 모양 내기). 평소가 아니라 직접 오릴 때 쓸 방법이다.",
};

export interface Outcome {
    mask: Mask;
    /** 이 방법에 든 시간(ms). 모델을 부른 시간을 포함한다 */
    ms: number;
    /** 쓸 만한 모양이 아니다(물건이 너무 작거나 사진 전체) */
    failed: boolean;
    coverage: number;
}

const clock = () => performance.now();

/** 사진의 한 부분만 떼어 낸 캔버스 */
function cropCanvas(source: HTMLCanvasElement, box: { x: number; y: number; width: number; height: number }) {
    const canvas = document.createElement("canvas");
    canvas.width = box.width;
    canvas.height = box.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("캔버스를 쓸 수 없어요");
    context.drawImage(source, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
    return canvas;
}

/** 가장 큰 덩어리만 남기는 지금 방식의 뒷정리 */
const largestOnly = (soft: Mask) => keepSoft(soft, componentsAt(soft, []));

function outcome(mask: Mask, ms: number): Outcome {
    const share = coverage(mask);
    return { mask, ms, failed: !isUsableCutout(share), coverage: share };
}

/**
 * 사진 한 장에 모든 방법을 돌린다. 지금 방식의 모델 결과(`soft`)는 한 번만 구하고, 그것을 쓰는 방법의 시간에는
 * 그 시간을 더한다 — 방법마다 "처음부터 끝까지 걸린 시간"으로 견주기 위해서다.
 */
export async function runVariants(
    source: HTMLCanvasElement,
    rgba: Uint8ClampedArray,
    { sam = false }: { sam?: boolean } = {},
): Promise<Record<string, Outcome>> {
    const { width, height } = source;

    let started = clock();
    const soft = await saliencyOf(source);
    const base = clock() - started;
    const now = largestOnly(soft);

    // 확대해 다시: 지금 방식으로 물건 위치를 찾고, 그 둘레를 조금 넓혀 그 부분만 모델에 다시 넣는다
    started = clock();
    const box = maskBox(now);
    let zoomedSoft = soft;
    if (box) {
        const region = expandBox(box, 0.15, width, height);
        zoomedSoft = pasteMask(await saliencyOf(cropCanvas(source, region)), region, width, height);
    }
    const zoomMs = base + (clock() - started);
    const zoom = largestOnly(zoomedSoft);

    started = clock();
    const pieces = fillSmallHoles(keepNearComponents(soft));
    const piecesMs = base + (clock() - started);

    started = clock();
    const edge = guidedRefine(now, rgba);
    const edgeMs = base + (clock() - started);

    started = clock();
    const all = guidedRefine(fillSmallHoles(keepNearComponents(zoomedSoft)), rgba);
    const allMs = zoomMs + (clock() - started);

    // MobileSAM: 지금 방식으로 오린 모양에서 가장 두꺼운 곳을 한 번 누른 것으로 친다. 가장 큰 후보(전체)를 쓴다
    let samOutcome: Outcome | null = null;
    const tap = sam ? deepestPoint(now) : null;
    if (tap) {
        const embedded = await embedImage(source);
        const result = await segmentWithPoints(embedded, [{ ...tap, label: 1 }]);
        samOutcome = outcome(result.candidates[result.chosen], embedded.ms + result.ms);
    }

    return {
        ...(samOutcome && { sam: samOutcome }),
        now: outcome(now, base),
        zoom: outcome(zoom, zoomMs),
        pieces: outcome(pieces, piecesMs),
        edge: outcome(edge, edgeMs),
        all: outcome(all, allMs),
    };
}

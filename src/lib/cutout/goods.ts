import { chamfer, createMask, labelComponents, resizeMask, type Box, type Mask } from "@/lib/cutout/mask";

/*
 * 한 사진에서 물건 후보를 여러 개 찾는 계산(#483). 자동 오리기 모델이 내놓은 '물건일 가능성' 지도를 받아,
 * 서로 떨어져 있는 덩어리를 물건 하나씩으로 센다. 붙어 있는 것은 '나누기 세기'로 좁은 목을 끊어 나눈다.
 * 화면과 모델에서 떼어 두어 만든 마스크로 시험한다(candidates.test.ts).
 */

export interface Candidate {
    /** 후보의 아이디. 한 번 정해지면 바뀌지 않는다(고르기·색이 이것을 따른다). 처음 찾을 때는 읽는 순서로 1부터 매긴다 */
    id: number;
    /** 화소 수 */
    area: number;
    /** 사진에서 차지하는 비율 */
    share: number;
    /** 마스크 화소 좌표의 사각형 */
    box: Box;
    /** 사진 크기에 대한 0~1 좌표 */
    center: { x: number; y: number };
    /** 사진 가장자리에 닿는가 — 사진 밖으로 잘렸을 수 있다 */
    atEdge: boolean;
}

export interface Found {
    width: number;
    height: number;
    /** 화소마다 후보 아이디(`Candidate.id`). 후보가 아닌 곳은 0 */
    labels: Int32Array;
    /** 읽는 순서로 놓은 후보. 화면에 보이는 번호는 이 순서의 자리(1부터)다 */
    candidates: Candidate[];
    /** 새로 더하는 후보에게 줄 아이디. 지운 후보의 아이디를 다시 쓰지 않게 한 번 쓴 값은 되돌리지 않는다 */
    nextId: number;
}

export interface FindOptions {
    /** 물건으로 보는 기준(0~1) */
    threshold?: number;
    /** 붙은 것을 나누려고 가장자리에서 깎는 화소 수. 0이면 나누지 않는다 */
    split?: number;
    /** 사진에서 이 비율보다 작은 덩어리는 먼지로 보고 버린다 */
    minShare?: number;
    /** 가장 큰 덩어리의 이 비율보다 작은 덩어리는 버린다 */
    relShare?: number;
    /** 이보다 많이 찾으면 큰 것부터 이만큼만 남긴다 */
    maxCount?: number;
}

export const DEFAULTS = { threshold: 0.5, split: 0, minShare: 0.004, relShare: 0.06, maxCount: 60 } as const;

/** 후보를 찾는 마스크의 긴 변. 모델의 출력이 320×320이라 이보다 크게 볼 까닭이 없다 */
export const WORK_EDGE = 384;

/** 긴 변이 `edge` 를 넘으면 줄인다 */
export function fitMask(mask: Mask, edge = WORK_EDGE): Mask {
    const long = Math.max(mask.width, mask.height);
    if (long <= edge) return mask;
    const scale = edge / long;
    return resizeMask(mask, Math.max(1, Math.round(mask.width * scale)), Math.max(1, Math.round(mask.height * scale)));
}

/** 물건에서 `radius` 화소보다 가까운 곳(가장자리)을 깎는다. 1이 물건이다 */
export function erode(foreground: Uint8Array, width: number, height: number, radius: number): Uint8Array {
    const far = width + height;
    const distance = new Float32Array(foreground.length);
    // 배경에서 얼마나 먼가 — 배경이 씨앗이다
    for (let i = 0; i < distance.length; i++) distance[i] = foreground[i] ? far : 0;
    chamfer(distance, width, height);
    return Uint8Array.from(distance, (d) => (d > radius + 1e-4 ? 1 : 0));
}

/** 씨앗에서 물건 안쪽으로 한 칸씩 번져 가며 가까운 씨앗의 번호를 붙인다. 씨앗에 닿지 못하는 물건 화소는 0으로 둔다 */
function growSeeds(seeds: Int32Array, foreground: Uint8Array, width: number): Int32Array {
    const labels = seeds.slice();
    const queue = new Int32Array(labels.length);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < labels.length; i++) if (labels[i]) queue[tail++] = i;
    while (head < tail) {
        const index = queue[head++];
        const x = index % width;
        const label = labels[index];
        const neighbors = [x > 0 ? index - 1 : -1, x < width - 1 ? index + 1 : -1, index - width, index + width];
        for (const next of neighbors) {
            if (next < 0 || next >= labels.length || labels[next] !== 0 || !foreground[next]) continue;
            labels[next] = label;
            queue[tail++] = next;
        }
    }
    return labels;
}

/** 덩어리 번호표(`labels`, 0은 배경)를 만든다. 나누기가 켜져 있으면 깎아서 씨앗을 얻고 물건 안에서 다시 키운다 */
function labelObjects(foreground: Uint8Array, width: number, height: number, split: number): Int32Array {
    const asMask = (bits: Uint8Array): Mask => ({ width, height, data: Float32Array.from(bits) });
    if (split <= 0) return labelComponents(asMask(foreground), 0.5).labels;

    const core = labelComponents(asMask(erode(foreground, width, height, split)), 0.5);
    // 깎다가 거의 사라진 조각은 씨앗으로 치지 않는다 — 가장자리의 잔물결이 따로 물건이 되지 않게
    const seeds = new Int32Array(core.labels.length);
    const keep = new Map<number, number>();
    core.sizes.forEach((size, label) => {
        if (label > 0 && size >= 4) keep.set(label, keep.size + 1);
    });
    for (let i = 0; i < seeds.length; i++) seeds[i] = keep.get(core.labels[i]) ?? 0;

    const grown = growSeeds(seeds, foreground, width);
    // 깎여서 씨앗이 없어진 물건(아주 얇은 것)은 그대로 하나로 세어 둔다
    const rest = Uint8Array.from(grown, (label, i) => (label === 0 && foreground[i] ? 1 : 0));
    const extra = labelComponents(asMask(rest), 0.5);
    for (let i = 0; i < grown.length; i++) if (extra.labels[i]) grown[i] = keep.size + extra.labels[i];
    return grown;
}

/** 같은 줄(세로로 겹치는 것)끼리 묶어 왼쪽부터, 줄은 위부터 읽는 순서로 놓는다 */
export function readingOrder<T extends { box: Box; center: { x: number; y: number } }>(
    items: readonly T[],
    /** 마스크의 세로 화소 수 — `center.y`(0~1)를 화소로 바꾸는 데 쓴다 */
    scaleY: number,
): T[] {
    if (items.length < 2) return [...items];
    const heights = items.map((item) => item.box.height).sort((a, b) => a - b);
    const rowHeight = Math.max(1, heights[heights.length >> 1] * 0.7);
    const byTop = [...items].sort((a, b) => a.center.y - b.center.y);
    const rows: T[][] = [];
    for (const item of byTop) {
        const row = rows[rows.length - 1];
        // 줄의 첫 물건과 세로 중심이 얼마 안 다르면 같은 줄이다. `center` 는 0~1 이라 화소로 바꿔 견준다
        if (row && (item.center.y - row[0].center.y) * scaleY <= rowHeight) row.push(item);
        else rows.push([item]);
    }
    return rows.flatMap((row) => row.sort((a, b) => a.center.x - b.center.x));
}

/** 마스크에서 후보를 찾는다. 마스크가 크면 먼저 줄인다 */
export function findCandidates(soft: Mask, options: FindOptions = {}): Found {
    const { threshold, split, minShare, relShare, maxCount } = { ...DEFAULTS, ...options };
    const mask = fitMask(soft);
    const { width, height } = mask;
    const foreground = Uint8Array.from(mask.data, (value) => (value >= threshold ? 1 : 0));
    const labels = labelObjects(foreground, width, height, split);

    const total = width * height;
    const all = describe(labels, width, height);
    const biggest = Math.max(0, ...all.map((item) => item.area));
    const kept = all
        .filter((item) => item.area / total >= minShare && item.area >= biggest * relShare)
        .sort((a, b) => b.area - a.area)
        .slice(0, maxCount);

    // 번호를 읽는 순서대로 다시 매기고, 버린 덩어리는 배경으로 돌린다
    const ordered = readingOrder(kept, height);
    const renumber = new Map(ordered.map((item, i) => [item.id, i + 1]));
    const relabeled = new Int32Array(labels.length);
    for (let i = 0; i < labels.length; i++) relabeled[i] = renumber.get(labels[i]) ?? 0;
    const candidates = ordered.map((item) => ({ ...item, id: renumber.get(item.id)! }));
    return { width, height, labels: relabeled, candidates, nextId: candidates.length + 1 };
}

/** 번호표에서 후보마다 화소 수·상자·중심을 센다. 번호표에 있는 아이디마다 하나씩 */
function describe(labels: Int32Array, width: number, height: number): Candidate[] {
    const stats = new Map<
        number,
        { area: number; x0: number; y0: number; x1: number; y1: number; sumX: number; sumY: number }
    >();
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const label = labels[y * width + x];
            if (!label) continue;
            const s = stats.get(label);
            if (!s) stats.set(label, { area: 1, x0: x, y0: y, x1: x, y1: y, sumX: x, sumY: y });
            else {
                s.area += 1;
                s.x0 = Math.min(s.x0, x);
                s.x1 = Math.max(s.x1, x);
                s.y0 = Math.min(s.y0, y);
                s.y1 = Math.max(s.y1, y);
                s.sumX += x;
                s.sumY += y;
            }
        }
    }
    const total = width * height;
    return [...stats.entries()].map(([id, s]) => ({
        id,
        area: s.area,
        share: s.area / total,
        box: { x: s.x0, y: s.y0, width: s.x1 - s.x0 + 1, height: s.y1 - s.y0 + 1 },
        center: { x: s.sumX / s.area / width, y: s.sumY / s.area / height },
        atEdge: s.x0 === 0 || s.y0 === 0 || s.x1 === width - 1 || s.y1 === height - 1,
    }));
}

/** 번호표를 새로 읽어 후보를 다시 센다(아이디는 그대로, 순서만 읽는 순서로). 화소가 하나도 남지 않은 후보는 없어진다 */
function refreshed(found: Found, labels: Int32Array, nextId: number): Found {
    const candidates = readingOrder(describe(labels, found.width, found.height), found.height);
    return { width: found.width, height: found.height, labels, candidates, nextId };
}

/** 마스크 좌표 `spot`(0~1)에 있는 후보. 후보가 아닌 곳이면 null */
export function candidateAt(found: Found, spot: { x: number; y: number }): Candidate | null {
    const x = Math.min(found.width - 1, Math.max(0, Math.floor(spot.x * found.width)));
    const y = Math.min(found.height - 1, Math.max(0, Math.floor(spot.y * found.height)));
    const id = found.labels[y * found.width + x];
    return found.candidates.find((candidate) => candidate.id === id) ?? null;
}

/** 후보 하나를 지운다. 그 자리는 배경이 된다 */
export function removeCandidate(found: Found, id: number): Found {
    const labels = found.labels.slice();
    for (let i = 0; i < labels.length; i++) if (labels[i] === id) labels[i] = 0;
    return refreshed(found, labels, found.nextId);
}

/**
 * 마스크(`found` 와 같은 크기, 0~1)가 물건인 곳을 새 후보로 더한다. 이미 다른 후보였던 화소는 새 후보가 가져간다 — 한 화소는 한 후보에만 속한다.
 * 물건으로 보인 곳이 하나도 없으면 null.
 */
export function addCandidate(found: Found, mask: Mask, threshold = 0.5): { found: Found; id: number } | null {
    if (mask.width !== found.width || mask.height !== found.height) throw new Error("마스크 크기가 달라요");
    const id = found.nextId;
    const labels = found.labels.slice();
    let any = false;
    for (let i = 0; i < labels.length; i++) {
        if (mask.data[i] >= threshold) {
            labels[i] = id;
            any = true;
        }
    }
    return any ? { found: refreshed(found, labels, id + 1), id } : null;
}

/** 후보 하나만 1인 마스크(0/1). 후보가 없으면 빈 마스크 */
export function maskOfCandidate(found: Found, id: number): Mask {
    const mask = createMask(found.width, found.height);
    for (let i = 0; i < found.labels.length; i++) if (found.labels[i] === id) mask.data[i] = 1;
    return mask;
}

/** 앱(빠른 등록)이 쓰는 찾기 설정 — 작은 덩어리를 시험 화면보다 더 걸러, 물건 하나뿐인 사진에 여럿이라고 잘못 알리지 않게 한다 */
export const GOODS_OPTIONS: FindOptions = { relShare: 0.1 };

/** 사진 크기에 대한 0~1 사각형 */
export interface Region {
    x: number;
    y: number;
    width: number;
    height: number;
}

/** 후보를 담는 사각형. 둘레를 상자의 긴 변의 `pad` 만큼 넓히고 사진 안으로 맞춘다 */
export function regionOf(found: Found, candidate: Candidate, pad = 0.08): Region {
    const { box } = candidate;
    const margin = Math.max(box.width, box.height) * pad;
    const x0 = Math.max(0, box.x - margin);
    const y0 = Math.max(0, box.y - margin);
    const x1 = Math.min(found.width, box.x + box.width + margin);
    const y1 = Math.min(found.height, box.y + box.height + margin);
    return {
        x: x0 / found.width,
        y: y0 / found.height,
        width: (x1 - x0) / found.width,
        height: (y1 - y0) / found.height,
    };
}

const smoothstep = (low: number, high: number, value: number) => {
    const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
    return t * t * (3 - 2 * t);
};

/**
 * 후보 하나를 `region` 만큼 잘라 `width`×`height` 마스크로 늘린다. 후보를 센 칸은 거칠어서(긴 변 384),
 * 번호표를 0/1 로 보고 둘레 네 칸을 섞은 뒤 가장자리를 다듬어 계단이 지지 않게 한다.
 */
export function regionMask(found: Found, id: number, region: Region, width: number, height: number): Mask {
    const out = createMask(width, height);
    const { labels, width: fw, height: fh } = found;
    const at = (x: number, y: number) =>
        labels[Math.min(fh - 1, Math.max(0, y)) * fw + Math.min(fw - 1, Math.max(0, x))] === id ? 1 : 0;
    for (let y = 0; y < height; y++) {
        const fy = (region.y + ((y + 0.5) / height) * region.height) * fh - 0.5;
        const y0 = Math.floor(fy);
        const ty = fy - y0;
        for (let x = 0; x < width; x++) {
            const fx = (region.x + ((x + 0.5) / width) * region.width) * fw - 0.5;
            const x0 = Math.floor(fx);
            const tx = fx - x0;
            const top = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
            const bottom = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
            out.data[y * width + x] = smoothstep(0.3, 0.7, top * (1 - ty) + bottom * ty);
        }
    }
    return out;
}

/** 두 마스크(같은 크기)의 물건인 곳이 얼마나 겹치는가(0~1, 합집합 대비 교집합) */
export function overlapRatio(a: Mask, b: Mask, threshold = 0.5): number {
    if (a.width !== b.width || a.height !== b.height) throw new Error("마스크 크기가 달라요");
    let both = 0;
    let either = 0;
    for (let i = 0; i < a.data.length; i++) {
        const inA = a.data[i] >= threshold;
        const inB = b.data[i] >= threshold;
        if (inA || inB) either += 1;
        if (inA && inB) both += 1;
    }
    return either === 0 ? 0 : both / either;
}

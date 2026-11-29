import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { FIRST_DOWNLOAD_BYTES, MODEL_SHA256, MODEL_URL, ORT_VERSION, isUsableCutout, toU2netInput } from "./engine";
import {
    componentsAt,
    coverage,
    createMask,
    cropMask,
    dilate,
    feather,
    keepSoft,
    largestComponent,
    maskAt,
    maskBox,
    normalizeRange,
    resizeMask,
    stickerWidths,
    type Mask,
} from "./mask";

const fromRows = (rows: string[]): Mask => {
    const mask = createMask(rows[0].length, rows.length);
    rows.forEach((row, y) => [...row].forEach((cell, x) => (mask.data[y * mask.width + x] = cell === "#" ? 1 : 0)));
    return mask;
};

const toRows = (mask: Mask): string[] =>
    Array.from({ length: mask.height }, (_, y) =>
        Array.from({ length: mask.width }, (_, x) => (mask.data[y * mask.width + x] >= 0.5 ? "#" : ".")).join(""),
    );

describe("마스크 다루기", () => {
    it("dilate 는 반지름 안쪽만 채운다", () => {
        const dot = createMask(7, 7);
        dot.data[3 * 7 + 3] = 1;
        expect(toRows(dilate(dot, 2))).toEqual([
            ".......",
            "...#...",
            "..###..",
            ".#####.",
            "..###..",
            "...#...",
            ".......",
        ]);
    });

    it("largestComponent 는 가장 큰 덩어리만 남긴다", () => {
        const mask = fromRows(["##....", "##..##", "....##", "....##"]);
        expect(toRows(largestComponent(mask))).toEqual(["......", "....##", "....##", "....##"]);
    });

    it("componentsAt 은 누른 점이 닿은 덩어리만 남기고, 닿은 것이 없으면 가장 큰 덩어리를 남긴다", () => {
        const mask = fromRows(["##....#", "##..#..", "....#..", "....#.."]);
        // 왼쪽 위 덩어리를 눌렀다
        expect(toRows(componentsAt(mask, [{ x: 0.1, y: 0.1 }]))).toEqual(["##.....", "##.....", ".......", "......."]);
        // 두 덩어리를 문질렀다 — 오른쪽 위 점 하나는 남지 않는다
        expect(
            toRows(
                componentsAt(mask, [
                    { x: 0.1, y: 0.1 },
                    { x: 0.6, y: 0.9 },
                ]),
            ),
        ).toEqual(["##.....", "##..#..", "....#..", "....#.."]);
        // 배경을 눌렀다
        expect(toRows(componentsAt(mask, [{ x: 0.4, y: 0.9 }]))).toEqual(["##.....", "##.....", ".......", "......."]);
    });

    it("keepSoft 는 남길 덩어리 근처의 부드러운 값은 두고 먼 곳만 지운다", () => {
        const soft = createMask(5, 1);
        soft.data.set([0.9, 0.6, 0.3, 0, 0.8]);
        const keep = fromRows(["#...."]);
        expect(Array.from(keepSoft(soft, keep, 2).data)).toEqual([0.9, 0.6, 0.3, 0, 0].map((v) => Math.fround(v)));
    });

    it("cropMask 는 물건 둘레를 잘라 여백을 둔다", () => {
        const mask = fromRows(["....", ".##.", ".#..", "...."]);
        const box = maskBox(mask)!;
        expect(box).toEqual({ x: 1, y: 1, width: 2, height: 2 });
        expect(toRows(cropMask(mask, box, 1))).toEqual(["....", ".##.", ".#..", "...."]);
    });

    it("resizeMask 는 크기를 바꾸어도 값의 자리가 맞는다", () => {
        const half = fromRows(["#.", "#."]);
        const big = resizeMask(half, 8, 8);
        expect(maskAt(big, 0.1, 0.5)).toBe(1);
        expect(maskAt(big, 0.9, 0.5)).toBe(0);
        expect(coverage(big)).toBeCloseTo(0.5, 5);
    });

    it("feather 는 가장자리만 흐리고 안쪽은 그대로 둔다", () => {
        const mask = fromRows(["......", ".####.", ".####.", ".####.", ".####.", "......"]);
        const soft = feather(mask, 1);
        expect(soft.data[3 * 6 + 3]).toBe(1);
        expect(soft.data[1 * 6 + 1]).toBeGreaterThan(0);
        expect(soft.data[1 * 6 + 1]).toBeLessThan(1);
    });

    it("normalizeRange 는 최솟값~최댓값을 0~1로 편다", () => {
        expect(Array.from(normalizeRange([2, 4, 6, 10], 2, 2).data)).toEqual([0, 0.25, 0.5, 1]);
        expect(Array.from(normalizeRange([3, 3, 3, 3], 2, 2).data)).toEqual([0, 0, 0, 0]);
    });

    it("stickerWidths 는 물건 크기를 따르되 너무 얇거나 굵지 않다", () => {
        expect(stickerWidths({ x: 0, y: 0, width: 50, height: 40 })).toEqual({ border: 6, ink: 2 });
        expect(stickerWidths({ x: 0, y: 0, width: 600, height: 800 })).toEqual({ border: 28, ink: 5 });
        expect(stickerWidths({ x: 0, y: 0, width: 4000, height: 10 })).toEqual({ border: 40, ink: 6 });
    });
});

describe("자동 오리기", () => {
    it("U²-Net 입력은 채널을 나누고 ImageNet 평균·편차로 정규화한다", () => {
        const input = toU2netInput(new Uint8ClampedArray([255, 0, 128, 255]), 1);
        expect(input[0]).toBeCloseTo((1 - 0.485) / 0.229, 5);
        expect(input[1]).toBeCloseTo((0 - 0.456) / 0.224, 5);
        expect(input[2]).toBeCloseTo((128 / 255 - 0.406) / 0.225, 5);
    });

    it("물건을 거의 못 찾았거나 사진 전체를 물건으로 본 결과는 쓰지 않는다", () => {
        expect(isUsableCutout(0.01)).toBe(false);
        expect(isUsableCutout(0.02)).toBe(true);
        expect(isUsableCutout(0.5)).toBe(true);
        expect(isUsableCutout(0.95)).toBe(true);
        expect(isUsableCutout(0.99)).toBe(false);
    });
});

describe("받는 파일", () => {
    const root = process.cwd();
    const ortDist = path.join(root, "node_modules", "onnxruntime-web", "dist");

    it("실행 파일 버전이 package.json 의 onnxruntime-web 과 같다 — scripts/vendor-ort.mjs 가 이 버전 폴더에 놓는다", () => {
        const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
        expect(pkg.dependencies["onnxruntime-web"]).toBe(ORT_VERSION);
    });

    it("저장소의 모델 파일이 적어 둔 해시와 같다", () => {
        const bytes = readFileSync(path.join(root, "public", MODEL_URL));
        expect(createHash("sha256").update(bytes).digest("hex")).toBe(MODEL_SHA256);
        expect(MODEL_URL).toContain(MODEL_SHA256.slice(0, 8));
    });

    it("안내하는 처음 받기 크기가 실제 파일 크기의 합과 같다", () => {
        const sizes = [
            statSync(path.join(root, "public", MODEL_URL)).size,
            ...["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"].map(
                (file) => statSync(path.join(ortDist, file)).size,
            ),
        ];
        expect(FIRST_DOWNLOAD_BYTES).toBe(sizes.reduce((a, b) => a + b, 0));
    });
});

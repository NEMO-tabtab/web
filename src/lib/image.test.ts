import { describe, expect, it } from "vitest";

import { JPEG_QUALITY, KEEP_ORIGINAL_BYTES, MAX_EDGE, planCompression } from "./image";

const MB = 1024 * 1024;

describe("planCompression", () => {
    it("긴 변이 한도 안이고 작은 그림(캡처 등)은 다시 굽지 않고 그대로 둔다", () => {
        expect(planCompression({ width: 600, height: 400, bytes: 300_000 })).toEqual({ kind: "keep" });
        expect(planCompression({ width: MAX_EDGE, height: 1000, bytes: KEEP_ORIGINAL_BYTES })).toEqual({ kind: "keep" });
    });

    it("긴 변이 한도 안이어도 파일이 크면 다시 굽는다(크기는 그대로)", () => {
        expect(planCompression({ width: 2000, height: 1500, bytes: 3 * MB })).toEqual({
            kind: "encode",
            width: 2000,
            height: 1500,
            shrunk: false,
        });
    });

    it("긴 변이 한도를 넘으면 비율을 지켜 줄인다", () => {
        expect(planCompression({ width: 4000, height: 3000, bytes: 5 * MB })).toEqual({
            kind: "encode",
            width: 2560,
            height: 1920,
            shrunk: true,
        });
        // 세로로 긴 사진도 긴 변을 기준으로 한다
        expect(planCompression({ width: 3000, height: 5120, bytes: 6 * MB })).toEqual({
            kind: "encode",
            width: 1500,
            height: 2560,
            shrunk: true,
        });
    });

    it("작은 파일이어도 긴 변이 한도를 넘으면 줄인다", () => {
        expect(planCompression({ width: 8000, height: 2000, bytes: 1 * MB })).toMatchObject({
            kind: "encode",
            shrunk: true,
        });
    });

    it("이전보다 선명하게 저장한다(긴 변 1280, 품질 0.8 보다 높다)", () => {
        expect(MAX_EDGE).toBeGreaterThan(1280);
        expect(JPEG_QUALITY).toBeGreaterThan(0.8);
    });
});

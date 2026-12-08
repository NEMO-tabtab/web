import { describe, expect, it } from "vitest";

import {
    SAM_DOWNLOAD_BYTES,
    SAM_EDGE,
    SAM_FILES,
    pickWholeCandidate,
    samLayout,
    samMaskFromLogits,
    toSamInput,
    toSamPrompt,
} from "./mobileSam";

describe("samLayout", () => {
    it("긴 변을 1024 로 맞추고 비율을 지킨다", () => {
        expect(samLayout(640, 640)).toMatchObject({ scale: 1.6, width: 1024, height: 1024 });
        expect(samLayout(2048, 1024)).toMatchObject({ scale: 0.5, width: 1024, height: 512 });
        expect(samLayout(720, 1280)).toMatchObject({ scale: 0.8, width: 576, height: 1024 });
    });

    it("1024 틀을 넘지 않는다", () => {
        const layout = samLayout(1001, 333);
        expect(layout.width).toBeLessThanOrEqual(SAM_EDGE);
        expect(layout.height).toBeLessThanOrEqual(SAM_EDGE);
    });
});

describe("toSamInput", () => {
    it("높이×너비×3 순서로 0~255 그대로 담고, 남는 곳은 0 으로 채운다", () => {
        const layout = { scale: 1, width: 2, height: 1 };
        // 두 화소: (10,20,30), (40,50,60). 알파는 무시한다
        const rgba = Uint8ClampedArray.from([10, 20, 30, 255, 40, 50, 60, 255]);
        const input = toSamInput(rgba, layout);

        expect(input).toHaveLength(SAM_EDGE * SAM_EDGE * 3);
        expect(Array.from(input.slice(0, 6))).toEqual([10, 20, 30, 40, 50, 60]);
        expect(input[6]).toBe(0); // 오른쪽 남는 곳
        expect(input[SAM_EDGE * 3]).toBe(0); // 아래 줄
    });

    it("둘째 줄은 틀의 너비(1024) 간격으로 놓는다", () => {
        const layout = { scale: 1, width: 1, height: 2 };
        const rgba = Uint8ClampedArray.from([1, 2, 3, 255, 4, 5, 6, 255]);
        const input = toSamInput(rgba, layout);

        expect(Array.from(input.slice(SAM_EDGE * 3, SAM_EDGE * 3 + 3))).toEqual([4, 5, 6]);
    });
});

describe("toSamPrompt", () => {
    it("원래 사진 기준 0~1 점을 1024 틀의 좌표로 바꾸고, 마지막에 '점 아님'을 붙인다", () => {
        const layout = samLayout(640, 320); // 배율 1.6
        const prompt = toSamPrompt([{ x: 0.5, y: 0.5, label: 1 }], layout, 640, 320);

        expect(prompt.count).toBe(2);
        expect(Array.from(prompt.coords)).toEqual([512, 256, 0, 0]);
        expect(Array.from(prompt.labels)).toEqual([1, -1]);
    });

    it("여러 점은 순서대로, 물건 아님(0)도 담는다", () => {
        const prompt = toSamPrompt(
            [
                { x: 0.25, y: 0.25, label: 1 },
                { x: 0.75, y: 0.75, label: 0 },
            ],
            samLayout(1024, 1024),
            1024,
            1024,
        );

        expect(prompt.count).toBe(3);
        expect(Array.from(prompt.coords)).toEqual([256, 256, 768, 768, 0, 0]);
        expect(Array.from(prompt.labels)).toEqual([1, 0, -1]);
    });
});

describe("pickWholeCandidate", () => {
    // 실제로 본 값(#380): 입을 눌렀을 때 [한 개짜리 2.2%, 부분 0.8%, 부분 2.2%, 전체 16.5%], 맞다고 본 정도 [0.889, 0.98, 0.986, 0.912]
    it("첫째를 빼고 맞다고 본 정도가 충분한 것 중 가장 큰 것을 고른다", () => {
        expect(pickWholeCandidate([0.022, 0.008, 0.022, 0.165], [0.889, 0.98, 0.986, 0.912])).toBe(3);
    });

    it("가장 큰 것을 모델이 못 믿으면 그다음으로 큰 것을 고른다", () => {
        expect(pickWholeCandidate([0.1, 0.02, 0.05, 0.3], [0.9, 0.9, 0.95, 0.5])).toBe(2);
    });

    it("믿을 만한 후보가 없으면 맞다고 본 정도가 가장 높은 것", () => {
        expect(pickWholeCandidate([0.1, 0.02, 0.05, 0.3], [0.9, 0.5, 0.7, 0.6])).toBe(2);
    });

    it("후보가 하나뿐이면 그것", () => {
        expect(pickWholeCandidate([0.2], [0.99])).toBe(0);
        expect(pickWholeCandidate([], [])).toBe(0);
    });
});

describe("samMaskFromLogits", () => {
    it("0 이 경계이고, 클수록 물건 쪽 값에 가깝다", () => {
        const mask = samMaskFromLogits(Float32Array.from([-10, 0, 10]), 0, 3, 1);

        expect(mask.data[0]).toBeLessThan(0.001);
        expect(mask.data[1]).toBeCloseTo(0.5);
        expect(mask.data[2]).toBeGreaterThan(0.999);
    });

    it("여러 후보가 이어 붙은 값에서 offset 부터 읽는다", () => {
        const logits = Float32Array.from([-10, -10, 10, 10]); // 후보 둘, 각 두 화소
        const second = samMaskFromLogits(logits, 2, 2, 1);

        expect(second.data[0]).toBeGreaterThan(0.999);
    });
});

describe("받는 파일", () => {
    it("커밋을 고정한 주소와 크기·해시가 있다", () => {
        for (const file of Object.values(SAM_FILES)) {
            expect(file.url).toMatch(/\/resolve\/[0-9a-f]{40}\//);
            expect(file.sha256).toMatch(/^[0-9a-f]{64}$/);
            expect(file.bytes).toBeGreaterThan(10_000_000);
        }
        expect(SAM_DOWNLOAD_BYTES).toBe(SAM_FILES.encoder.bytes + SAM_FILES.decoder.bytes);
    });
});

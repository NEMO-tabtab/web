import { describe, expect, it } from "vitest";

import { describeCamera, formatReport, sharpnessScore, type CameraSnapshot } from "./cameraReport";

/** 막대 무늬 — 한 막대의 폭을 `bar` 픽셀로 */
function stripes(width: number, height: number, bar: number): Uint8ClampedArray {
    const luma = new Uint8ClampedArray(width * height);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) luma[y * width + x] = Math.floor(x / bar) % 2 === 0 ? 20 : 235;
    }
    return luma;
}

/** 가로로 이웃 `radius` 칸 평균을 내서 흐리게 한다 */
function blur(luma: Uint8ClampedArray, width: number, height: number, radius: number): Uint8ClampedArray {
    const out = new Uint8ClampedArray(luma.length);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            let sum = 0;
            let n = 0;
            for (let dx = -radius; dx <= radius; dx += 1) {
                const at = Math.min(width - 1, Math.max(0, x + dx));
                sum += luma[y * width + at];
                n += 1;
            }
            out[y * width + x] = Math.round(sum / n);
        }
    }
    return out;
}

describe("선명도 점수", () => {
    const W = 96;
    const H = 48;

    it("평평한 그림은 0, 막대가 또렷한 그림은 크다", () => {
        const flat = new Uint8ClampedArray(W * H).fill(128);
        expect(sharpnessScore(flat, W, H)).toBe(0);
        expect(sharpnessScore(stripes(W, H, 3), W, H)).toBeGreaterThan(1000);
    });

    it("같은 그림이 흐려질수록 점수가 내려간다", () => {
        const sharp = stripes(W, H, 3);
        const soft = blur(sharp, W, H, 1);
        const softer = blur(sharp, W, H, 2);
        const softest = blur(sharp, W, H, 4);
        const scores = [sharp, soft, softer, softest].map((luma) => sharpnessScore(luma, W, H));
        expect(scores[0]).toBeGreaterThan(scores[1]);
        expect(scores[1]).toBeGreaterThan(scores[2]);
        expect(scores[2]).toBeGreaterThan(scores[3]);
    });

    it("너무 작거나 모자란 배열은 0 으로 둔다(던지지 않는다)", () => {
        expect(sharpnessScore(new Uint8ClampedArray(4), 2, 2)).toBe(0);
        expect(sharpnessScore(new Uint8ClampedArray(10), 10, 10)).toBe(0);
        expect(sharpnessScore([], 0, 0)).toBe(0);
    });
});

/** 삼성 갤럭시처럼 초점·확대·손전등을 모두 알려 주는 카메라 */
const FULL: CameraSnapshot = {
    label: "camera2 0, facing back",
    video: { width: 1080, height: 1920 },
    settings: { width: 1920, height: 1080, frameRate: 30, focusMode: "continuous", zoom: 2 },
    capabilities: {
        focusMode: ["manual", "single-shot", "continuous"],
        focusDistance: { min: 0.1, max: 4.5, step: 0.01 },
        zoom: { min: 1, max: 8, step: 0.1 },
        torch: true,
    },
    supported: { pointsOfInterest: true },
    devices: ["camera2 0, facing back", "camera2 1, facing front", "camera2 2, facing back"],
    userAgent: "Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0.0.0 Mobile Safari/537.36",
    hints: { model: "SM-S901N", platformVersion: "14.0.0" },
    requestedZoom: 2,
};

/** 기능을 하나도 알려 주지 않는 카메라(아이폰 사파리 등) */
const BARE: CameraSnapshot = {
    label: "",
    video: { width: 1280, height: 720 },
    settings: {},
    capabilities: {},
    supported: {},
    devices: [],
    userAgent: "",
};

const row = (rows: ReturnType<typeof describeCamera>, label: string) => rows.find((each) => each.label === label);

describe("카메라 정보 풀이", () => {
    it("카메라가 알려 준 값을 그대로 옮긴다", () => {
        const rows = describeCamera(FULL);
        expect(row(rows, "렌즈")?.value).toBe("camera2 0, facing back");
        expect(row(rows, "영상 크기")?.value).toBe("1080×1920 (카메라 설정 1920×1080, 30fps)");
        expect(row(rows, "초점 모드")?.value).toBe("가능: manual, single-shot, continuous / 지금: continuous");
        expect(row(rows, "초점 거리(m)")?.value).toBe("범위: 0.1~4.5 / 지금: 알려 주지 않음");
        expect(row(rows, "확대(배)")?.value).toBe("범위: 1~8 / 지금: 2");
        expect(row(rows, "손전등")?.value).toBe("켤 수 있음");
        expect(row(rows, "누른 자리 짚기")?.value).toBe("브라우저가 지원한다고 알림");
        expect(row(rows, "기기")?.value).toBe("SM-S901N, OS 14.0.0");
    });

    it("뒤쪽 카메라가 여럿이면 어느 렌즈를 열었는지 이름으로 보라고 알린다", () => {
        expect(row(describeCamera(FULL), "렌즈")?.note).toContain("2개");
        const single = { ...FULL, devices: ["camera2 0, facing back", "camera2 1, facing front"] };
        expect(row(describeCamera(single), "렌즈")?.note).toBeUndefined();
    });

    it("초점을 요청할 수 없는 카메라는 그렇다고 알린다", () => {
        const manualOnly = { ...FULL, capabilities: { ...FULL.capabilities, focusMode: ["manual"] } };
        expect(row(describeCamera(manualOnly), "초점 모드")?.note).toContain("요청할 수 없는");
        expect(row(describeCamera(FULL), "초점 모드")?.note).toBeUndefined();
        expect(row(describeCamera(BARE), "초점 모드")?.value).toBe("가능: 알려 주지 않음 / 지금: 알려 주지 않음");
        expect(row(describeCamera(BARE), "초점 모드")?.note).toContain("요청할 수 없는");
    });

    it("앱이 요청한 확대와 실제 설정이 다르면 짚는다", () => {
        const ignored = { ...FULL, settings: { ...FULL.settings, zoom: 1 } };
        expect(row(describeCamera(ignored), "확대(배)")?.note).toBe("요청한 확대는 2배인데 카메라 설정은 1배예요");
        expect(row(describeCamera(FULL), "확대(배)")?.note).toBeUndefined();
        // 설정을 읽지 못하면 다르다고 단정하지 않는다
        const unreadable = { ...FULL, settings: { ...FULL.settings, zoom: undefined } };
        expect(row(describeCamera(unreadable), "확대(배)")?.note).toBeUndefined();
    });

    it("확대를 알려 주지 않으면 앱의 확대 버튼이 안 보인다고 알린다", () => {
        const rows = describeCamera(BARE);
        expect(row(rows, "확대(배)")?.value).toBe("범위: 알려 주지 않음 / 지금: 알려 주지 않음");
        expect(row(rows, "확대(배)")?.note).toContain("버튼이 안 보여요");
    });

    it("아무것도 알려 주지 않는 카메라도 던지지 않고 '알려 주지 않음' 으로 채운다", () => {
        const rows = describeCamera(BARE);
        expect(row(rows, "렌즈")?.value).toBe("이름 없음");
        expect(row(rows, "카메라 목록")?.value).toBe("알려 주지 않음");
        expect(row(rows, "영상 크기")?.value).toBe("1280×720");
        expect(row(rows, "손전등")?.value).toBe("알려 주지 않음");
        expect(row(rows, "기기")?.value).toBe("알려 주지 않음");
        expect(row(rows, "브라우저")?.value).toBe("알려 주지 않음");
    });

    it("엉뚱한 모양의 값(문자열 범위, 숫자 아닌 배열)을 받아도 던지지 않는다", () => {
        const odd: CameraSnapshot = {
            ...BARE,
            settings: { zoom: "x", width: "1920" },
            capabilities: { zoom: "1~8", focusMode: [1, 2], focusDistance: { min: "a", max: 2 } },
        };
        expect(() => describeCamera(odd)).not.toThrow();
        expect(row(describeCamera(odd), "확대(배)")?.value).toBe("범위: 알려 주지 않음 / 지금: x");
    });

    it("복사할 글은 한 줄에 하나씩, 눈여겨볼 점과 눌러 본 기록이 붙는다", () => {
        const text = formatReport(describeCamera({ ...FULL, settings: { ...FULL.settings, zoom: 1 } }), [
            "초점 한 번 맞추기 → 선명도 20 → 85",
        ]);
        const lines = text.split("\n");
        expect(lines[0]).toBe(
            "렌즈: camera2 0, facing back  ← 뒤쪽 카메라가 2개라 앱이 어느 렌즈를 열었는지 이름으로 봐야 해요",
        );
        expect(text).toContain("확대(배): 범위: 1~8 / 지금: 1  ← 요청한 확대는 2배인데 카메라 설정은 1배예요");
        expect(text.endsWith("눌러 본 것\n- 초점 한 번 맞추기 → 선명도 20 → 85")).toBe(true);
        expect(formatReport([{ label: "a", value: "b" }])).toBe("a: b");
    });
});

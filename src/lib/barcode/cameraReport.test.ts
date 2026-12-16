import { describe, expect, it } from "vitest";

import {
    describeCamera,
    formatLensLine,
    formatReport,
    isBackLabel,
    lensRecordFrom,
    shortId,
    sharpnessScore,
    type CameraSnapshot,
} from "./cameraReport";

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
    devices: [
        { deviceId: "a1b2c3d4e5", label: "camera2 0, facing back" },
        { deviceId: "f6a7b8c9d0", label: "camera2 1, facing front" },
        { deviceId: "0a1b2c3d4e", label: "camera2 2, facing back" },
    ],
    activeDeviceId: "a1b2c3d4e5",
    remembered: null,
    preferMain: true,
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
        expect(row(rows, "렌즈")?.value).toBe("camera2 0, facing back [a1b2c3]");
        expect(row(rows, "영상 크기")?.value).toBe("1080×1920 (카메라 설정 1920×1080, 30fps)");
        expect(row(rows, "초점 모드")?.value).toBe("가능: manual, single-shot, continuous / 지금: continuous");
        expect(row(rows, "초점 거리(m)")?.value).toBe("범위: 0.1~4.5 / 지금: 알려 주지 않음");
        expect(row(rows, "확대(배)")?.value).toBe("범위: 1~8 / 지금: 2");
        expect(row(rows, "손전등")?.value).toBe("켤 수 있음");
        expect(row(rows, "누른 자리 짚기")?.value).toBe("브라우저가 지원한다고 알림");
        expect(row(rows, "기기")?.value).toBe("SM-S901N, OS 14.0.0");
    });

    it("카메라 목록에 이름과 짧은 기기 번호를 적고 열린 렌즈에 표시한다", () => {
        const rows = describeCamera(FULL);
        expect(row(rows, "카메라 목록")?.value).toBe(
            "camera2 0, facing back [a1b2c3] ← 열림 / camera2 1, facing front [f6a7b8] / camera2 2, facing back [0a1b2c]",
        );
        // 열린 렌즈를 모르면 표시하지 않는다
        const unknownActive = { ...FULL, activeDeviceId: undefined };
        expect(row(describeCamera(unknownActive), "카메라 목록")?.value).not.toContain("열림");
        expect(row(describeCamera(unknownActive), "렌즈")?.value).toBe("camera2 0, facing back");
    });

    it("주 카메라 우선이 켜졌는지와 기억해 둔 렌즈를 적는다", () => {
        expect(row(describeCamera(FULL), "주 카메라 우선")?.value).toBe("켜짐 / 기억해 둔 렌즈: 없음");
        const remembered = {
            ...FULL,
            preferMain: false,
            remembered: { deviceId: "a1b2c3d4e5", label: "camera2 0, facing back" },
        };
        expect(row(describeCamera(remembered), "주 카메라 우선")?.value).toBe(
            "꺼짐 / 기억해 둔 렌즈: camera2 0, facing back [a1b2c3]",
        );
        // 켜짐 여부를 모르는 스냅샷에는 이 줄이 없다
        expect(row(describeCamera(BARE), "주 카메라 우선")).toBeUndefined();
    });

    it("이름으로 뒷면 카메라를 가르고, 기기 번호는 앞 여섯 글자만 보여 준다", () => {
        expect(isBackLabel("camera2 2, facing back")).toBe(true);
        expect(isBackLabel("Back Camera")).toBe(true);
        expect(isBackLabel("camera2 1, facing front")).toBe(false);
        expect(isBackLabel("fake_device_0")).toBe(false);
        expect(isBackLabel("")).toBe(false);
        expect(shortId("0123456789abcdef")).toBe("012345");
        expect(shortId("")).toBe("?");
    });

    it("렌즈마다 열어 본 값을 한 줄로 남겨 견줄 수 있다", () => {
        const record = lensRecordFrom(FULL);
        expect(record).toEqual({
            label: "camera2 0, facing back",
            shortId: "a1b2c3",
            size: "1080×1920",
            focusModes: "manual,single-shot,continuous",
            focusNow: "continuous",
            focusDistance: "0.1~4.5",
            zoom: "1~8",
            zoomNow: "2",
        });
        expect(formatLensLine(record, 312)).toBe(
            "camera2 0, facing back [a1b2c3] 1080×1920 | 초점 가능 manual,single-shot,continuous, 지금 continuous | 초점 거리 0.1~4.5 | 확대 1~8, 지금 2 | 선명도 최고 312",
        );
        expect(formatLensLine(record, undefined)).toContain("선명도 최고 —");
        // 아무것도 알려 주지 않는 카메라도 던지지 않는다
        expect(lensRecordFrom(BARE)).toMatchObject({
            label: "이름 없음",
            shortId: "?",
            focusModes: "알려 주지 않음",
            zoom: "알려 주지 않음",
        });
    });

    it("뒤쪽 카메라가 여럿이면 어느 렌즈를 열었는지 이름으로 보라고 알린다", () => {
        expect(row(describeCamera(FULL), "렌즈")?.note).toContain("2개");
        const single = { ...FULL, devices: FULL.devices.slice(0, 2) };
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
            "렌즈: camera2 0, facing back [a1b2c3]  ← 뒤쪽 카메라가 2개라 앱이 어느 렌즈를 열었는지 이름으로 봐야 해요",
        );
        expect(text).toContain("확대(배): 범위: 1~8 / 지금: 1  ← 요청한 확대는 2배인데 카메라 설정은 1배예요");
        expect(text.endsWith("눌러 본 것\n- 초점 한 번 맞추기 → 선명도 20 → 85")).toBe(true);
        expect(formatReport([{ label: "a", value: "b" }])).toBe("a: b");
        // 렌즈별 비교는 눌러 본 것보다 앞에 온다
        const both = formatReport([{ label: "a", value: "b" }], ["눌렀다"], ["렌즈 한 줄"]);
        expect(both).toBe("a: b\n\n렌즈별 비교\n- 렌즈 한 줄\n\n눌러 본 것\n- 눌렀다");
    });
});

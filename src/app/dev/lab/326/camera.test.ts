import { describe, expect, it } from "vitest";

import { describeCameraError, formatBytes, summarizeShots, type Shot } from "./camera";

const shot = (size: number, ms: number): Shot => ({
    id: String(size),
    blob: new Blob([new Uint8Array(size)]),
    url: "blob:x",
    width: 1,
    height: 1,
    ms,
});

describe("카메라 오류 말", () => {
    it("브라우저가 알려 주는 오류 이름마다 알아볼 말이 있다", () => {
        const named = (name: string) => Object.assign(new Error("x"), { name });

        expect(describeCameraError(named("NotAllowedError"))).toContain("허락");
        expect(describeCameraError(named("NotFoundError"))).toContain("찾지 못");
        expect(describeCameraError(named("NotReadableError"))).toContain("다른 앱");
        expect(describeCameraError(named("OverconstrainedError"))).toContain("화질");
        expect(describeCameraError(named("SecurityError"))).toContain("https");
    });

    it("모르는 오류도 던지지 않고 한 줄을 돌려준다", () => {
        expect(describeCameraError(new Error("x"))).toBe("카메라를 열지 못했어요.");
        expect(describeCameraError("문자열")).toBe("카메라를 열지 못했어요.");
        expect(describeCameraError(null)).toBe("카메라를 열지 못했어요.");
    });
});

describe("크기 표시", () => {
    it("바이트, KB, MB 로 나눠 적는다", () => {
        expect(formatBytes(512)).toBe("512B");
        expect(formatBytes(2048)).toBe("2KB");
        expect(formatBytes(3 * 1024 * 1024)).toBe("3.0MB");
    });
});

describe("찍은 사진 합계", () => {
    it("장수, 전체 크기, 평균 시간을 센다", () => {
        expect(summarizeShots([shot(1000, 100), shot(3000, 300)])).toEqual({ count: 2, bytes: 4000, avgMs: 200 });
    });

    it("하나도 없으면 평균은 null 이다", () => {
        expect(summarizeShots([])).toEqual({ count: 0, bytes: 0, avgMs: null });
    });
});

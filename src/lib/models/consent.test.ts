import { describe, expect, it } from "vitest";

import {
    needsDownloadAsk,
    onDownloadConsent,
    readDownloadConsent,
    toMegabytes,
    writeDownloadConsent,
    type DownloadConsent,
} from "./consent";

function memoryStorage(initial: Record<string, string> = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem: (key: string) => map.get(key) ?? null,
        setItem: (key: string, value: string) => void map.set(key, value),
        map,
    };
}

describe("받아 두기 허락(#559)", () => {
    it("답하지 않았으면 null, 모르는 값도 null", () => {
        expect(readDownloadConsent(memoryStorage())).toBeNull();
        expect(readDownloadConsent(memoryStorage({ "nemo:model-download-ok": "maybe" }))).toBeNull();
        expect(readDownloadConsent(null)).toBeNull();
    });

    it("적은 답을 읽고, 적을 때 같은 화면의 다른 카드에 알린다", () => {
        const storage = memoryStorage();
        const heard: DownloadConsent[] = [];
        const off = onDownloadConsent((consent) => heard.push(consent));
        writeDownloadConsent("yes", storage);
        expect(readDownloadConsent(storage)).toBe("yes");
        writeDownloadConsent("no", storage);
        expect(readDownloadConsent(storage)).toBe("no");
        off();
        writeDownloadConsent("yes", storage);
        expect(heard).toEqual(["yes", "no"]);
    });

    it("저장소가 던져도 앱이 멈추지 않는다", () => {
        const broken = {
            getItem: () => {
                throw new Error("막힘");
            },
            setItem: () => {
                throw new Error("막힘");
            },
        };
        expect(readDownloadConsent(broken)).toBeNull();
        expect(() => writeDownloadConsent("yes", broken)).not.toThrow();
    });
});

describe("받아 둘지 묻기", () => {
    const base = { connectionType: undefined, online: true, consent: null, missingBytes: 1 } as const;

    it("연결 종류를 모르고, 답하지 않았고, 받을 것이 남았을 때만 묻는다", () => {
        expect(needsDownloadAsk(base)).toBe(true);
    });

    it("연결 종류를 아는 기기(안드로이드)에서는 묻지 않는다 — Wi-Fi 에서는 저절로 받고, 모바일 데이터에서는 받지 않는다", () => {
        expect(needsDownloadAsk({ ...base, connectionType: "wifi" })).toBe(false);
        expect(needsDownloadAsk({ ...base, connectionType: "cellular" })).toBe(false);
    });

    it("이미 답했거나, 다 받았거나, 오프라인이면 묻지 않는다", () => {
        expect(needsDownloadAsk({ ...base, consent: "yes" })).toBe(false);
        expect(needsDownloadAsk({ ...base, consent: "no" })).toBe(false);
        expect(needsDownloadAsk({ ...base, missingBytes: 0 })).toBe(false);
        expect(needsDownloadAsk({ ...base, online: false })).toBe(false);
    });

    it("크기는 MB(1024×1024)로 반올림한다 — 오리는 파일 둘을 합치면 약 61MB", () => {
        expect(toMegabytes(19_502_176 + 44_653_652)).toBe(61);
        expect(toMegabytes(19_502_176)).toBe(19);
    });
});

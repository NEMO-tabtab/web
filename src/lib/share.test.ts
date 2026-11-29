import { describe, expect, it } from "vitest";

import { canShareFile, shareOrDownload, stickerFileName, type ShareEnv } from "./share";

const file = () => new File(["png"], "nemo-sticker-20261129.png", { type: "image/png" });

/** 공유 창의 동작을 흉내 낸다. downloads 에 내려받은 파일 이름이 쌓인다 */
function env(options: { canShare?: boolean; share?: "ok" | "abort" | "deny"; missing?: boolean } = {}) {
    const downloads: string[] = [];
    const shared: string[] = [];
    const value: ShareEnv = {
        download: (each) => downloads.push(each.name),
    };
    if (!options.missing) {
        value.canShare = () => options.canShare ?? true;
        value.share = async (data) => {
            if (options.share === "abort") throw Object.assign(new Error("닫음"), { name: "AbortError" });
            if (options.share === "deny") throw Object.assign(new Error("막힘"), { name: "NotAllowedError" });
            shared.push(String(data.title));
        };
    }
    return { value, downloads, shared };
}

describe("shareOrDownload", () => {
    it("공유 창이 있으면 공유한다", async () => {
        const fake = env();
        expect(await shareOrDownload(file(), "하치와레 스티커", fake.value)).toBe("shared");
        expect(fake.shared).toEqual(["하치와레 스티커"]);
        expect(fake.downloads).toEqual([]);
    });

    it("공유 창을 닫으면 취소로 보고 내려받지 않는다", async () => {
        const fake = env({ share: "abort" });
        expect(await shareOrDownload(file(), "스티커", fake.value)).toBe("cancelled");
        expect(fake.downloads).toEqual([]);
    });

    it("공유 창이 열리지 않으면 내려받는다", async () => {
        const fake = env({ share: "deny" });
        expect(await shareOrDownload(file(), "스티커", fake.value)).toBe("downloaded");
        expect(fake.downloads).toEqual(["nemo-sticker-20261129.png"]);
    });

    it("파일을 공유할 수 없거나 공유 창이 없는 기기는 내려받는다", async () => {
        expect(await shareOrDownload(file(), "스티커", env({ canShare: false }).value)).toBe("downloaded");
        const missing = env({ missing: true });
        expect(canShareFile(file(), missing.value)).toBe(false);
        expect(await shareOrDownload(file(), "스티커", missing.value)).toBe("downloaded");
    });
});

describe("stickerFileName", () => {
    const at = new Date(2026, 10, 29);

    it("물건 이름과 날짜로 짓고, 한글은 그대로 둔다", () => {
        expect(stickerFileName("치이카와 마스코트", at)).toBe("nemo-치이카와-마스코트-20261129.png");
    });

    it("파일 이름에 못 쓰는 글자는 빼고, 이름이 비면 sticker 로", () => {
        expect(stickerFileName(' a/b:c*?"<>|  ', at)).toBe("nemo-abc-20261129.png");
        expect(stickerFileName("   ", at)).toBe("nemo-sticker-20261129.png");
    });

    it("너무 긴 이름은 40자로 자른다", () => {
        expect(stickerFileName("가".repeat(60), at)).toBe(`nemo-${"가".repeat(40)}-20261129.png`);
    });
});

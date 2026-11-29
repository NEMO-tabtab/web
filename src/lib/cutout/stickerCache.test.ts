import { describe, expect, it } from "vitest";

import { createStickerCache, stickerKey, type StickerCacheDeps } from "./stickerCache";

const image = (id: string, createdAt = 1) => ({
    id,
    blob: new Blob([id], { type: "image/jpeg" }),
    cutout: { mask: new Blob([`${id}-mask`], { type: "image/png" }), createdAt },
});

/** 그린 횟수와 만든·놓아 준 URL 을 세는 가짜. "empty" 사진은 물건이 없고, "boom" 사진은 그리다 실패한다 */
function fakeDeps() {
    const drawn: string[] = [];
    const revoked: string[] = [];
    let serial = 0;
    const deps: StickerCacheDeps = {
        draw: async (photo, _mask, edge) => {
            const text = await photo.text();
            drawn.push(`${text}@${edge}`);
            if (text === "boom") throw new Error("그리지 못함");
            return text === "empty" ? null : new Blob([`sticker-${text}`]);
        },
        createUrl: () => `blob:${++serial}`,
        revokeUrl: (url) => revoked.push(url),
    };
    return { deps, drawn, revoked };
}

describe("stickerCache", () => {
    it("같은 사진·같은 오린 때·같은 크기면 한 번만 그린다", async () => {
        const { deps, drawn } = fakeDeps();
        const cache = createStickerCache(deps);
        const [first, second] = await Promise.all([cache.url(image("a")), cache.url(image("a"))]);
        expect(first).toBe("blob:1");
        expect(second).toBe("blob:1");
        expect(drawn).toEqual(["a@384"]);
    });

    it("다시 오리면(오린 때가 바뀌면) 새로 그린다", async () => {
        const { deps, drawn } = fakeDeps();
        const cache = createStickerCache(deps);
        await cache.url(image("a", 1));
        expect(await cache.url(image("a", 2))).toBe("blob:2");
        expect(drawn).toEqual(["a@384", "a@384"]);
        expect(stickerKey(image("a", 2), 384)).toBe("a:2:384");
    });

    it("물건이 없거나 그리다 실패하면 null 이고, 기억하지 않아 다음에 다시 해 본다", async () => {
        const { deps, drawn } = fakeDeps();
        const cache = createStickerCache(deps);
        expect(await cache.url(image("empty"))).toBeNull();
        expect(await cache.url(image("boom"))).toBeNull();
        expect(cache.size()).toBe(0);
        // 실패한 다음 것도 그린다
        expect(await cache.url(image("b"))).toBe("blob:1");
        await cache.url(image("boom"));
        expect(drawn).toEqual(["empty@384", "boom@384", "b@384", "boom@384"]);
    });

    it("넘치면 가장 오래 안 쓴 것부터 잊고 URL 을 놓아 준다", async () => {
        const { deps, revoked } = fakeDeps();
        const cache = createStickerCache(deps, 2);
        await cache.url(image("a"));
        await cache.url(image("b"));
        // a 를 다시 쓰면 b 가 가장 오래 안 쓴 것이 된다
        await cache.url(image("a"));
        await cache.url(image("c"));
        await Promise.resolve();
        expect(cache.size()).toBe(2);
        expect(revoked).toEqual(["blob:2"]);
    });
});

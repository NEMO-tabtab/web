import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { beforeEach, describe, expect, it } from "vitest";

import { BACKUP_FORMAT_VERSION, applyImport, buildBackup, planImport, readBackup } from "./backup";
import { db } from "./index";
import { EMPTY_WISH, createWish, deleteWish, getWish, listWishes, markWishGot, updateWish } from "./wishes";

const clear = () => Promise.all([db.products.clear(), db.images.clear(), db.wishes.clear()]);

/** 백업 ZIP 을 풀어 manifest 를 고친 뒤 다시 묶는다 */
async function tamper(blob: Blob, edit: (manifest: Record<string, unknown>) => void) {
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const manifest = JSON.parse(strFromU8(files["backup.json"]));
    edit(manifest);
    files["backup.json"] = strToU8(JSON.stringify(manifest));
    return new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>]);
}

const none = { added: 0, updated: 0, removed: 0, kept: 0 };
const later = () => new Promise((resolve) => setTimeout(resolve, 5));

beforeEach(async () => {
    await clear();
});

describe("백업에 담긴 찜 (#217)", () => {
    it("빈 기기에 가져오면 찜과 그림이 그대로 돌아온다", async () => {
        const withPicture = await createWish(
            { ...EMPTY_WISH, name: "하치와레", work: "치이카와", expectedPrice: 4000, link: "https://example.com/1" },
            new Blob(["그림"], { type: "image/png" }),
        );
        const plain = await createWish({ ...EMPTY_WISH, name: "그림 없는 것" });
        await markWishGot(plain, "product-1");

        const built = await buildBackup();
        // 찜만 있어도 내보낼 것이 있다
        expect(built).toMatchObject({ productCount: 0, wishCount: 2 });

        await clear();
        const backup = await readBackup(built.blob);
        expect(await planImport(backup)).toEqual({ ...none, wishes: { ...none, added: 2 } });
        expect(await applyImport(backup)).toEqual({ ...none, wishes: { ...none, added: 2 } });

        const restored = await getWish(withPicture);
        expect(restored).toMatchObject({ name: "하치와레", work: "치이카와", expectedPrice: 4000 });
        expect(restored?.image?.type).toBe("image/png");
        expect(await restored?.image?.text()).toBe("그림");
        expect(await getWish(plain)).toMatchObject({ image: null, gotProductId: "product-1" });
    });

    it("찜이 없던 앞 형식(5)의 파일도 읽고, 지금 있는 찜은 그대로 둔다", async () => {
        const built = await buildBackup();
        const old = await tamper(built.blob, (manifest) => {
            manifest.formatVersion = BACKUP_FORMAT_VERSION - 1;
            delete manifest.wishes;
        });
        await createWish({ ...EMPTY_WISH, name: "이 기기의 찜" });

        const backup = await readBackup(old);

        expect(backup.wishes).toEqual([]);
        expect(await applyImport(backup)).toEqual(none);
        expect((await listWishes()).map((wish) => wish.name)).toEqual(["이 기기의 찜"]);
    });

    it("같은 찜은 더 나중에 고친 쪽이 남는다", async () => {
        const edited = await createWish({ ...EMPTY_WISH, name: "처음 이름" });
        const removed = await createWish({ ...EMPTY_WISH, name: "지울 것" });
        const before = await db.wishes.toArray();

        await later();
        await updateWish(edited, { ...EMPTY_WISH, name: "고친 이름" });
        await deleteWish(removed);
        const newer = await readBackup((await buildBackup()).blob);

        // 고치기 전 상태의 기기에 새 백업을 가져온다
        await db.wishes.clear();
        await db.wishes.bulkPut(before);

        expect((await applyImport(newer)).wishes).toEqual({ ...none, updated: 1, removed: 1 });
        expect((await listWishes()).map((wish) => wish.name)).toEqual(["고친 이름"]);

        // 같은 파일을 다시 가져오면 달라지는 것이 없다
        expect((await applyImport(newer)).wishes).toEqual({ ...none, kept: 2 });
    });

    it("눌렀을 때 열면 안 되는 주소가 든 파일은 거부한다", async () => {
        await createWish({ ...EMPTY_WISH, name: "링크" });
        const bad = await tamper((await buildBackup()).blob, (manifest) => {
            (manifest.wishes as Record<string, unknown>[])[0].link = "javascript:alert(1)";
        });

        await expect(readBackup(bad)).rejects.toMatchObject({ name: "BackupError", kind: "invalid" });
    });
});

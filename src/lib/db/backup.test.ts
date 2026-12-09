import { strToU8, unzipSync, zipSync, strFromU8 } from "fflate";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
    BACKUP_FORMAT_VERSION,
    BackupError,
    applyImport,
    backupFileName,
    buildBackup,
    planImport,
    readBackup,
} from "./backup";
import { db } from "./index";
import {
    createProduct,
    deleteProduct,
    getProduct,
    listImages,
    listProducts,
    saveCutout,
    updateProduct,
    type ProductInput,
} from "./products";

// 이 시험은 저장 방식을 본다. 사진을 여러 장 담는 것은 로그인한 사람만 되므로(#388) 로그인한 기기로 둔다
vi.mock("@/lib/auth/session", () => ({
    readSession: vi.fn(() => ({ token: "t", user: { userIdx: 1, loginId: "tester" }, savedAt: 0 })),
}));

const input = (overrides: Partial<ProductInput> = {}): ProductInput => ({
    name: "맥북 프로",
    price: 2_000_000,
    count: 1,
    isGift: false,
    category: "전자기기",
    status: "GOOD",
    place: "",
    modelName: "",
    brandName: "",
    barcode: "",
    purchaseDate: "",
    purchasePlace: "",
    memo: "",
    ...overrides,
});

const photo = (label: string) => new Blob([label], { type: "image/jpeg" });

const origin = {
    shopId: "nemo-virtual",
    shopName: "네모 가상 굿즈샵 (예시)",
    layoutVersion: 1,
    floorId: "f1",
    floorLabel: "1층",
    slotId: "n3",
    machineNumber: 3,
    tier: 1,
    seriesId: "virtual-cats",
    seriesName: "(예시) 졸린 고양이 피규어",
};

const clear = async () => {
    await db.products.clear();
    await db.images.clear();
};

/** 백업 ZIP 을 풀어 manifest 를 고친 뒤 다시 묶는다 */
async function tamper(
    blob: Blob,
    edit: (manifest: Record<string, unknown>, files: Record<string, Uint8Array>) => void,
) {
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    const manifest = JSON.parse(strFromU8(files["backup.json"]));
    edit(manifest, files);
    if (files["backup.json"]) files["backup.json"] = strToU8(JSON.stringify(manifest));
    return new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>]);
}

const expectRejected = async (file: Blob, kind: BackupError["kind"]) => {
    await expect(readBackup(file)).rejects.toMatchObject({ name: "BackupError", kind });
};

beforeEach(clear);

describe("내보내기 → 가져오기", () => {
    it("빈 기기에 가져오면 기록과 사진이 그대로 돌아온다", async () => {
        const first = await createProduct(input({ name: "카메라", price: 500_000, count: 2 }), [
            photo("a"),
            photo("b"),
        ]);
        const second = await createProduct(input({ name: "책" }));
        const before = { products: await db.products.toArray(), images: await listImages(first) };

        const built = await buildBackup();
        expect(built).toMatchObject({ productCount: 2, imageCount: 2 });

        await clear();
        const backup = await readBackup(built.blob);
        expect(await planImport(backup)).toEqual({ added: 2, updated: 0, removed: 0, kept: 0 });
        expect(await applyImport(backup)).toEqual({ added: 2, updated: 0, removed: 0, kept: 0 });

        expect((await db.products.toArray()).sort((a, b) => a.id.localeCompare(b.id))).toEqual(
            before.products.sort((a, b) => a.id.localeCompare(b.id)),
        );
        const images = await listImages(first);
        expect(images.map(({ id, order }) => ({ id, order }))).toEqual(
            before.images.map(({ id, order }) => ({ id, order })),
        );
        expect(await Promise.all(images.map((image) => image.blob.text()))).toEqual(["a", "b"]);
        expect(images[0].blob.type).toBe("image/jpeg");
        expect(await getProduct(second)).toMatchObject({ name: "책" });
    });

    it("같은 백업을 두 번 가져와도 달라지지 않는다", async () => {
        await createProduct(input(), [photo("a")]);
        const backup = await readBackup((await buildBackup()).blob);

        expect(await applyImport(backup)).toEqual({ added: 0, updated: 0, removed: 0, kept: 1 });
        expect(await listProducts()).toHaveLength(1);
        expect(await db.images.count()).toBe(1);
    });

    it("뽑은 곳(origin)도 내보냈다가 가져오면 그대로 남는다", async () => {
        const id = await createProduct(input({ name: "고양이 피규어", origin }));
        const built = await buildBackup();

        await clear();
        await applyImport(await readBackup(built.blob));
        expect((await getProduct(id))!.origin).toEqual(origin);
    });

    it("형식 1 백업(뽑은 곳이 없던 때)도 그대로 가져온다", async () => {
        const id = await createProduct(input({ name: "예전 물건" }));
        const old = await tamper((await buildBackup()).blob, (manifest) => {
            manifest.formatVersion = 1;
            for (const product of manifest.products as Record<string, unknown>[]) delete product.origin;
        });

        await clear();
        await applyImport(await readBackup(old));
        expect(await getProduct(id)).toMatchObject({ name: "예전 물건" });
        expect((await getProduct(id))!.origin ?? null).toBeNull();
    });

    it("시리즈·종류(catalog)도 내보냈다가 가져오면 그대로 남는다", async () => {
        const catalog = { seriesId: null, seriesName: "치이카와 마스코트", variantId: null, variantName: "하치와레" };
        const id = await createProduct(input({ name: "하치와레", catalog }));
        const built = await buildBackup();
        await clear();
        await applyImport(await readBackup(built.blob));
        expect((await getProduct(id))!.catalog).toEqual(catalog);
    });

    it("내놓기(listing)도 내보냈다가 가져오면 그대로 남는다", async () => {
        const listing = { kind: "sell", askingPrice: 4500, note: "미개봉" } as const;
        const swap = { kind: "swap", askingPrice: null, note: "" } as const;
        const sellId = await createProduct(input({ name: "팔아요", listing }));
        const swapId = await createProduct(input({ name: "바꿔요", listing: swap }));
        const plainId = await createProduct(input({ name: "안 내놓음" }));
        const built = await buildBackup();
        await clear();
        await applyImport(await readBackup(built.blob));
        expect((await getProduct(sellId))!.listing).toEqual(listing);
        expect((await getProduct(swapId))!.listing).toEqual(swap);
        expect((await getProduct(plainId))!.listing ?? null).toBeNull();
    });

    it("형식 4 백업(내놓기가 없던 때)도 그대로 가져온다", async () => {
        const id = await createProduct(input({ name: "옛 기록", listing: { kind: "sell", askingPrice: 1, note: "" } }));
        const old = await tamper((await buildBackup()).blob, (manifest) => {
            manifest.formatVersion = 4;
            for (const product of manifest.products as Record<string, unknown>[]) delete product.listing;
        });
        await clear();
        await applyImport(await readBackup(old));
        expect(await getProduct(id)).toMatchObject({ name: "옛 기록" });
        expect((await getProduct(id))!.listing ?? null).toBeNull();
    });

    it("내놓기의 모양이 틀리면 백업 전체를 거부한다", async () => {
        await createProduct(input({ listing: { kind: "sell", askingPrice: 100, note: "" } }));
        const broken = await tamper((await buildBackup()).blob, (manifest) => {
            (manifest.products as Record<string, unknown>[])[0].listing = {
                kind: "auction",
                askingPrice: -1,
                note: "",
            };
        });
        await expectRejected(broken, "invalid");
    });

    it("형식 2 백업(시리즈·종류가 없던 때)도 그대로 가져온다", async () => {
        const id = await createProduct(input({ name: "옛 기록", origin }));
        const old = await tamper((await buildBackup()).blob, (manifest) => {
            manifest.formatVersion = 2;
            for (const product of manifest.products as Record<string, unknown>[]) delete product.catalog;
        });
        await clear();
        await applyImport(await readBackup(old));
        const restored = (await getProduct(id))!;
        expect(restored.origin).toEqual(origin);
        expect(restored.catalog ?? null).toBeNull();
    });

    it("시리즈·종류의 모양이 틀리면 백업 전체를 거부한다", async () => {
        await createProduct(
            input({ catalog: { seriesId: null, seriesName: "산리오", variantId: null, variantName: null } }),
        );
        const broken = await tamper((await buildBackup()).blob, (manifest) => {
            (manifest.products as Record<string, unknown>[])[0].catalog = { seriesName: "" };
        });
        await expectRejected(broken, "invalid");
    });

    it("뽑은 곳의 모양이 틀리면 백업 전체를 거부한다", async () => {
        await createProduct(input({ origin }));
        const broken = await tamper((await buildBackup()).blob, (manifest) => {
            (manifest.products as Record<string, unknown>[])[0].origin = { shopId: "", tier: -1 };
        });
        await expectRejected(broken, "invalid");
    });

    it("오린 모양(cutout)도 내보냈다가 가져오면 그대로 남는다", async () => {
        const id = await createProduct(input(), [photo("a"), photo("b")]);
        const [, second] = await listImages(id);
        await saveCutout(second.id, new Blob(["mask"], { type: "image/png" }), "hand");

        const built = await buildBackup();
        await clear();
        await applyImport(await readBackup(built.blob));

        const [first, restored] = await listImages(id);
        expect(first.cutout ?? null).toBeNull();
        expect(restored.cutout?.method).toBe("hand");
        expect(restored.cutout?.mask.type).toBe("image/png");
        expect(await restored.cutout!.mask.text()).toBe("mask");
    });

    it("형식 3 백업(오린 모양이 없던 때)도 그대로 가져온다", async () => {
        const id = await createProduct(input({ name: "옛 사진" }), [photo("a")]);
        const old = await tamper((await buildBackup()).blob, (manifest) => {
            manifest.formatVersion = 3;
            for (const image of manifest.images as Record<string, unknown>[]) delete image.cutout;
        });
        await clear();
        await applyImport(await readBackup(old));
        const [image] = await listImages(id);
        expect(await image.blob.text()).toBe("a");
        expect(image.cutout ?? null).toBeNull();
    });

    it("목록에 있는 오린 모양이 ZIP 에 없거나 경로가 틀리면 백업 전체를 거부한다", async () => {
        const id = await createProduct(input(), [photo("a")]);
        await saveCutout((await listImages(id))[0].id, new Blob(["mask"], { type: "image/png" }), "auto");
        const built = await buildBackup();

        await expect(
            readBackup(
                await tamper(built.blob, (manifest, files) => {
                    delete files[(manifest.images as { cutout: { file: string } }[])[0].cutout.file];
                }),
            ),
        ).rejects.toMatchObject({ kind: "invalid" });
        await expect(
            readBackup(
                await tamper(built.blob, (manifest) => {
                    (manifest.images as { cutout: { file: string } }[])[0].cutout.file = "../evil.png";
                }),
            ),
        ).rejects.toMatchObject({ kind: "invalid" });
    });

    it("파일 이름에 내보낸 날짜가 들어간다", () => {
        expect(backupFileName(new Date(2026, 10, 9).getTime())).toBe("nemo-backup-2026-11-09.zip");
    });
});

describe("합치기", () => {
    it("백업보다 나중에 고친 기록은 그대로 둔다", async () => {
        const id = await createProduct(input({ name: "예전 이름" }), [photo("old")]);
        const backup = await readBackup((await buildBackup()).blob);

        await new Promise((resolve) => setTimeout(resolve, 2));
        await updateProduct(id, input({ name: "새 이름" }), { add: [photo("new")] });

        expect(await applyImport(backup)).toEqual({ added: 0, updated: 0, removed: 0, kept: 1 });
        expect(await getProduct(id)).toMatchObject({ name: "새 이름" });
        expect(await listImages(id)).toHaveLength(2);
    });

    it("백업 쪽이 더 새로우면 기록과 사진을 백업 것으로 바꾼다", async () => {
        const id = await createProduct(input({ name: "새 이름" }), [photo("new")]);
        const backup = await readBackup((await buildBackup()).blob);

        // 이 기기를 백업보다 예전 상태로 되돌린다
        await db.products.update(id, { name: "예전 이름", updatedAt: backup.products[0].updatedAt - 1 });
        await db.images.clear();
        await db.images.add({ id: "stale", productId: id, blob: photo("old"), order: 0, createdAt: 0 });

        expect(await planImport(backup)).toEqual({ added: 0, updated: 1, removed: 0, kept: 0 });
        await applyImport(backup);

        expect(await getProduct(id)).toMatchObject({ name: "새 이름" });
        const images = await listImages(id);
        expect(await Promise.all(images.map((image) => image.blob.text()))).toEqual(["new"]);
    });

    it("백업에서 더 나중에 지운 기록은 이 기기에서도 지운다", async () => {
        const id = await createProduct(input(), [photo("a")]);
        const snapshot = await db.products.get(id);
        await new Promise((resolve) => setTimeout(resolve, 2));
        await deleteProduct(id);
        const backup = await readBackup((await buildBackup()).blob);

        // 지우기 전 상태로 되돌린 기기
        await db.products.put(snapshot!);
        await db.images.add({ id: "left", productId: id, blob: photo("a"), order: 0, createdAt: 0 });

        expect(await applyImport(backup)).toEqual({ added: 0, updated: 0, removed: 1, kept: 0 });
        expect(await getProduct(id)).toBeUndefined();
        expect(await listImages(id)).toEqual([]);
    });

    it("이 기기에 없던 삭제 기록은 물건으로 세지 않고, 목록에도 나오지 않는다", async () => {
        const id = await createProduct(input());
        await deleteProduct(id);
        const backup = await readBackup((await buildBackup()).blob);
        await clear();

        expect(await applyImport(backup)).toEqual({ added: 0, updated: 0, removed: 0, kept: 0 });
        expect(await listProducts()).toEqual([]);
    });

    it("중간에 실패하면 아무것도 바뀌지 않는다", async () => {
        const kept = await createProduct(input({ name: "원래 있던 것" }));
        const backup = await readBackup((await buildBackup()).blob);
        await db.products.update(kept, { name: "예전", updatedAt: 0 });

        // 사진 저장 단계에서 깨지게 한다 — 기본 키가 없는 사진
        const broken = {
            ...backup,
            images: [{ productId: kept, blob: photo("x"), order: 0, createdAt: 0 } as never],
        };

        await expect(applyImport(broken)).rejects.toThrow();
        expect(await getProduct(kept)).toMatchObject({ name: "예전" });
    });
});

describe("거부하는 파일", () => {
    it("ZIP 이 아닌 파일", async () => {
        await expectRejected(new Blob(["그냥 글자"]), "not-zip");
    });

    it("backup.json 이 없는 ZIP", async () => {
        await expectRejected(new Blob([zipSync({ "a.txt": strToU8("a") }) as Uint8Array<ArrayBuffer>]), "no-manifest");
    });

    it("다른 앱의 JSON 이 든 ZIP", async () => {
        const built = await buildBackup();
        await expectRejected(await tamper(built.blob, (manifest) => (manifest.format = "other")), "no-manifest");
    });

    it("이 앱보다 새 형식", async () => {
        const built = await buildBackup();
        await expectRejected(
            await tamper(built.blob, (manifest) => (manifest.formatVersion = BACKUP_FORMAT_VERSION + 1)),
            "too-new",
        );
    });

    it("필드가 빠졌거나 값이 틀린 기록", async () => {
        await createProduct(input());
        const built = await buildBackup();

        await expectRejected(
            await tamper(built.blob, (manifest) => delete (manifest.products as Record<string, unknown>[])[0].name),
            "invalid",
        );
        await expectRejected(
            await tamper(
                built.blob,
                (manifest) => ((manifest.products as Record<string, unknown>[])[0].status = "SHINY"),
            ),
            "invalid",
        );
        await expectRejected(
            await tamper(
                built.blob,
                (manifest) => ((manifest.products as Record<string, unknown>[])[0].price = "비쌈"),
            ),
            "invalid",
        );
    });

    it("목록에 있는 사진이 ZIP 에 없거나, 없는 기록을 가리키는 사진", async () => {
        await createProduct(input(), [photo("a")]);
        const built = await buildBackup();

        await expectRejected(
            await tamper(built.blob, (manifest, files) => {
                delete files[(manifest.images as { file: string }[])[0].file];
            }),
            "invalid",
        );
        await expectRejected(
            await tamper(
                built.blob,
                (manifest) => ((manifest.images as { productId: string }[])[0].productId = "nobody"),
            ),
            "invalid",
        );
    });

    it("기록 하나에 사진이 너무 많은 파일", async () => {
        await createProduct(input(), [photo("a")]);
        const built = await buildBackup();

        await expectRejected(
            await tamper(built.blob, (manifest) => {
                const images = manifest.images as Record<string, unknown>[];
                manifest.images = [0, 1, 2, 3].map((n) => ({ ...images[0], id: `copy-${n}`, order: n }));
            }),
            "invalid",
        );
    });

    it("거부한 뒤에도 기기의 기록은 그대로다", async () => {
        const id = await createProduct(input());
        await expectRejected(new Blob(["x"]), "not-zip");
        expect(await getProduct(id)).toBeDefined();
    });
});

import { describe, expect, it } from "vitest";

import { createMockFetch } from "./mock";
import { buildProductForm, countParts, findLimitProblems, PRODUCT_UPLOAD_LIMITS } from "./productForm";

const mock = createMockFetch({ delayMs: 0 });
const post = async (form: FormData) => {
    const response = await mock("https://api.test/api/product", { method: "POST", body: form });
    return { status: response.status, body: await response.json() };
};

const photo = (type = "image/jpeg", size = 10) => new Blob([new Uint8Array(size)], { type });

describe("상품 등록 본문", () => {
    it("상품마다 순번이 붙은 dto 와 files 로 묶는다", () => {
        const form = buildProductForm([
            { product: { userIdx: 1, productNm: "의자" }, images: [photo(), photo("image/png")] },
            { product: { userIdx: 1, productNm: "책상" } },
        ]);

        expect([...form.keys()]).toEqual([
            "products[0].dto",
            "products[0].files",
            "products[0].files",
            "products[1].dto",
        ]);
        expect(JSON.parse(form.get("products[1].dto") as string)).toEqual({ userIdx: 1, productNm: "책상" });
    });

    it("dto 는 파일 파트가 아니라 문자열이다", () => {
        const form = buildProductForm([{ product: { productNm: "의자" } }]);

        expect(typeof form.get("products[0].dto")).toBe("string");
    });

    it("이름 없는 사진에는 형식에 맞는 파일 이름을 붙이고, 있는 이름은 그대로 둔다", () => {
        const named = new File([new Uint8Array(1)], "내 사진.png", { type: "image/png" });
        const form = buildProductForm([{ product: {}, images: [photo("image/png"), photo(""), named] }]);

        expect(form.getAll("products[0].files").map((file) => (file as File).name)).toEqual([
            "product-0-0.png",
            "product-0-1.jpg",
            "내 사진.png",
        ]);
    });
});

describe("요청 제한", () => {
    it("dto 하나와 사진 한 장을 각각 파트 하나로 센다", () => {
        expect(countParts({ product: {}, images: [photo(), photo(), photo()] })).toBe(4);
        expect(countParts({ product: {} })).toBe(1);
    });

    it("제한 안이면 알릴 것이 없다", () => {
        expect(findLimitProblems([{ product: {}, images: [photo()] }])).toEqual([]);
    });

    it("파일 크기·요청 크기·파트 수를 넘으면 알려 준다", () => {
        const big = photo("image/jpeg", PRODUCT_UPLOAD_LIMITS.fileBytes + 1);
        expect(findLimitProblems([{ product: {}, images: [big] }])).toEqual(["상품 1: 10MB 를 넘는 사진이 있습니다."]);

        const nine = photo("image/jpeg", 9 * 1024 * 1024);
        expect(findLimitProblems([{ product: {}, images: Array(6).fill(nine) }])).toEqual([
            "요청 전체가 50MB 를 넘습니다.",
        ]);

        const many = Array.from({ length: 51 }, () => ({ product: {} }));
        expect(findLimitProblems(many)).toEqual(["파트가 51개입니다. 한 요청에는 50개까지입니다."]);
    });
});

describe("모의 서버의 상품 등록", () => {
    it("성공하면 data 에 등록한 개수를 담는다", async () => {
        const { status, body } = await post(
            buildProductForm([
                { product: { productNm: "의자" }, images: [photo()] },
                { product: { productNm: "책상" } },
            ]),
        );

        expect(status).toBe(200);
        expect(body).toMatchObject({ success: true, data: 2 });
    });

    it("옛 이름(dto·files)으로 보내면 등록할 상품이 없다고 답한다", async () => {
        const old = new FormData();
        old.append("dto", JSON.stringify({ productNm: "의자" }));

        const { status, body } = await post(old);

        expect(status).toBe(400);
        expect(body.message).toBe("등록할 상품이 없습니다.");
    });

    it("dto 를 파일 파트로 보내거나 JSON 이 깨지면 400 이다", async () => {
        const blob = new FormData();
        blob.append("products[0].dto", new Blob(["{}"], { type: "application/json" }));
        expect((await post(blob)).status).toBe(400);

        const broken = new FormData();
        broken.append("products[0].dto", "{");
        expect((await post(broken)).status).toBe(400);
    });

    it("하나라도 거절되면 전체가 실패한다", async () => {
        const { status, body } = await post(
            buildProductForm([{ product: { productNm: "의자" } }, { product: { productNm: "거절" } }]),
        );

        expect(status).toBe(400);
        expect(body.success).toBe(false);
    });
});

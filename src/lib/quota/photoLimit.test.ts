import { describe, expect, it } from "vitest";

import {
    ANONYMOUS_PHOTOS_PER_PRODUCT,
    ANONYMOUS_PHOTO_MAX_BYTES,
    PhotoLimitError,
    isPhotoLimitError,
    photoMaxBytesFor,
    photoScreenMessage,
    photosPerProductFor,
    screenPhotos,
} from "./photoLimit";

const MB = 1024 * 1024;
const file = (megabytes: number, name = `${megabytes}MB`) => ({ size: megabytes * MB, name });
const names = (photos: { name: string }[]) => photos.map((photo) => photo.name);

describe("로그인하지 않았을 때의 사진 규칙 (#388)", () => {
    it("로그인하지 않으면 물건 하나에 1장, 한 장은 5MB까지. 로그인하면 끝이 없다", () => {
        expect(ANONYMOUS_PHOTOS_PER_PRODUCT).toBe(1);
        expect(ANONYMOUS_PHOTO_MAX_BYTES).toBe(5 * 1024 * 1024);

        expect(photosPerProductFor(false, 3)).toBe(1);
        expect(photoMaxBytesFor(false)).toBe(5 * MB);
        // 로그인하면 장수는 로그인해도 넘지 못하는 수(MAX_IMAGES)까지, 크기는 제한이 없다
        expect(photosPerProductFor(true, 3)).toBe(3);
        expect(photoMaxBytesFor(true)).toBe(Infinity);
    });

    it("넘지 못하는 수가 1보다 작으면 그것을 따른다", () => {
        expect(photosPerProductFor(false, 0)).toBe(0);
    });
});

describe("고른 사진 걸러 내기", () => {
    const anonymous = { have: 0, perProduct: 1, maxBytes: 5 * MB };

    it("자리와 크기가 괜찮으면 모두 받는다. 순서도 그대로다", () => {
        const picked = [file(1, "가"), file(2, "나")];
        const result = screenPhotos(picked, { have: 0, perProduct: 3, maxBytes: 5 * MB });
        expect(names(result.accepted)).toEqual(["가", "나"]);
        expect(result).toMatchObject({ tooLarge: 0, noRoom: 0 });
    });

    it("정확히 5MB는 받고, 1바이트라도 넘으면 받지 않는다", () => {
        const exact = { size: 5 * MB, name: "딱 5MB" };
        const over = { size: 5 * MB + 1, name: "5MB 1바이트" };
        expect(names(screenPhotos([exact], anonymous).accepted)).toEqual(["딱 5MB"]);

        const result = screenPhotos([over], anonymous);
        expect(result.accepted).toEqual([]);
        expect(result).toMatchObject({ tooLarge: 1, noRoom: 0 });
    });

    it("1장까지만 받고 나머지는 자리가 없다고 센다", () => {
        const result = screenPhotos([file(1, "가"), file(1, "나"), file(1, "다")], anonymous);
        expect(names(result.accepted)).toEqual(["가"]);
        expect(result).toMatchObject({ tooLarge: 0, noRoom: 2 });
    });

    it("이미 있는 사진이 자리를 차지한다. 이미 넘게 담아 둔 기록에서도 음수가 되지 않는다", () => {
        expect(screenPhotos([file(1)], { ...anonymous, have: 1 })).toMatchObject({ accepted: [], noRoom: 1 });
        // 예전에 3장을 담아 둔 기록 — 더 담을 자리는 0이다
        expect(screenPhotos([file(1)], { ...anonymous, have: 3 })).toMatchObject({ accepted: [], noRoom: 1 });
    });

    it("너무 큰 사진은 '자리가 없다'로 세지 않는다. 큰 것을 먼저 빼고 남은 것에서 자리만큼 받는다", () => {
        const result = screenPhotos([file(6, "큰 것"), file(1, "가"), file(2, "나")], anonymous);
        expect(names(result.accepted)).toEqual(["가"]);
        expect(result).toMatchObject({ tooLarge: 1, noRoom: 1 });
    });

    it("자리를 따지지 않는 곳(빠른 등록)은 크기만 본다", () => {
        const rule = { have: 0, perProduct: Infinity, maxBytes: 5 * MB };
        const result = screenPhotos([file(1, "가"), file(9, "나"), file(2, "다")], rule);
        expect(names(result.accepted)).toEqual(["가", "다"]);
        expect(result).toMatchObject({ tooLarge: 1, noRoom: 0 });
    });

    it("로그인하면 큰 사진도 장수 안에서 받는다", () => {
        const rule = { have: 1, perProduct: photosPerProductFor(true, 3), maxBytes: photoMaxBytesFor(true) };
        const result = screenPhotos([file(20, "큰 것"), file(1, "가"), file(1, "나")], rule);
        expect(names(result.accepted)).toEqual(["큰 것", "가"]);
        expect(result).toMatchObject({ tooLarge: 0, noRoom: 1 });
    });
});

describe("걸러 낸 뒤의 안내 문구", () => {
    it("아무것도 걸러 내지 않았으면 말하지 않는다", () => {
        expect(photoScreenMessage({ tooLarge: 0, noRoom: 0 })).toBeNull();
    });

    it("크기 때문이면 5MB와 로그인하면 풀린다는 것을 말한다", () => {
        const one = photoScreenMessage({ tooLarge: 1, noRoom: 0 })!;
        expect(one).toContain("5MB가 넘는 사진은 담지 못했어요");
        expect(one).toContain("로그인하면");
        expect(photoScreenMessage({ tooLarge: 3, noRoom: 0 })).toContain("사진 3장은 담지 못했어요");
    });

    it("자리 때문이면 한 장까지라는 것과 로그인하면 풀린다는 것을 말한다", () => {
        const message = photoScreenMessage({ tooLarge: 0, noRoom: 2 })!;
        expect(message).toContain("한 장까지");
        expect(message).toContain("로그인하면");
        expect(message).not.toContain("5MB");
    });

    it("둘 다면 한 번에 두 가지를 모두 말한다", () => {
        const message = photoScreenMessage({ tooLarge: 1, noRoom: 1 })!;
        expect(message).toContain("5MB");
        expect(message).toContain("한 장까지");
        // 로그인하면 풀린다는 말은 한 번만 한다
        expect(message.match(/로그인하면/g)).toHaveLength(1);
    });
});

describe("사진 한도 오류", () => {
    it("알아볼 수 있고, 한도를 담고 있다", () => {
        const error = new PhotoLimitError(1);
        expect(isPhotoLimitError(error)).toBe(true);
        expect(isPhotoLimitError(new Error("다른 오류"))).toBe(false);
        expect(error.limit).toBe(1);
        expect(error.message).toContain("1장");
    });
});

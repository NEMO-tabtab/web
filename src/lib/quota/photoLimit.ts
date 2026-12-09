/*
 * 로그인하지 않았을 때의 사진 규칙(#388, 결정 기록 0001). 물건 개수 제한(#311)과 같은 방식이다.
 *
 * - 물건 하나에 사진 1장까지, 사진 한 장은 5MB까지. 로그인하면 풀린다(장수는 `MAX_IMAGES` 까지).
 * - 이미 2~3장을 담아 둔 기록은 지우거나 줄이지 않는다. 새로 더하는 것만 막는다(P1).
 * - 백업 가져오기는 제한하지 않는다. 되살리는 길이 막히면 안 된다.
 * - 크기는 **고른 원본 파일**을 기준으로 한다. 저장하는 사진은 어차피 긴 변 1280px 로 줄이므로(`compressImage`),
 *   줄인 뒤의 크기는 이 한도에 거의 닿지 않는다.
 */

/** 로그인하지 않았을 때 물건 하나에 담을 수 있는 사진 수 */
export const ANONYMOUS_PHOTOS_PER_PRODUCT = 1;

/** 로그인하지 않았을 때 사진 한 장의 크기(고른 원본 파일, 바이트) */
export const ANONYMOUS_PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** 물건 하나에 담을 수 있는 사진 수. `hardMax` 는 로그인해도 넘지 못하는 수(`MAX_IMAGES`) */
export const photosPerProductFor = (loggedIn: boolean, hardMax: number): number =>
    loggedIn ? hardMax : Math.min(hardMax, ANONYMOUS_PHOTOS_PER_PRODUCT);

/** 사진 한 장의 크기 한도(바이트). 로그인했으면 끝이 없다 */
export const photoMaxBytesFor = (loggedIn: boolean): number => (loggedIn ? Infinity : ANONYMOUS_PHOTO_MAX_BYTES);

export interface PhotoScreen<T> {
    /** 담을 수 있는 사진 — 고른 순서 그대로 */
    accepted: T[];
    /** 너무 커서 담지 못한 수 */
    tooLarge: number;
    /** 자리가 없어 담지 못한 수(크기는 괜찮았다) */
    noRoom: number;
}

export interface PhotoScreenRule {
    /** 이 물건에 이미 있는 사진 수 */
    have: number;
    /** 물건 하나에 담을 수 있는 사진 수. 자리를 따지지 않는 곳(빠른 등록)은 `Infinity` */
    perProduct: number;
    /** 사진 한 장의 크기 한도(바이트) */
    maxBytes: number;
}

/**
 * 고른 사진을 크기와 자리로 걸러 낸다. 큰 것을 먼저 빼고, 남은 것을 자리만큼만 앞에서부터 받는다.
 * 그래서 너무 큰 사진은 '자리가 없다'로 세지 않는다.
 */
export function screenPhotos<T extends { size: number }>(
    picked: readonly T[],
    { have, perProduct, maxBytes }: PhotoScreenRule,
): PhotoScreen<T> {
    const fitting = picked.filter((photo) => photo.size <= maxBytes);
    const room = Math.max(0, perProduct - have);
    const accepted = fitting.slice(0, room);
    return { accepted, tooLarge: picked.length - fitting.length, noRoom: fitting.length - accepted.length };
}

/**
 * 걸러 낸 결과를 문장으로 — 무엇이 담기지 않았는지, 그리고 로그인하면 풀린다는 것을 함께 적는다. 탓하지 않는다(U7).
 * 아무것도 걸러 내지 않았으면 null.
 */
export function photoScreenMessage({
    tooLarge,
    noRoom,
}: Pick<PhotoScreen<unknown>, "tooLarge" | "noRoom">): string | null {
    const large = tooLarge === 1 ? "5MB가 넘는 사진은" : `5MB가 넘는 사진 ${tooLarge}장은`;
    if (tooLarge > 0 && noRoom > 0) {
        return `${large} 담지 못했어요. 로그인하지 않으면 사진은 한 장까지 담을 수 있어요. 로그인하면 더 큰 사진도, 더 많이도 담을 수 있어요.`;
    }
    if (tooLarge > 0) return `${large} 담지 못했어요. 로그인하면 더 큰 사진도 담을 수 있어요.`;
    if (noRoom > 0) return "로그인하지 않으면 사진은 한 장까지 담을 수 있어요. 로그인하면 더 담을 수 있어요.";
    return null;
}

/** 사진 규칙 때문에 저장하지 못했다. 화면은 이 오류를 알아보고 로그인 안내를 보여 준다 */
export class PhotoLimitError extends Error {
    constructor(readonly limit: number) {
        super(`로그인하지 않으면 사진은 물건 하나에 ${limit}장까지 담을 수 있어요.`);
        this.name = "PhotoLimitError";
    }
}

export const isPhotoLimitError = (error: unknown): error is PhotoLimitError => error instanceof PhotoLimitError;

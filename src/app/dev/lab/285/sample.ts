/*
 * 종류별 스티커 칸 시험(#285)에 쓰는 예시 데이터.
 * 사용자의 기록을 읽지 않는다(docs/experiments.md E4). 그림도 여기서 그린 도형이라 개인 사진이 아니다.
 */

export const VARIANT_COUNTS = [8, 20, 60, 150] as const;
export type VariantCount = (typeof VARIANT_COUNTS)[number];

export const PICTURE_MIXES = [
    { id: "mixed", label: "섞어서" },
    { id: "sticker", label: "전부 스티커" },
    { id: "photo", label: "전부 사진" },
    { id: "none", label: "전부 그림 없음" },
] as const;
export type PictureMix = (typeof PICTURE_MIXES)[number]["id"];

export interface SamplePicture {
    url: string;
    /** 누끼 스티커인가. 아니면 사진 — 스티커는 자르지 않고 통째로 담는다 */
    sticker: boolean;
}

export interface SampleVariant {
    key: string;
    name: string;
    count: number;
    picture: SamplePicture | null;
}

const NAMES = [
    "하치와레",
    "우사기",
    "치이카와",
    "모몽가",
    "쿠리만주",
    "한정 색상 골드 반짝이 버전 (긴 이름 예시)",
    "랏코",
    "시사",
    "고로고로 번개 구름",
    "푸른 별",
];

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** 누끼 스티커처럼 배경이 투명한 그림 — 캡슐 하나 */
function stickerPicture(hue: number): SamplePicture {
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
        `<ellipse cx="50" cy="56" rx="30" ry="34" fill="hsl(${hue} 70% 70%)" stroke="#222" stroke-width="3"/>` +
        `<ellipse cx="50" cy="38" rx="30" ry="22" fill="hsl(${(hue + 40) % 360} 80% 82%)" stroke="#222" stroke-width="3"/>` +
        `<circle cx="42" cy="50" r="3" fill="#222"/><circle cx="58" cy="50" r="3" fill="#222"/></svg>`;
    return { url: svgUrl(svg), sticker: true };
}

/** 사진처럼 네모 전체를 채우는 그림 */
function photoPicture(hue: number): SamplePicture {
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
        `<rect width="100" height="100" fill="hsl(${hue} 45% 78%)"/>` +
        `<circle cx="50" cy="52" r="26" fill="hsl(${(hue + 120) % 360} 60% 60%)"/>` +
        `<rect y="82" width="100" height="18" fill="hsl(${hue} 30% 45%)"/></svg>`;
    return { url: svgUrl(svg), sticker: false };
}

function pictureFor(index: number, mix: PictureMix): SamplePicture | null {
    const hue = (index * 47) % 360;
    // 섞을 때는 셋이 번갈아 나온다
    const kind = mix === "mixed" ? (["sticker", "photo", "none"] as const)[index % 3] : mix;
    if (kind === "sticker") return stickerPicture(hue);
    if (kind === "photo") return photoPicture(hue);
    return null;
}

/** 시리즈 하나에 종류 `total`개. 네 번째마다 2개, 열한 번째마다 3개를 가진 것으로 한다 */
export function sampleVariants(total: number, mix: PictureMix): SampleVariant[] {
    return Array.from({ length: total }, (_, index) => {
        const base = NAMES[index % NAMES.length];
        const round = Math.floor(index / NAMES.length);
        return {
            key: `sample-${index}`,
            name: round === 0 ? base : `${base} ${round + 1}`,
            count: index % 11 === 3 ? 3 : index % 4 === 1 ? 2 : 1,
            picture: pictureFor(index, mix),
        };
    });
}

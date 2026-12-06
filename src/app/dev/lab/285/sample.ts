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
    { id: "none", label: "전부 그림 없음(시안)" },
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
    /** 가진 개수. '지금' 그림(글자 칩의 ×2)에만 쓴다 — 도감의 칸은 중복을 보이지 않는다 */
    count: number;
    picture: SamplePicture | null;
    /** 가게 목록에서 내가 가진 종류인가. 없으면 가진 것으로 본다 */
    owned?: boolean;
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

const INK = "#222";

/** 예시 캐릭터 네 가지. 윤곽(silhouette)은 스티커 테두리를 두를 때, 속(detail)은 색을 칠해 그릴 때 쓴다 */
const SHAPES = [
    {
        // 가챠 캡슐
        silhouette: `<circle cx="50" cy="52" r="30"/>`,
        detail: (hue: number) =>
            `<path d="M20 52 A30 30 0 0 1 80 52 Z" fill="hsl(${(hue + 40) % 360} 80% 88%)"/>` +
            `<path d="M20 52 A30 30 0 0 0 80 52 Z" fill="hsl(${hue} 70% 72%)"/>` +
            `<circle cx="50" cy="52" r="30" fill="none"/><line x1="20" y1="52" x2="80" y2="52"/>` +
            `<ellipse cx="38" cy="38" rx="7" ry="4" fill="#fff" stroke="none" transform="rotate(-30 38 38)"/>`,
    },
    {
        // 곰
        silhouette: `<circle cx="50" cy="56" r="27"/><circle cx="29" cy="31" r="10"/><circle cx="71" cy="31" r="10"/>`,
        detail: (hue: number) =>
            `<circle cx="29" cy="31" r="10" fill="hsl(${hue} 55% 76%)"/><circle cx="71" cy="31" r="10" fill="hsl(${hue} 55% 76%)"/>` +
            `<circle cx="50" cy="56" r="27" fill="hsl(${hue} 55% 76%)"/>` +
            `<circle cx="40" cy="52" r="2.6" fill="${INK}" stroke="none"/><circle cx="60" cy="52" r="2.6" fill="${INK}" stroke="none"/>` +
            `<ellipse cx="50" cy="61" rx="5" ry="3.5" fill="#fff"/><circle cx="33" cy="61" r="3.5" fill="#f4a3a3" stroke="none"/><circle cx="67" cy="61" r="3.5" fill="#f4a3a3" stroke="none"/>`,
    },
    {
        // 별
        silhouette: `<polygon points="50,12 61,38 89,40 67,58 74,86 50,70 26,86 33,58 11,40 39,38"/>`,
        detail: (hue: number) =>
            `<polygon points="50,12 61,38 89,40 67,58 74,86 50,70 26,86 33,58 11,40 39,38" fill="hsl(${(hue + 50) % 360} 85% 74%)"/>` +
            `<circle cx="43" cy="50" r="2.4" fill="${INK}" stroke="none"/><circle cx="57" cy="50" r="2.4" fill="${INK}" stroke="none"/>` +
            `<path d="M45 58 Q50 63 55 58" fill="none"/>`,
    },
    {
        // 유령
        silhouette: `<path d="M22 84 V48 A28 28 0 0 1 78 48 V84 L68 76 L59 84 L50 76 L41 84 L32 76 Z"/>`,
        detail: (hue: number) =>
            `<path d="M22 84 V48 A28 28 0 0 1 78 48 V84 L68 76 L59 84 L50 76 L41 84 L32 76 Z" fill="hsl(${hue} 60% 86%)"/>` +
            `<circle cx="41" cy="48" r="3" fill="${INK}" stroke="none"/><circle cx="59" cy="48" r="3" fill="${INK}" stroke="none"/>` +
            `<ellipse cx="50" cy="58" rx="4" ry="3" fill="#fff"/><circle cx="32" cy="57" r="3.5" fill="#f4a3a3" stroke="none"/><circle cx="68" cy="57" r="3.5" fill="#f4a3a3" stroke="none"/>`,
    },
] as const;

const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const detailGroup = (inner: string) =>
    `<g stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;

/** 누끼 스티커 — 배경이 투명하고, 앱의 누끼처럼 먹선과 종이색 테두리를 두른다 */
function stickerPicture(index: number): SamplePicture {
    const hue = (index * 47) % 360;
    const shape = SHAPES[index % SHAPES.length];
    const outline = (color: string, width: number) =>
        `<g fill="${color}" stroke="${color}" stroke-width="${width}" stroke-linejoin="round">${shape.silhouette}</g>`;
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
        outline(INK, 12) +
        outline("#fff", 7) +
        detailGroup(shape.detail(hue)) +
        `</svg>`;
    return { url: svgUrl(svg), sticker: true };
}

/** 사진 — 네모 전체를 채운다. 책상 위에 놓고 찍은 것처럼 그린다 */
function photoPicture(index: number): SamplePicture {
    const hue = (index * 47) % 360;
    const shape = SHAPES[(index + 1) % SHAPES.length];
    const table = (hue + 180) % 360;
    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">` +
        `<rect width="100" height="100" fill="hsl(${table} 28% 88%)"/>` +
        `<rect y="70" width="100" height="30" fill="hsl(${table} 22% 74%)"/>` +
        `<ellipse cx="50" cy="82" rx="26" ry="5" fill="hsl(${table} 22% 60%)"/>` +
        `<g transform="translate(50 50) scale(0.82) translate(-50 -52)">${detailGroup(shape.detail(hue))}</g>` +
        `</svg>`;
    return { url: svgUrl(svg), sticker: false };
}

function pictureFor(index: number, mix: PictureMix): SamplePicture | null {
    // 섞을 때는 셋이 번갈아 나온다
    const kind = mix === "mixed" ? (["sticker", "photo", "none"] as const)[index % 3] : mix;
    if (kind === "sticker") return stickerPicture(index);
    if (kind === "photo") return photoPicture(index);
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

export interface ShopSeries {
    id: string;
    name: string;
    price: number;
    /** 시리즈의 모든 종류(카탈로그의 라인업). 가진 것은 owned */
    variants: SampleVariant[];
}

export interface ShopMachine {
    /** 가게 안의 기기 번호 */
    number: number;
    /** 맨 위 단부터 */
    tiers: ShopSeries[];
}

/** [이름, 값(원), 종류 수, 내가 가진 종류 수] */
const SHOP_SERIES = [
    ["치이카와 마스코트", 3000, 6, 4],
    ["하치와레 키링", 3000, 5, 5],
    ["모몽가 피규어", 5000, 8, 0],
    ["우사기 캡슐 인형", 3000, 4, 2],
    ["쿠리만주 스티커", 2000, 7, 3],
] as const;

/** 가게 목록 시험에 쓰는 기기 세 대. 종류마다 가졌는지(owned)와 그림이 다르다 */
export function sampleShop(mix: PictureMix): ShopMachine[] {
    let counter = 0;
    const series = SHOP_SERIES.map(([name, price, total, owned], seriesIndex): ShopSeries => {
        const variants = Array.from({ length: total }, (_, index): SampleVariant => {
            const have = index < owned;
            const picture = have ? pictureFor(counter, mix) : null;
            counter++;
            return {
                key: `shop-${seriesIndex}-${index}`,
                name: NAMES[(seriesIndex * 3 + index) % NAMES.length],
                count: 1,
                picture,
                owned: have,
            };
        });
        return { id: `shop-series-${seriesIndex}`, name, price, variants };
    });
    return [
        { number: 1, tiers: [series[0], series[1], series[2]] },
        { number: 2, tiers: [series[3], series[4]] },
        { number: 3, tiers: [series[2]] },
    ];
}

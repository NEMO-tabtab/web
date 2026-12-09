/*
 * 지도 핀 시험 자료(#392). 가게 이름과 자리는 모두 지어낸 것이다 — 실제 가게와 관계없다.
 * 지도는 그림이라 좌표를 그림 칸(360×440) 안의 값으로 둔다.
 */

export const STAGE = { width: 360, height: 440 } as const;

export interface Shop {
    id: string;
    name: string;
    x: number;
    y: number;
    /** 가 본 곳 — 거기서 뽑은 기록이 있다 */
    visited: boolean;
    /** 찜한 시리즈가 있는 곳 */
    wish: boolean;
}

export type SceneId = "spread" | "crowded";

export interface Scene {
    id: SceneId;
    label: string;
    note: string;
    shops: readonly Shop[];
}

/** 가게마다 이름 길이가 다르다 — 긴 이름이 어떻게 보이는지도 본다 */
const BASE: readonly Omit<Shop, "x" | "y">[] = [
    { id: "s1", name: "별빛 가챠샵", visited: true, wish: false },
    { id: "s2", name: "뽑기 천국", visited: false, wish: false },
    { id: "s3", name: "캡슐 하우스", visited: false, wish: true },
    { id: "s4", name: "가나다 가챠샵 합정역점", visited: true, wish: true },
    { id: "s5", name: "동글 문구점", visited: false, wish: false },
    { id: "s6", name: "모아 가챠", visited: true, wish: false },
];

const SPREAD_AT = [
    [92, 118],
    [255, 96],
    [204, 205],
    [96, 262],
    [270, 300],
    [166, 366],
] as const;

/** 한 동네에 여섯 곳이 모여 있는 경우 — 글자 중심 핀이 겹치는지 본다 */
const CROWDED_AT = [
    [158, 196],
    [208, 184],
    [182, 226],
    [236, 226],
    [140, 246],
    [200, 262],
] as const;

const place = (at: readonly (readonly [number, number])[]): Shop[] =>
    BASE.map((shop, index) => ({ ...shop, x: at[index][0], y: at[index][1] }));

export const SCENES: readonly Scene[] = [
    { id: "spread", label: "퍼져 있을 때", note: "가게 여섯 곳이 지도에 넓게 흩어져 있어요.", shops: place(SPREAD_AT) },
    {
        id: "crowded",
        label: "붐빌 때",
        note: "한 동네에 가게 여섯 곳이 모여 있어요. 핀이 겹치는지 봐요.",
        shops: place(CROWDED_AT),
    },
];

export const findScene = (id: SceneId): Scene => {
    const found = SCENES.find((scene) => scene.id === id);
    if (!found) throw new Error(`알 수 없는 배치: ${id}`);
    return found;
};

export type ShopState = "visited" | "wish" | "visited-wish" | "unvisited";

export function shopState(shop: Pick<Shop, "visited" | "wish">): ShopState {
    if (shop.visited && shop.wish) return "visited-wish";
    if (shop.visited) return "visited";
    if (shop.wish) return "wish";
    return "unvisited";
}

export const STATE_LABEL: Record<ShopState, string> = {
    visited: "가 본 곳",
    wish: "찜한 시리즈가 있는 곳",
    "visited-wish": "가 본 곳 + 찜한 시리즈",
    unvisited: "안 가 본 곳",
};

/** 가게들의 한가운데 — 확대할 때 화면 가운데에 두는 자리 */
export function centroid(shops: readonly Pick<Shop, "x" | "y">[]): { x: number; y: number } {
    if (shops.length === 0) return { x: STAGE.width / 2, y: STAGE.height / 2 };
    const sum = shops.reduce((acc, shop) => ({ x: acc.x + shop.x, y: acc.y + shop.y }), { x: 0, y: 0 });
    return { x: sum.x / shops.length, y: sum.y / shops.length };
}

export const ZOOMS = [
    { id: 1, label: "멀리" },
    { id: 2, label: "보통" },
    { id: 3, label: "가까이" },
] as const;
export type Zoom = (typeof ZOOMS)[number]["id"];

/** 그림 칸의 점을 화면 칸(백분율)으로. `focus` 가 화면 가운데에 오고 `zoom` 만큼 벌어진다 */
export function toStagePercent(
    point: { x: number; y: number },
    focus: { x: number; y: number },
    zoom: number,
): { left: number; top: number } {
    return {
        left: 50 + ((zoom * (point.x - focus.x)) / STAGE.width) * 100,
        top: 50 + ((zoom * (point.y - focus.y)) / STAGE.height) * 100,
    };
}

/** 화면 칸 안(여백 조금 포함)에 있는가 */
export const isInView = (pos: { left: number; top: number }, margin = 4): boolean =>
    pos.left >= -margin && pos.left <= 100 + margin && pos.top >= -margin && pos.top <= 100 + margin;

export type NameMode = "always" | "tap" | "zoom";

export const NAME_MODES: readonly { id: NameMode; label: string }[] = [
    { id: "always", label: "항상" },
    { id: "tap", label: "눌렀을 때만" },
    { id: "zoom", label: "확대했을 때만" },
];

/** 이름이 보이기 시작하는 확대 단계 */
export const ZOOM_NAME_AT: Zoom = 2;

/** 눌러서 고른 가게는 어느 방식이든 이름이 보인다 */
export function nameVisible(mode: NameMode, zoom: Zoom, selected: boolean): boolean {
    if (selected) return true;
    if (mode === "always") return true;
    if (mode === "zoom") return zoom >= ZOOM_NAME_AT;
    return false;
}

/** 점 → 얼굴 핀: 확대 단계에 따라 모양이 바뀐다 */
export type Detail = "dot" | "face" | "face-name";
export function detailAt(zoom: Zoom): Detail {
    return zoom === 1 ? "dot" : zoom === 2 ? "face" : "face-name";
}

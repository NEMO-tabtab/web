"use client";

import { Icon } from "@/components/common";
import { NemoSymbol } from "@/components/nemo/Nemo";
import { NemoCapsule } from "@/components/nemo/NemoCapsule";
import { cn } from "@/lib/cn";
import { markerHtml } from "@/lib/map/naver";
import type { CapsuleExpressionId } from "@/lib/nemo/capsule";
import type { ExpressionId } from "@/lib/nemo/expressions";

import { detailAt, shopState, type Detail, type Shop, type ShopState, type Zoom } from "./data";

export type PinKind = "now" | "face" | "capsule" | "lod";

export const PIN_KINDS: readonly { id: PinKind; label: string; note: string }[] = [
    { id: "now", label: "지금", note: "가게 이름을 알약에 적어 보여 줘요. 가 본 곳과 아닌 곳이 구분되지 않아요." },
    {
        id: "face",
        label: "네모 얼굴",
        note: "네모의 얼굴이 든 핀이에요. 표정과 틀로 상태를 나눠요: 가 본 곳은 웃고 도장이 찍혀요, 안 가 본 곳은 점선에 무덤덤해요, 찜한 시리즈가 있으면 볼터치 색에 반짝여요.",
    },
    {
        id: "capsule",
        label: "동글 캡슐",
        note: "캡슐 친구 동글이 핀이에요. 가 본 곳은 뚜껑이 열려 있고, 안 가 본 곳은 쿨쿨 자고, 찜한 시리즈가 있으면 뚜껑이 들썩여요.",
    },
    {
        id: "lod",
        label: "점 → 얼굴",
        note: "멀리서는 작은 점, 보통에서는 네모 얼굴, 가까이에서는 얼굴과 이름이에요. 확대 단계를 바꿔 보세요.",
    },
];

const FACE_EXPRESSION: Record<ShopState, ExpressionId> = {
    visited: "happy",
    "visited-wish": "excited",
    wish: "excited",
    unvisited: "base",
};

const CAPSULE_EXPRESSION: Record<ShopState, CapsuleExpressionId> = {
    visited: "pop",
    "visited-wish": "bounce",
    wish: "bounce",
    unvisited: "sleep",
};

/** 핀이 가리키는 점에 맞추는 이동 — 핀의 어느 자리가 지도의 그 점에 놓이는가 */
export function anchorOf(kind: PinKind, detail: Detail): string {
    if (kind === "now") return "translate(-12px, -36px)";
    if (kind === "lod" && detail === "dot") return "translate(-50%, -50%)";
    if (kind === "lod" && detail === "face") return "translate(-50%, -50%)";
    if (kind === "capsule") return "translate(-50%, -100%)";
    // 얼굴 핀: 말풍선 꼬리 끝이 그 점이다
    return "translate(-50%, calc(-100% - 6px))";
}

function Stamp() {
    return (
        <span
            aria-hidden="true"
            className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-[11px] text-paper"
        >
            <Icon name="check" strokeWidth={3.2} />
        </span>
    );
}

function NameLabel({ name }: { name: string }) {
    return (
        <span className="sticker pointer-events-none absolute left-1/2 top-full mt-2 max-w-[150px] -translate-x-1/2 truncate whitespace-nowrap rounded-full bg-paper px-2.5 py-0.5 text-[11px] font-bold text-ink">
            {name}
        </span>
    );
}

/** 네모 얼굴 핀 — 말풍선 모양. `compact` 면 꼬리 없이 작게(점 → 얼굴의 보통 단계) */
function FacePin({
    shop,
    selected,
    nameOn,
    compact = false,
}: {
    shop: Shop;
    selected: boolean;
    nameOn: boolean;
    compact?: boolean;
}) {
    const state = shopState(shop);
    const wish = state === "wish" || state === "visited-wish";
    const unvisited = state === "unvisited";
    return (
        <span className="relative block">
            <span
                className={cn(
                    "sticker relative flex items-center justify-center rounded-nemo",
                    compact ? "h-8 w-8" : "h-9 w-9",
                    wish ? "bg-cheek" : unvisited ? "bg-cream" : "bg-paper",
                    unvisited && "opacity-90",
                    selected && "outline outline-3 outline-offset-2 outline-ink",
                )}
                style={unvisited ? { borderStyle: "dashed" } : undefined}
            >
                <NemoSymbol expression={FACE_EXPRESSION[state]} size={compact ? 22 : 26} />
                {(state === "visited" || state === "visited-wish") && <Stamp />}
            </span>
            {!compact && (
                <span
                    aria-hidden="true"
                    className={cn(
                        "absolute -bottom-[6px] left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-ink",
                        wish ? "bg-cheek" : unvisited ? "bg-cream" : "bg-paper",
                    )}
                    style={{ zIndex: -1 }}
                />
            )}
            {nameOn && <NameLabel name={shop.name} />}
        </span>
    );
}

/** 동글 캡슐 핀 — 캡슐이 땅에 앉아 있다. 지도의 선과 섞이지 않게 뒤에 둥근 바탕을 깐다 */
function CapsulePin({ shop, selected, nameOn }: { shop: Shop; selected: boolean; nameOn: boolean }) {
    const state = shopState(shop);
    const wish = state === "wish" || state === "visited-wish";
    return (
        <span className="relative flex flex-col items-center">
            <span
                aria-hidden="true"
                className={cn(
                    "absolute left-1/2 top-[11px] h-[30px] w-[30px] -translate-x-1/2 rounded-full",
                    wish ? "bg-cheek" : "bg-paper",
                    selected && "outline outline-3 outline-offset-1 outline-ink",
                )}
            />
            <span className="relative">
                <NemoCapsule size={40} expression={CAPSULE_EXPRESSION[state]} />
                {(state === "visited" || state === "visited-wish") && <Stamp />}
            </span>
            <span aria-hidden="true" className="-mt-2.5 h-1.5 w-6 rounded-full bg-ink/25" />
            {nameOn && <NameLabel name={shop.name} />}
        </span>
    );
}

/** 멀리서 보이는 점 — 상태를 채움과 테두리로만 나눈다. 눌러서 고르면 이름이 붙는다 */
function DotPin({ shop, selected, nameOn }: { shop: Shop; selected: boolean; nameOn: boolean }) {
    const state = shopState(shop);
    const wish = state === "wish" || state === "visited-wish";
    const visited = state === "visited" || state === "visited-wish";
    return (
        <span className="relative block">
            <span
                aria-hidden="true"
                className={cn(
                    "block h-4 w-4 rounded-full border-2 border-ink",
                    wish ? "bg-cheek" : visited ? "bg-ink" : "bg-paper",
                    state === "unvisited" && "border-dashed",
                    selected && "outline outline-3 outline-offset-2 outline-ink",
                )}
            >
                {state === "visited-wish" && <span className="m-auto mt-[3px] block h-1.5 w-1.5 rounded-full bg-ink" />}
            </span>
            {nameOn && <NameLabel name={shop.name} />}
        </span>
    );
}

export function NowPin({ name }: { name: string }) {
    return <span dangerouslySetInnerHTML={{ __html: markerHtml(name) }} />;
}

export function PinVisual({
    kind,
    shop,
    zoom,
    nameOn,
    selected,
}: {
    kind: PinKind;
    shop: Shop;
    zoom: Zoom;
    nameOn: boolean;
    selected: boolean;
}) {
    if (kind === "now") return <NowPin name={shop.name} />;
    if (kind === "face") return <FacePin shop={shop} selected={selected} nameOn={nameOn} />;
    if (kind === "capsule") return <CapsulePin shop={shop} selected={selected} nameOn={nameOn} />;
    const detail = detailAt(zoom);
    // 점 → 얼굴: 이름은 가까이에서 늘 보이고, 멀리서는 눌러 고른 가게에만 붙는다
    if (detail === "dot") return <DotPin shop={shop} selected={selected} nameOn={selected} />;
    if (detail === "face") return <FacePin shop={shop} selected={selected} nameOn={selected} compact />;
    return <FacePin shop={shop} selected={selected} nameOn />;
}

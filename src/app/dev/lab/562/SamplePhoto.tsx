import { cn } from "@/lib/cn";

import { findSample, type SampleKind } from "./samples";

/*
 * 견본 사진 그림(#562). 물건 모양만 먹선으로 그린다 — 캐릭터는 그리지 않는다(U8).
 * 키링 세 개짜리는 물건마다 자리가 있어, 나눠 담은 한 조각(`part`)만 확대해 보이거나 번호 상자(`showParts`)를 얹을 수 있다.
 */

/** 키링 세 개짜리 사진에서 물건마다의 자리(그림 좌표 0~100). 나누기 창의 번호 상자다 */
export const PART_BOXES = [
    { part: 1, x: 5, y: 13, w: 30, h: 50 },
    { part: 2, x: 35, y: 13, w: 30, h: 50 },
    { part: 3, x: 65, y: 13, w: 30, h: 50 },
] as const;

/** 나눠 담은 한 조각을 보일 때의 정사각 자리 — 옆 키링이 비치지 않게 물건 하나만 담는다 */
const partCrop = (part: number) => {
    const box = PART_BOXES.find((each) => each.part === part);
    if (!box) return "0 0 100 100";
    const center = box.x + box.w / 2;
    return `${center - 19} 19 38 38`;
};

function starPath(cx: number, cy: number, outer: number, inner: number): string {
    const points: string[] = [];
    for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? outer : inner;
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        points.push(`${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`);
    }
    return `M${points.join("L")}Z`;
}

function heartPath(cx: number, cy: number, size: number): string {
    const s = size;
    return `M${cx},${cy + s * 0.9} C${cx - s * 1.4},${cy} ${cx - s * 0.7},${cy - s} ${cx},${cy - s * 0.35} C${cx + s * 0.7},${cy - s} ${cx + s * 1.4},${cy} ${cx},${cy + s * 0.9}Z`;
}

/** 고리·줄·장식이 달린 키링 하나. (cx, top)이 고리의 위치다 */
function Keyring({
    cx,
    top,
    scale = 1,
    charm,
}: {
    cx: number;
    top: number;
    scale?: number;
    charm: "star" | "heart" | "dot";
}) {
    const ring = 6 * scale;
    const chainEnd = top + ring + 10 * scale;
    const w = 24 * scale;
    const h = 30 * scale;
    const charmTop = chainEnd;
    const charmCy = charmTop + h / 2;
    return (
        <g className="stroke-ink" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <circle cx={cx} cy={top + ring} r={ring} fill="none" />
            <line x1={cx} y1={top + ring * 2} x2={cx} y2={chainEnd} strokeDasharray="2 2.5" />
            <rect x={cx - w / 2} y={charmTop} width={w} height={h} rx={6 * scale} className="fill-paper" />
            {charm === "star" && <path d={starPath(cx, charmCy, 8 * scale, 3.6 * scale)} className="fill-cheek" />}
            {charm === "heart" && <path d={heartPath(cx, charmCy, 7 * scale)} className="fill-cheek" />}
            {charm === "dot" && <circle cx={cx} cy={charmCy} r={6.5 * scale} className="fill-cheek" />}
        </g>
    );
}

function Drawing({ kind }: { kind: SampleKind }) {
    switch (kind) {
        case "keyrings3":
            return (
                <>
                    <Keyring cx={20} top={20} scale={0.8} charm="star" />
                    <Keyring cx={50} top={20} scale={0.8} charm="heart" />
                    <Keyring cx={80} top={20} scale={0.8} charm="dot" />
                </>
            );
        case "keyring":
            return <Keyring cx={50} top={14} scale={1.3} charm="star" />;
        case "capsule":
            return (
                <g className="stroke-ink" strokeWidth={2.5} strokeLinejoin="round">
                    <path d="M22,52 A28,28 0 0 1 78,52 Z" className="fill-cheek" />
                    <path d="M22,52 A28,28 0 0 0 78,52 Z" className="fill-paper" />
                    <line x1={20} y1={52} x2={80} y2={52} />
                    <path d="M36,36 Q42,30 50,30" fill="none" strokeLinecap="round" className="stroke-paper" />
                </g>
            );
        case "stand":
            return (
                <g className="stroke-ink" strokeWidth={2.5} strokeLinejoin="round">
                    <rect x={30} y={14} width={40} height={58} rx={4} className="fill-paper" />
                    <path d={heartPath(50, 42, 11)} className="fill-cheek" />
                    <rect x={40} y={72} width={20} height={6} className="fill-paper" />
                    <ellipse cx={50} cy={82} rx={24} ry={6} className="fill-paper" />
                </g>
            );
        case "badge":
            return (
                <g className="stroke-ink" strokeWidth={2.5}>
                    <circle cx={50} cy={50} r={30} className="fill-paper" />
                    <circle cx={50} cy={50} r={22} fill="none" strokeDasharray="3 3" />
                    <path d={starPath(50, 51, 14, 6)} className="fill-cheek" strokeLinejoin="round" />
                </g>
            );
        case "postcard":
            return (
                <g className="stroke-ink" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round">
                    <rect x={14} y={24} width={72} height={52} rx={3} className="fill-paper" />
                    <path d="M18,68 L36,46 L48,58 L60,42 L82,68" fill="none" />
                    <circle cx={70} cy={36} r={5} className="fill-cheek" />
                </g>
            );
    }
}

export interface SamplePhotoProps {
    kind: SampleKind;
    /** 나눠 담은 조각 — 그 물건 자리만 확대해 보인다 */
    part?: number;
    /** 물건마다 번호 상자를 얹는다(나누기 창) */
    showParts?: boolean;
    /** 번호 상자 가운데 고른 것 */
    chosen?: readonly number[];
    className?: string;
}

/** 견본 사진 한 장. 그림 자체는 장식이라 이름은 `aria-label`로 붙인다 */
export function SamplePhoto({ kind, part, showParts = false, chosen = [], className }: SamplePhotoProps) {
    const viewBox = part !== undefined ? partCrop(part) : "0 0 100 100";
    const label = part !== undefined ? `${findSample(kind).label}의 ${part}번 물건` : findSample(kind).label;

    return (
        <svg
            viewBox={viewBox}
            role="img"
            aria-label={label}
            preserveAspectRatio="xMidYMid meet"
            className={cn("block size-full bg-cream", className)}
        >
            <rect x={0} y={0} width={100} height={100} className="fill-cream" />
            <path d="M0,88 L100,80" className="stroke-line" strokeWidth={1.5} fill="none" />
            <Drawing kind={kind} />
            {showParts &&
                PART_BOXES.map((each) => {
                    const on = chosen.includes(each.part);
                    return (
                        <g key={each.part}>
                            <rect
                                x={each.x + 1.5}
                                y={each.y}
                                width={each.w - 3}
                                height={each.h}
                                rx={4}
                                fill="none"
                                className="stroke-ink"
                                strokeWidth={on ? 2.5 : 1.5}
                                strokeDasharray={on ? undefined : "4 3"}
                            />
                            <circle
                                cx={each.x + 7}
                                cy={each.y + 6}
                                r={5}
                                className={on ? "fill-ink" : "fill-paper stroke-ink"}
                                strokeWidth={1.5}
                            />
                            <text
                                x={each.x + 7}
                                y={each.y + 8.2}
                                textAnchor="middle"
                                fontSize={6.5}
                                fontWeight={700}
                                className={on ? "fill-paper" : "fill-ink"}
                            >
                                {each.part}
                            </text>
                        </g>
                    );
                })}
        </svg>
    );
}

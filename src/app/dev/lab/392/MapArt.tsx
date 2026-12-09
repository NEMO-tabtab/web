import { STAGE } from "./data";

/*
 * 시험용 지도 그림(#392). 실제 지도(네이버)는 키와 인터넷이 있어야 해서, 같은 자리에 정적인 그림을 깐다.
 * "지금(흑백)"은 지금 앱이 쓰는 흑백 지도 스타일을 흉내 낸 그림(흰 바탕에 먹선 길, 짙은 강)이고, "회색"은 대비를 낮춘 안이다.
 * 실제 지도와 모양이 같지 않다 — 핀이 지도 위에서 어떻게 보이는지만 보는 용도다.
 * 그림의 색은 화면 색 토큰이 아니라 이 그림 안에서만 쓰는 값이다.
 */

export type MapTone = "bw" | "gray";

export const MAP_TONES: readonly { id: MapTone; label: string; note: string }[] = [
    { id: "bw", label: "지금(흑백)", note: "흰 바탕에 먹선 길과 짙은 강. 선이 또렷해서 핀과 겹치면 복잡해 보여요." },
    { id: "gray", label: "회색", note: "바탕과 길을 회색으로 낮춰서, 핀이 먼저 눈에 띄어요." },
];

const PALETTE = {
    bw: {
        land: "#ffffff",
        block: "#f3f3f1",
        blockLine: "none",
        roadCase: "#1c1b19",
        road: "#ffffff",
        water: "#33312e",
        park: "#dedcd7",
    },
    gray: {
        land: "#e8e7e3",
        block: "#dcdbd6",
        blockLine: "none",
        roadCase: "none",
        road: "#f5f4f1",
        water: "#cbc9c4",
        park: "#d3d2cc",
    },
} as const;

const COLS = 6;
const ROWS = 7;

export function MapArt({ tone }: { tone: MapTone }) {
    const c = PALETTE[tone];
    const casing = tone === "bw";
    const blocks: { key: string; x: number; y: number }[] = [];
    for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
            blocks.push({ key: `${row}-${col}`, x: 12 + col * 58, y: 12 + row * 62 });
        }
    }
    const roads = [
        "M-10 92 L370 128",
        "M-10 262 L370 246",
        "M118 -10 L152 450",
        "M250 -10 L232 450",
        "M-10 436 L370 52",
    ];

    return (
        <svg
            aria-hidden="true"
            viewBox={`0 0 ${STAGE.width} ${STAGE.height}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
        >
            <rect width={STAGE.width} height={STAGE.height} fill={c.land} />
            {blocks.map((block) => (
                <rect
                    key={block.key}
                    x={block.x}
                    y={block.y}
                    width={48}
                    height={52}
                    rx={4}
                    fill={c.block}
                    stroke={c.blockLine}
                    strokeWidth={1}
                />
            ))}
            <rect x={22} y={150} width={78} height={52} rx={8} fill={c.park} />
            {casing &&
                roads.map((d) => (
                    <path
                        key={`case-${d}`}
                        d={d}
                        stroke={c.roadCase}
                        strokeWidth={11.5}
                        fill="none"
                        strokeLinecap="round"
                    />
                ))}
            {roads.map((d) => (
                <path key={d} d={d} stroke={c.road} strokeWidth={casing ? 9.5 : 11} fill="none" strokeLinecap="round" />
            ))}
            <path
                d="M-10 335 C70 300 120 372 205 345 S330 310 370 330 L370 376 C330 356 250 396 200 392 S70 356 -10 384 Z"
                fill={c.water}
            />
        </svg>
    );
}

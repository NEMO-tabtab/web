import { cn } from "@/lib/cn";

import type { KeyringPlate } from "./items";
import { labelFontSize, labelLines } from "./keyringText";

const PLATE_TOP = 30;

/** 판의 바깥선. 위쪽 가운데에 고리를 거는 구멍이 있다 */
function Plate({ plate }: { plate: KeyringPlate }) {
    const common = { className: "keyring-plate" } as const;
    if (plate === "circle") return <circle cx="50" cy="62" r="29" {...common} />;
    if (plate === "shield")
        return <path d="M23 34 Q23 30 27 30 H73 Q77 30 77 34 V62 Q77 80 50 92 Q23 80 23 62 Z" {...common} />;
    return <rect x="22" y="30" width="56" height="62" rx="12" {...common} />;
}

/**
 * 시·도 이름 키링 그림(#505) — 먹선과 종이색 한 벌이다. 손떨림은 루트 레이아웃의 #rough-line-sm 필터가 낸다.
 * 판의 모양은 시·도의 종류를 따르고(특별시·광역시 / 특별자치시 / 도), 글은 짧은 이름이다.
 */
export function KeyringArt({
    short,
    plate,
    size,
    title,
    className,
}: {
    short: string;
    plate: KeyringPlate;
    size: number;
    /** 주면 화면 낭독기가 읽는다. 없으면 장식으로 숨긴다 */
    title?: string;
    className?: string;
}) {
    const lines = labelLines(short);
    const fontSize = labelFontSize(lines);
    const gap = fontSize * 1.08;
    // 두 줄이면 첫 줄이 구멍에 닿지 않게 조금 내린다
    const middle = 62 + (plate === "shield" ? -3 : 0) + (lines.length === 2 ? 5 : 0);
    const firstY = middle - ((lines.length - 1) * gap) / 2;
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 100 100"
            role={title ? "img" : undefined}
            aria-hidden={title ? undefined : true}
            aria-label={title}
            className={cn("overflow-visible", className)}
        >
            <style>{`
                .keyring-ink { stroke: var(--color-ink); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
                .keyring-plate { fill: var(--color-cream); stroke: var(--color-ink); stroke-width: 3; stroke-linejoin: round; }
                .keyring-hole { fill: var(--color-paper); stroke: var(--color-ink); stroke-width: 2.4; }
                .keyring-text { fill: var(--color-ink); }
            `}</style>
            <g filter="url(#rough-line-sm)">
                {/* 고리 — 판 뒤에서 구멍으로 이어진다 */}
                <ellipse cx="50" cy="25" rx="9" ry="15" fill="none" className="keyring-ink" />
                <Plate plate={plate} />
                <circle cx="50" cy={PLATE_TOP + 10} r="3.6" className="keyring-hole" />
                {lines.map((line, index) => (
                    <text
                        key={line}
                        x="50"
                        y={firstY + gap * index + fontSize * 0.36}
                        textAnchor="middle"
                        fontSize={fontSize}
                        className="keyring-text font-display"
                    >
                        {line}
                    </text>
                ))}
            </g>
        </svg>
    );
}

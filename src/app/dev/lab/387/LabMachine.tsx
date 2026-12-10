"use client";

import { useMemo, type CSSProperties } from "react";

import { StrokePaths } from "@/components/nemo/NemoSvg";
import { composeMachinePull } from "@/lib/machine/compose";
import type { MachineModelId } from "@/lib/machine/models";
import type { Stroke } from "@/lib/nemo/types";

import { readTranslate } from "./machineMath";

/** 시험 화면에 세우는 기계 — 앱의 정면 그림 중 한 단짜리. 작은 자리에서도 손잡이가 크게 보인다 */
const MODEL: MachineModelId = "half-1";

export interface LabMachineProps {
    /** 기계의 키(px) */
    size: number;
    /** 동전이 손잡이 틈으로 들어가는 모습을 함께 그린다 */
    coin?: boolean;
}

interface LayerProps {
    strokes: readonly Stroke[];
    viewBox: string;
    width: number;
    height: number;
    filter: string;
    /** 층의 자리(캡슐이 나오는 곳) */
    transform?: string;
}

/**
 * 한 층을 SVG 하나로 그린다. 앱의 `GachaPull`(#244)은 기계 전체를 한 SVG 에 그리고 안의 조각을 움직여서
 * 손떨림 필터(#rough-line-sm)가 움직이는 동안 장면마다 다시 계산될 수 있다. 여기서는 층마다 SVG 를 따로 두고
 * 움직임을 SVG 밖의 상자(transform)에 걸어서, 필터는 한 번만 그리고 그려진 그림을 옮기고 돌린다.
 */
function Layer({ strokes, viewBox, width, height, filter, transform }: LayerProps) {
    return (
        <svg
            width={width}
            height={height}
            viewBox={viewBox}
            aria-hidden="true"
            // 필터의 변위가 획을 캔버스 밖으로 밀어낸다 — 없으면 테두리가 잘린다
            className="absolute left-0 top-0 overflow-visible"
        >
            <g filter={`url(#${filter})`} strokeLinecap="round" strokeLinejoin="round">
                <g transform={transform}>
                    <StrokePaths strokes={strokes} />
                </g>
            </g>
        </svg>
    );
}

/**
 * 저장하는 순간의 움직임(#387)에 쓰는 가챠 기계. 그림과 캡슐이 갈 길은 앱의 `GachaPull`(#244)과 같은 부품
 * (`composeMachinePull`)에서 가져오고, 움직임만 이 시험 화면의 것으로 바꾼다 — 저장 순간에는 1초 안에 끝나야 해서
 * 앱의 움직임(1.7초)을 그대로 쓸 수 없다. 움직임은 gachaStyles 의 `lab387-m-*` 이다.
 * 부품이 그림의 칸으로 준 길이(캡슐이 갈 길, 도는 중심)는 여기서 px 로 바꿔 쓴다(1칸 = size ÷ unit px).
 */
export default function LabMachine({ size, coin = false }: LabMachineProps) {
    // 그림을 짜는 일이 가볍지 않아 크기가 같으면 다시 짜지 않는다
    const pull = useMemo(() => composeMachinePull(MODEL, { size }), [size]);
    const { drawing, handleLayer, capsuleLayer, travel, roll, hop, pivot, foot } = pull;
    const { box, unit, layers } = drawing;
    const scale = size / unit;

    const width = box.width * scale;
    const height = box.height * scale;
    const viewBox = `${box.x} ${box.y} ${box.width} ${box.height}`;
    // 그림의 칸 → 이 상자 안의 px
    const at = (point: { x: number; y: number }) => ({ x: (point.x - box.x) * scale, y: (point.y - box.y) * scale });
    const origin = (point: { x: number; y: number }) => {
        const px = at(point);
        return `${px.x}px ${px.y}px`;
    };

    const capsule = layers[capsuleLayer];
    const exit = readTranslate(capsule.transform);
    const capsuleRadius = roll / 1.4; // 부품이 `roll = 반지름 × 1.4` 로 준다
    const coinRadius = capsuleRadius * scale;
    const dial = at(pivot);

    const common = { viewBox, width, height, filter: drawing.filter };
    const path = {
        // 캡슐이 나오는 곳에서 바닥까지, 바닥에서 한 번 튀는 높이, 굴러가는 길이 — 모두 px
        "--gacha-dx": `${travel.x * scale}px`,
        "--gacha-dy": `${travel.y * scale}px`,
        "--gacha-roll": `${roll * scale}px`,
        "--gacha-hop": `${hop * scale}px`,
        transformOrigin: origin(exit),
    } as CSSProperties;

    return (
        <div className="relative" style={{ width, height }}>
            {/* 기계 몸통 — 손잡이가 돌 때마다 살짝 기운다. 손잡이는 그 안에서 돈다 */}
            <div className="lab387-m-shake absolute inset-0" style={{ transformOrigin: origin(foot) }}>
                {layers.map((layer, index) =>
                    index === capsuleLayer ? null : index === handleLayer ? (
                        <div
                            key={index}
                            className="lab387-m-handle absolute inset-0"
                            style={{ transformOrigin: origin(pivot) }}
                        >
                            <Layer strokes={layer.strokes} {...common} />
                        </div>
                    ) : (
                        <Layer key={index} strokes={layer.strokes} {...common} />
                    ),
                )}
            </div>
            {coin && (
                // 동전은 오른쪽 위에서 날아와 손잡이 가운데 틈에 옆으로 서며 들어간다
                <div
                    className="lab387-m-coin absolute"
                    style={{
                        left: dial.x - coinRadius,
                        top: dial.y - coinRadius,
                        width: coinRadius * 2,
                        height: coinRadius * 2,
                    }}
                >
                    <svg width={coinRadius * 2} height={coinRadius * 2} viewBox="-10 -10 20 20" aria-hidden="true">
                        <g filter={`url(#${drawing.filter})`}>
                            <circle r="8.4" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2.4" />
                            <circle r="4.4" fill="none" stroke="var(--color-ink)" strokeWidth="1.3" />
                        </g>
                    </svg>
                </div>
            )}
            {/* 캡슐 — 나오는 곳에서 솟아 바닥에 닿고 한 번 튀어 굴러간다. 기계의 기울기와 따로 움직인다 */}
            <div className="lab387-m-capsule absolute inset-0" style={path}>
                <Layer strokes={capsule.strokes} transform={capsule.transform} {...common} />
            </div>
        </div>
    );
}

import React from "react";

import { NemoSvg } from "@/components/nemo/NemoSvg";
import { composeNemo, composeSymbol, type NemoView } from "@/lib/nemo/compose";
import type { ExpressionId } from "@/lib/nemo/expressions";
import type { PoseId } from "@/lib/nemo/poses";
import type { NemoTone } from "@/lib/nemo/tone";

export interface NemoProps {
    /**
     * 표정. 목록과 쓰는 순간은 src/lib/nemo/expressions.ts, 그림은 /design-system/character/expressions.
     * 주지 않으면 자세에 딸린 표정이다.
     */
    expression?: ExpressionId;
    /** 자세. 목록과 쓰는 순간은 src/lib/nemo/poses.ts, 그림은 /design-system/character/poses */
    pose?: PoseId;
    /**
     * 보기. 화면에는 정면(기본)을 쓴다. 입체("solid")는 윗면과 옆면이 보이는 큰 그림용이고
     * 160px 이상에서만 그려진다 — 그보다 작으면 정면으로 그린다.
     */
    view?: NemoView;
    /**
     * 캐릭터의 크기(px) — 서 있는 네모가 이 크기의 정사각에 들어간다.
     * 소품을 든 자세와 입체 보기는 그림이 그보다 넓거나 높을 수 있다.
     */
    size?: number;
    /**
     * 주면 화면 낭독기가 읽는다. 없으면 장식으로 숨긴다 —
     * 상황은 캐릭터가 아니라 옆의 문장이 전해야 한다(docs/design-system.md U8).
     */
    title?: string;
    className?: string;
}

/**
 * 네모 — 전신. 64px 이하에서는 소품과 표시(땀방울·물음표 등)를 빼고, 40px 이하에서는 작은 필터를 쓴다.
 * 그보다 좁은 자리(24~32px)에는 `NemoSymbol` 을 쓴다.
 */
export function Nemo({ expression, pose = "stand", view = "front", size = 120, title, className }: NemoProps) {
    return (
        <NemoSvg
            drawing={composeNemo({ expression, pose, view, size })}
            size={size}
            title={title}
            className={className}
        />
    );
}

/**
 * 네모 심볼 — 팔다리를 덜어 낸 얼굴. 24px 밑으로는 눈·입이 뭉개진다.
 * `tone="ink"` 는 같은 그림을 먹 바탕에 흰 선으로 칠한다(그림은 그대로이고 색만 바뀐다).
 */
export function NemoSymbol({
    expression = "base",
    size = 40,
    tone,
    title,
    className,
}: Omit<NemoProps, "pose" | "view"> & { tone?: NemoTone }) {
    return (
        <NemoSvg drawing={composeSymbol({ expression })} size={size} tone={tone} title={title} className={className} />
    );
}

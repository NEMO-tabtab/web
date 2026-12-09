"use client";

import { useState } from "react";

import { Text } from "@/components/common";
import { isUsableLasso, lassoMask, type Point } from "@/lib/cutout/lasso";
import type { Mask } from "@/lib/cutout/mask";

import { LassoSurface } from "./LassoSurface";

interface DrawModeProps {
    source: HTMLCanvasElement;
    /** 지금 저장돼 있는 모양 — 아직 그리지 않았으면 이것을 먹색으로 덮어 보여 준다 */
    stored: Mask | null;
    /** 방금 그린 모양(아직 저장하지 않음) */
    candidate: Mask | null;
    onCandidate: (mask: Mask | null) => void;
}

/** 그려서 오리기(#263) — 사진 위에 물건 둘레를 손가락으로 한 바퀴 그리면 그 모양으로 오린다. 모델이 필요 없다 */
export function DrawMode({ source, stored, candidate, onCandidate }: DrawModeProps) {
    const [notice, setNotice] = useState<string | null>(null);

    const onLasso = (points: Point[]) => {
        if (!isUsableLasso(points)) {
            setNotice("조금 더 크게, 물건 둘레를 한 바퀴 그려 주세요.");
            return;
        }
        onCandidate(lassoMask(points, source.width, source.height));
        setNotice(null);
    };

    return (
        <div className="space-y-2">
            <LassoSurface
                source={source}
                mask={candidate ?? stored}
                onLasso={onLasso}
                label="고칠 사진. 물건으로 본 곳은 먹색으로 덮여요."
            />
            {notice && (
                <Text size="xs" tone="muted" role="status" className="break-keep">
                    {notice}
                </Text>
            )}
        </div>
    );
}

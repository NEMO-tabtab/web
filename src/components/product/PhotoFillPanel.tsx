"use client";

import { useEffect, useState } from "react";

import { Button, Text } from "@/components/common";
import { useAiAccess } from "@/lib/ai/useAiAccess";
import { FIRST_DOWNLOAD_BYTES, isCutterReady } from "@/lib/cutout/engine";

import { AiLoginNotice } from "./AiLoginNotice";

/** 휴대폰 저장 공간 표시와 같은 단위(MiB)로 — 결정 기록 0010 의 "약 19MB" 와 같은 값이다 */
const FIRST_DOWNLOAD_MB = Math.round(FIRST_DOWNLOAD_BYTES / 1024 / 1024);

export interface PhotoFillPanelProps {
    /** 버튼에 적는 말 — "사진으로 칸 채우기" */
    label: string;
    /** 물어보는 동안 버튼에 적는 말 */
    busyLabel?: string;
    busy: boolean;
    disabled?: boolean;
    onAsk: () => void;
    /** 물어본 결과 — 무엇을 채웠는지, 왜 못 채웠는지 */
    message?: string | null;
    /** 물어볼 사진을 이미 오려 두었는가. 그러면 오리는 도구를 받을 일이 없다 */
    alreadyCut?: boolean;
    /** 로그인하지 않았을 때 버튼 대신 적는 말 — 무엇을 채워 주는지 */
    loginNotice?: string;
}

/**
 * 등록 화면의 "사진으로 칸 채우기"(#279). 버튼, 결과 한 줄, 그리고 누르면 무엇이 어디로 가는지를 함께 둔다 —
 * 밖으로 보내는 버튼 옆에는 그 설명이 늘 붙어 있어야 한다(결정 기록 0011).
 * AI 는 로그인한 사람만 쓴다(#324) — 로그인하지 않았으면 버튼 대신 로그인 안내를 보여 준다.
 */
export function PhotoFillPanel({
    label,
    busyLabel = "물어보는 중…",
    busy,
    disabled = false,
    onAsk,
    message,
    alreadyCut = false,
    loginNotice = "로그인하면 AI가 사진을 보고 칸을 채워 줘요.",
}: PhotoFillPanelProps) {
    // 오리는 도구를 받은 적이 없으면 누를 때 받는다 — 모바일 데이터로 모르는 사이에 받지 않게 미리 적는다.
    // 물어보고 나면 받았을 수 있으니 다시 본다
    const [cutterReady, setCutterReady] = useState(true);
    useEffect(() => {
        if (busy) return;
        let alive = true;
        void isCutterReady().then((ready) => {
            if (alive) setCutterReady(ready);
        });
        return () => {
            alive = false;
        };
    }, [busy]);
    const aiAccess = useAiAccess();

    if (!aiAccess) {
        return (
            <div className="rounded-nemo border border-line px-3 py-3">
                <AiLoginNotice>{loginNotice}</AiLoginNotice>
            </div>
        );
    }

    return (
        <div className="space-y-2 rounded-nemo border border-line px-3 py-3">
            <Button type="button" variant="outline" size="sm" onClick={onAsk} isLoading={busy} disabled={disabled}>
                {busy ? busyLabel : label}
            </Button>
            {message && (
                <Text size="xs" weight="bold" role="status">
                    {message}
                </Text>
            )}
            <Text size="xs" tone="muted">
                누르면 사진에서 물건만 오려 낸 그림을 Google의 AI(Gemini)로 보내 무엇인지 물어봐요. 배경과 다른 기록은
                보내지 않아요. 보낸 그림은 Google이 서비스를 개선하는 데 쓸 수 있고, 사람이 볼 수도 있어요.
                {!cutterReady && !alreadyCut && ` 물건을 오리는 도구를 처음 한 번 약 ${FIRST_DOWNLOAD_MB}MB 받아요.`}
            </Text>
        </div>
    );
}

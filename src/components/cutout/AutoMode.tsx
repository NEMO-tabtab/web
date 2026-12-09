"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Text } from "@/components/common";
import { FIRST_DOWNLOAD_BYTES, autoCutout, isCutterReady, prepareCutter } from "@/lib/cutout/engine";
import type { Mask } from "@/lib/cutout/mask";

import { LassoSurface } from "./LassoSurface";
import { ModelGate } from "./ModelGate";

/** 휴대폰 저장 공간 표시와 같은 단위(MiB) — CutoutReveal 의 안내와 같은 값이다 */
const FIRST_DOWNLOAD_MB = Math.round(FIRST_DOWNLOAD_BYTES / 1024 / 1024);

type Phase =
    | { kind: "checking" }
    /** 모델을 아직 받지 않았다 — 처음 한 번은 사용자가 눌러야 받는다 */
    | { kind: "ask" }
    | { kind: "preparing" }
    | { kind: "cutting" }
    | { kind: "done" }
    /** 물건을 거의 못 찾았거나 사진 전체를 물건으로 봤다 */
    | { kind: "none" }
    | { kind: "failed" };

interface AutoModeProps {
    /** 같은 사진이면 다시 오리지 않게 하는 열쇠 */
    imageId: string;
    photo: Blob;
    source: HTMLCanvasElement;
    /** 지금 저장돼 있는 모양 */
    stored: Mask | null;
    /** 자동으로 오린 모양(아직 저장하지 않음) */
    candidate: Mask | null;
    /** 저장하면 손으로 고친 모양이 이 모양으로 바뀌는가 */
    replacesHandMade: boolean;
    onCandidate: (mask: Mask | null) => void;
}

/**
 * 자동으로 오리기(#261). 이 기기에서 모델을 받은 적이 있으면 바로 오리고, 없으면 크기를 알리고 사용자가 누를 때만 받는다.
 * 오린 모양은 미리 보여 주기만 한다 — 저장은 창의 '저장'이 한다. 손으로 고친 것을 바꾸는 저장은 그 전에 한 번 더 묻는다.
 */
export function AutoMode({ imageId, photo, source, stored, candidate, replacesHandMade, onCandidate }: AutoModeProps) {
    const [phase, setPhase] = useState<Phase>({ kind: "checking" });
    // 사진과 알림 함수는 다시 그릴 때마다 새 것일 수 있다 — 바뀔 때마다 오리기를 다시 시작하지 않게 ref 로 읽는다
    const photoRef = useRef(photo);
    const onCandidateRef = useRef(onCandidate);
    useEffect(() => {
        photoRef.current = photo;
        onCandidateRef.current = onCandidate;
    });

    const cut = useCallback(async (cancelled: () => boolean) => {
        setPhase({ kind: "cutting" });
        try {
            const found = await autoCutout(photoRef.current);
            if (cancelled()) return;
            onCandidateRef.current(found ? found.mask : null);
            setPhase(found ? { kind: "done" } : { kind: "none" });
        } catch {
            // 모델을 받거나 준비하다 멈췄다(연결 끊김·저장 공간 등). 사진과 저장된 모양은 그대로다
            if (!cancelled()) setPhase({ kind: "failed" });
        }
    }, []);

    /** 모델을 받고(처음이면 약 19MB) 오린다 */
    const prepareAndCut = useCallback(
        async (cancelled: () => boolean) => {
            setPhase({ kind: "preparing" });
            try {
                await prepareCutter();
            } catch {
                if (!cancelled()) setPhase({ kind: "failed" });
                return;
            }
            if (!cancelled()) await cut(cancelled);
        },
        [cut],
    );

    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    useEffect(() => {
        let cancelled = false;
        void isCutterReady().then((ready) => {
            if (cancelled) return;
            if (ready) void cut(() => cancelled);
            else setPhase({ kind: "ask" });
        });
        return () => {
            cancelled = true;
        };
    }, [imageId, cut]);

    const noop = useCallback(() => undefined, []);

    return (
        <div className="space-y-2">
            {phase.kind === "ask" && (
                <ModelGate
                    state={{ kind: "ask" }}
                    title={`자동으로 오리려면 처음 한 번 약 ${FIRST_DOWNLOAD_MB}MB를 받아요.`}
                    note="한 번 받으면 다시 받지 않아요. 모바일 데이터라면 Wi-Fi에서 받는 것을 권해요."
                    actionLabel="받고 오리기"
                    onStart={() => void prepareAndCut(() => !mounted.current)}
                />
            )}
            {phase.kind === "failed" && (
                <ModelGate
                    state={{ kind: "failed", text: "지금은 오리지 못했어요. 연결을 확인해 주세요." }}
                    title=""
                    actionLabel=""
                    onStart={() => void prepareAndCut(() => !mounted.current)}
                />
            )}
            {(phase.kind === "checking" || phase.kind === "preparing" || phase.kind === "cutting") && (
                <Text size="sm" tone="muted" role="status" className="break-keep">
                    {phase.kind === "preparing" ? "오릴 준비를 하고 있어요…" : "물건을 찾는 중이에요…"}
                </Text>
            )}
            {phase.kind === "none" && (
                <Text size="sm" role="status" className="break-keep">
                    자동으로는 물건을 찾지 못했어요. &lsquo;눌러서&rsquo;나 &lsquo;그려서&rsquo;로 오려 보세요.
                </Text>
            )}
            {phase.kind === "done" && (
                <Text size="sm" role="status" className="break-keep">
                    자동으로 오린 모양이에요.{" "}
                    {replacesHandMade ? "저장하면 손으로 고친 모양이 이 모양으로 바뀌어요." : "마음에 들면 저장하세요."}
                </Text>
            )}
            <LassoSurface
                source={source}
                mask={candidate ?? stored}
                onLasso={noop}
                disabled
                label="자동으로 오린 모양. 물건으로 본 곳은 먹색으로 덮여요."
            />
        </div>
    );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { Text } from "@/components/common";
import {
    backgroundAssets,
    missingBackgroundBytes,
    startBackgroundPrefetch,
    subscribeBackgroundProgress,
} from "@/lib/models/background";
import {
    needsDownloadAsk,
    onDownloadConsent,
    readDownloadConsent,
    toMegabytes,
    writeDownloadConsent,
} from "@/lib/models/consent";
import { readEnv } from "@/lib/models/env";
import { assetBytes } from "@/lib/models/registry";
import { cn } from "@/lib/cn";

import { ModelGate, type GateState } from "./ModelGate";

type Phase = { kind: "checking" } | { kind: "hidden" } | { kind: "done" } | GateState;

/** 백그라운드로 받는 모델 전체 — 알아서 오리기와 꾹 눌러 오리기 */
const TOTAL_BYTES = backgroundAssets().reduce((sum, asset) => sum + assetBytes(asset), 0);
const TOTAL_MB = toMegabytes(TOTAL_BYTES);

const FAILED_TEXT = "다 받지 못했어요. 연결을 확인하고 다시 해 주세요.";

/** 화면을 옮겨도 받기는 이어 간다 — 앱이 열려 있는 동안 멈추지 않는 신호 */
const keepGoing = new AbortController();

interface ModelDownloadAskProps {
    /** 받기가 끝났을 때(다 받았든 못 받았든). 빠른 등록은 오릴 준비가 됐는지 다시 본다 */
    onFinished?: () => void;
    /** 물을 필요가 없을 때 대신 보일 것(빠른 등록의 '오려 보기' 줄) */
    fallback?: ReactNode;
    className?: string;
}

/**
 * 연결 종류를 모르는 기기(아이폰 사파리 등)에서 오리는 파일을 미리 받아 둘지 한 번 묻는다(#559).
 * 받아 두기를 누르면 진행을 보여 주고, 그 뒤로는 앱을 열 때 빠진 파일을 알아서 받는다.
 * 나중에를 누르면 다시 묻지 않는다 — 쓸 때마다 '오려 보기'로 받는 것은 그대로다.
 * 연결 종류를 아는 기기(안드로이드)는 지금처럼 Wi-Fi 에서 묻지 않고 받으므로 이 카드가 보이지 않는다.
 */
export function ModelDownloadAsk({ onFinished, fallback = null, className }: ModelDownloadAskProps) {
    const [phase, setPhaseState] = useState<Phase>({ kind: "checking" });
    const phaseRef = useRef<Phase>(phase);
    const setPhase = (next: Phase) => {
        phaseRef.current = next;
        setPhaseState(next);
    };
    const alive = useRef(true);
    /** 이 카드에서 받아 두기를 눌렀는가 — 그러면 끝난 뒤의 정리도 이 카드가 한다 */
    const starting = useRef(false);
    const finishedRef = useRef(onFinished);
    finishedRef.current = onFinished;

    useEffect(() => {
        alive.current = true;
        void (async () => {
            const [env, missing] = await Promise.all([readEnv(), missingBackgroundBytes()]);
            if (!alive.current) return;
            const ask = needsDownloadAsk({
                connectionType: env.connectionType,
                online: env.online,
                consent: readDownloadConsent(),
                missingBytes: missing,
            });
            // 받는 중이라는 알림이 먼저 왔으면 그대로 둔다
            if (phaseRef.current.kind === "checking") setPhase(ask ? { kind: "ask" } : { kind: "hidden" });
        })();
        // 허락한 뒤 다른 자리(다른 화면의 카드, 앱을 열 때의 받기)가 받는 중이면 진행을 함께 보여 준다.
        // 그쪽 받기가 끝나면: 다 받았으면 알리고, 아니면 숨는다(쓸 때 '오려 보기'로 받을 수 있다)
        const offProgress = subscribeBackgroundProgress((progress) => {
            if (!alive.current || readDownloadConsent() !== "yes") return;
            if (progress.state === "running") {
                setPhase({ kind: "downloading", loaded: progress.loaded, total: progress.total });
                return;
            }
            if (starting.current || phaseRef.current.kind !== "downloading") return;
            setPhase(progress.state === "done" ? { kind: "done" } : { kind: "hidden" });
            finishedRef.current?.();
        });
        // 같은 화면의 다른 카드가 '나중에'를 누르면 함께 숨는다
        const offConsent = onDownloadConsent((consent) => {
            if (alive.current && consent === "no") setPhase({ kind: "hidden" });
        });
        return () => {
            alive.current = false;
            offProgress();
            offConsent();
        };
    }, []);

    const start = async () => {
        starting.current = true;
        writeDownloadConsent("yes");
        const missing = await missingBackgroundBytes();
        if (!alive.current) return;
        if (phaseRef.current.kind !== "downloading") {
            setPhase({ kind: "downloading", loaded: TOTAL_BYTES - missing, total: TOTAL_BYTES });
        }
        try {
            await startBackgroundPrefetch(keepGoing.signal, undefined, { force: true });
        } catch {
            // 받기가 던지면 아래에서 빠진 것을 다시 세어 실패로 보인다
        }
        const left = await missingBackgroundBytes();
        starting.current = false;
        if (!alive.current) return;
        setPhase(left === 0 ? { kind: "done" } : { kind: "failed", text: FAILED_TEXT });
        finishedRef.current?.();
    };

    const later = () => {
        writeDownloadConsent("no");
        setPhase({ kind: "hidden" });
    };

    if (phase.kind === "checking") return null;
    if (phase.kind === "hidden") return <>{fallback}</>;
    if (phase.kind === "done") {
        return (
            <div className={cn("rounded-nemo bg-cream px-3 py-3", className)} role="status">
                <Text size="sm" weight="bold" className="break-keep">
                    받아 뒀어요. 이제 사진을 넣으면 바로 오려요.
                </Text>
            </div>
        );
    }
    return (
        <div className={className}>
            <ModelGate
                state={phase}
                title={`물건만 오리는 파일을 받아 둘까요? (약 ${TOTAL_MB}MB)`}
                note="한 번 받아 두면 사진을 넣을 때 바로 오려요. 이 기기는 Wi-Fi인지 알 수 없어서 먼저 물어봐요. Wi-Fi에서 받는 것이 좋아요."
                actionLabel="받아 두기"
                onStart={() => void start()}
                later={{ label: "나중에", onClick: later }}
                backgroundNote="다른 화면으로 가도 앱이 열려 있으면 이어서 받아요."
            />
        </div>
    );
}

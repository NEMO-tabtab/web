"use client";

import { Button, Text } from "@/components/common";

/** 모델을 받기 전의 안내 상태 — 알아서 오리기와 꾹 눌러 오리기가 함께 쓴다 */
export type GateState =
    | { kind: "ask" }
    /** total 이 0 이면 크기를 모르는 것 — 막대 없이 '받는 중'만 보인다 */
    | { kind: "downloading"; loaded: number; total: number }
    | { kind: "failed"; text: string };

interface ModelGateProps {
    state: GateState;
    /** 받기 전에 보여 줄 한 줄. 크기를 함께 적는다 */
    title: string;
    /** 받기 전에 덧붙일 말(모바일 데이터 안내 등) */
    note?: string;
    /** 받기를 시작하는 버튼 이름 */
    actionLabel: string;
    onStart: () => void;
    /** 받지 않고 넘기는 버튼(미리 받아 둘지 묻는 카드, #559). 없으면 버튼이 하나다 */
    later?: { label: string; onClick: () => void };
    /** 받는 동안 덧붙이는 말 */
    backgroundNote?: string;
}

const megabytes = (bytes: number) => Math.round(bytes / 1024 / 1024);

/**
 * 모델 파일을 처음 받을 때의 안내(결정 기록 0010 "처음 한 번만 묻는다"). 받기 전에는 크기를 알리고 사용자가 누를 때만
 * 받는다. 받는 동안 진행을 보여 주고, 실패하면 까닭과 다시 받는 버튼을 보여 준다.
 */
export function ModelGate({
    state,
    title,
    note,
    actionLabel,
    onStart,
    later,
    backgroundNote = "창을 닫아도 뒤에서 이어서 받아요.",
}: ModelGateProps) {
    if (state.kind === "downloading") {
        const percent = state.total > 0 ? Math.min(100, Math.round((state.loaded / state.total) * 100)) : null;
        return (
            <div className="space-y-2 rounded-nemo bg-cream px-3 py-3" role="status" aria-live="polite">
                <Text size="sm" weight="bold">
                    {percent === 100 ? "준비하는 중이에요" : "받는 중이에요"}
                </Text>
                {percent !== null && (
                    <>
                        <div
                            className="h-2 w-full overflow-hidden rounded-full border border-line bg-paper"
                            role="progressbar"
                            aria-label="모델 받기"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={percent}
                        >
                            <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
                        </div>
                        <p className="font-sans text-xs tabular-nums text-ink-soft">
                            {percent}% · {megabytes(state.loaded)}MB / {megabytes(state.total)}MB
                        </p>
                    </>
                )}
                <Text size="xs" tone="muted" className="break-keep">
                    {backgroundNote}
                </Text>
            </div>
        );
    }

    return (
        <div className="space-y-2 rounded-nemo bg-cream px-3 py-3">
            {state.kind === "failed" ? (
                <Text size="sm" tone="danger" role="alert" className="break-keep">
                    {state.text}
                </Text>
            ) : (
                <>
                    <Text size="sm" weight="bold" className="break-keep">
                        {title}
                    </Text>
                    {note && (
                        <Text size="xs" tone="muted" className="break-keep">
                            {note}
                        </Text>
                    )}
                </>
            )}
            <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={onStart}>
                    {state.kind === "failed" ? "다시 해 보기" : actionLabel}
                </Button>
                {later && (
                    <Button size="sm" variant="ghost" onClick={later.onClick}>
                        {later.label}
                    </Button>
                )}
            </div>
        </div>
    );
}

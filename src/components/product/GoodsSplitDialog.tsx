"use client";

import { useEffect, useRef, useState } from "react";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { ModelGate } from "@/components/cutout/ModelGate";
import { useGoodsEdit } from "@/components/cutout/useGoodsEdit";
import { cn } from "@/lib/cn";
import type { Candidate, Found } from "@/lib/cutout/goods";
import { cssColorOf, paintCutout, paintOverlay } from "@/lib/cutout/goodsDraw";
import { scanGoods } from "@/lib/cutout/goodsScan";
import { HOLD_MS } from "@/lib/cutout/longPress";
import { SAM_DOWNLOAD_MB } from "@/lib/cutout/mobileSam";
import { loadToCanvas } from "@/lib/cutout/render";
import type { InboxItem } from "@/lib/db/inbox";
import { buildSplitItems } from "@/lib/inbox/split";

/** 후보 하나를 오려 보여 주는 칸 */
function CutoutThumb({ source, found, candidate }: { source: HTMLCanvasElement; found: Found; candidate: Candidate }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        if (ref.current) paintCutout(ref.current, source, found, candidate);
    }, [source, found, candidate]);
    return <canvas ref={ref} className="max-h-24 max-w-full object-contain" aria-hidden />;
}

export interface GoodsSplitDialogProps {
    /** 나눌 사진의 대기 항목. null 이면 닫혀 있다 */
    draft: InboxItem | null;
    /** 한 번에 담을 수 있는 가장 많은 물건 수 — 대기 목록이 가득 차지 않게 */
    maxPick: number;
    onClose: () => void;
    /** 고른 물건마다 만든 새 대기 항목. 원래 항목을 이것들로 바꾸는 일은 부르는 쪽이 한다 */
    onSplit: (source: InboxItem, items: InboxItem[]) => Promise<void>;
}

type Phase = "loading" | "ready" | "saving" | "error";

/**
 * 한 사진에서 찾은 굿즈를 골라 따로 담는 창(#495). "이 중 어떤 굿즈를 등록할까요?" — 찾은 것을 모두 골라 두고
 * 빼고 싶은 것만 끈다. 못 찾았거나 잘못 찾은 것은 사진을 꾹 눌러 더하고 지운다(#483).
 */
export function GoodsSplitDialog({ draft, maxPick, onClose, onSplit }: GoodsSplitDialogProps) {
    const [phase, setPhase] = useState<Phase>("loading");
    const [source, setSource] = useState<HTMLCanvasElement | null>(null);
    const [base, setBase] = useState<Found | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const edit = useGoodsEdit(base, source);
    const { found, selected, numberOf } = edit;

    const photo = draft?.photo;
    useEffect(() => {
        if (!photo) return;
        let alive = true;
        setPhase("loading");
        setSource(null);
        setBase(null);
        setMessage(null);
        void (async () => {
            try {
                const [canvas, scanned] = await Promise.all([loadToCanvas(photo), scanGoods(photo)]);
                if (!alive) return;
                setSource(canvas);
                setBase(scanned);
                setPhase("ready");
            } catch {
                if (!alive) return;
                setPhase("error");
                setMessage("사진에서 물건을 찾지 못했어요. 잠시 뒤에 다시 열어 주세요.");
            }
        })();
        return () => {
            alive = false;
        };
    }, [photo]);

    const photoRef = useRef<HTMLCanvasElement>(null);
    const overlayRef = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const canvas = photoRef.current;
        if (!canvas || !source) return;
        canvas.width = source.width;
        canvas.height = source.height;
        canvas.getContext("2d")?.drawImage(source, 0, 0);
    }, [source, phase]);
    useEffect(() => {
        if (overlayRef.current && found) paintOverlay(overlayRef.current, found, selected);
    }, [found, selected, phase]);

    const saving = phase === "saving";
    const count = found?.candidates.length ?? 0;
    const chosen = selected.size;
    const tooMany = chosen > maxPick;

    const save = async () => {
        if (!draft || !found || chosen === 0 || tooMany || saving) return;
        setPhase("saving");
        setMessage(null);
        setProgress({ done: 0, total: chosen });
        try {
            const items = await buildSplitItems(draft, found, [...selected], (done, total) =>
                setProgress({ done, total }),
            );
            await onSplit(draft, items);
        } catch {
            setPhase("ready");
            setMessage("담지 못했어요. 저장 공간을 확인하고 다시 눌러 주세요.");
        }
    };

    return (
        <Modal
            open={draft !== null}
            onClose={() => {
                if (!saving) onClose();
            }}
            title="이 중 어떤 굿즈를 등록할까요?"
            footer={
                <>
                    <Button variant="secondary" disabled={saving} onClick={onClose}>
                        그만두기
                    </Button>
                    <Button
                        disabled={phase !== "ready" || chosen === 0 || tooMany}
                        isLoading={saving}
                        onClick={() => void save()}
                    >
                        {saving && progress ? `오리는 중… ${progress.done}/${progress.total}` : `${chosen}개 따로 담기`}
                    </Button>
                </>
            }
        >
            <div className="space-y-3">
                {phase === "loading" && (
                    <Text size="sm" role="status">
                        물건을 찾는 중이에요…
                    </Text>
                )}
                {message && (
                    <Text
                        size="sm"
                        tone={phase === "error" ? "danger" : "default"}
                        weight="bold"
                        role={phase === "error" ? "alert" : "status"}
                    >
                        {message}
                    </Text>
                )}

                {source && found && phase !== "error" && (
                    <>
                        <Text size="xs" tone="muted">
                            {count > 0
                                ? `물건 ${count}개를 찾았어요. 모두 골라 두었으니 빼고 싶은 것만 눌러서 꺼 주세요.`
                                : "물건을 찾지 못했어요. 사진의 물건을 꾹 눌러 직접 더할 수 있어요."}
                        </Text>
                        <div
                            data-testid="split-surface"
                            className="sticker relative w-full select-none overflow-hidden rounded-nemo bg-sand"
                            style={{
                                aspectRatio: `${source.width} / ${source.height}`,
                                // 스크롤과 두 손가락 확대는 그대로 두고, 빠르게 두 번 눌러 확대되는 것만 막는다
                                touchAction: "manipulation",
                                WebkitUserSelect: "none",
                                WebkitTouchCallout: "none",
                                WebkitTapHighlightColor: "transparent",
                            }}
                            {...edit.surfaceProps}
                        >
                            <canvas ref={photoRef} className="absolute inset-0 h-full w-full" aria-hidden />
                            <canvas ref={overlayRef} className="absolute inset-0 h-full w-full" aria-hidden />
                            {found.candidates.map((candidate) => (
                                <button
                                    key={candidate.id}
                                    type="button"
                                    aria-pressed={selected.has(candidate.id)}
                                    aria-label={`${numberOf.get(candidate.id)}번 물건 ${selected.has(candidate.id) ? "고름" : "뺌"}`}
                                    onClick={() => edit.toggle(candidate.id)}
                                    className={cn(
                                        "sticker absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-sm font-bold",
                                        selected.has(candidate.id)
                                            ? "bg-ink text-paper"
                                            : "bg-paper text-ink line-through",
                                    )}
                                    style={{
                                        left: `${candidate.center.x * 100}%`,
                                        top: `${candidate.center.y * 100}%`,
                                    }}
                                >
                                    {numberOf.get(candidate.id)}
                                </button>
                            ))}
                            {(edit.pressing ?? edit.waiting) && (
                                <span
                                    aria-hidden
                                    // 누르는 중에는 차오르고, 찾는 동안에는 숨 쉬듯 움직인다. 고리가 다 차는 때가 '꾹'이다
                                    key={edit.pressing ? "pressing" : "waiting"}
                                    className={`lift-ring ${edit.pressing ? "" : "lift-wait"}`}
                                    style={{
                                        left: `${(edit.pressing ?? edit.waiting)!.x * 100}%`,
                                        top: `${(edit.pressing ?? edit.waiting)!.y * 100}%`,
                                        animationDuration: edit.pressing ? `${HOLD_MS}ms` : undefined,
                                    }}
                                />
                            )}
                        </div>

                        <Text size="xs" tone="muted">
                            못 찾았거나 잘못 찾은 것은 고칠 수 있어요. <strong>찾은 물건을 꾹 누르면 지우고</strong>,{" "}
                            <strong>빈 곳을 꾹 누르면 그 자리의 물건을 찾아 더해요.</strong>
                        </Text>
                        {edit.gate && (
                            <ModelGate
                                state={edit.gate}
                                title={`꾹 눌러 찾으려면 처음 한 번 약 ${SAM_DOWNLOAD_MB}MB를 받아요.`}
                                note="한 번 받으면 다시 받지 않아요. 모바일 데이터라면 Wi-Fi에서 받는 것을 권해요. 찾은 물건을 지우는 것은 받지 않아도 돼요."
                                actionLabel="받고 찾기"
                                onStart={edit.startDownload}
                            />
                        )}
                        {(edit.canUndo || edit.edited) && (
                            <div className="flex flex-wrap items-center gap-2">
                                <Button variant="secondary" size="sm" disabled={!edit.canUndo} onClick={edit.undo}>
                                    되돌리기
                                </Button>
                                <Button variant="secondary" size="sm" disabled={!edit.edited} onClick={edit.resetEdits}>
                                    고친 것 모두 지우기
                                </Button>
                            </div>
                        )}
                        {edit.note && (
                            <Text size="sm" weight="bold" role="status" data-testid="split-note">
                                {edit.note}
                            </Text>
                        )}

                        {count > 0 && (
                            <>
                                <ul className="grid grid-cols-3 gap-2">
                                    {found.candidates.map((candidate) => {
                                        const on = selected.has(candidate.id);
                                        return (
                                            <li key={candidate.id} className="flex flex-col gap-1">
                                                <button
                                                    type="button"
                                                    aria-pressed={on}
                                                    onClick={() => edit.toggle(candidate.id)}
                                                    className={cn(
                                                        "sticker sticker-press flex h-full w-full flex-col items-center gap-1 rounded-nemo p-2 text-center",
                                                        on ? "bg-paper" : "bg-sand opacity-60",
                                                    )}
                                                    style={{ borderColor: on ? cssColorOf(candidate.id) : undefined }}
                                                >
                                                    <span className="flex h-24 w-full items-center justify-center">
                                                        <CutoutThumb
                                                            source={source}
                                                            found={found}
                                                            candidate={candidate}
                                                        />
                                                    </span>
                                                    <span className="text-[12px] font-bold">
                                                        {on ? "✓" : "–"} {numberOf.get(candidate.id)}번
                                                    </span>
                                                    {candidate.atEdge && (
                                                        <span className="text-[11px] text-ink-soft">
                                                            사진 끝에 걸려 있어요
                                                        </span>
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => edit.remove(candidate)}
                                                    className="text-[12px] font-bold text-ink-soft underline underline-offset-4"
                                                >
                                                    지우기
                                                </button>
                                            </li>
                                        );
                                    })}
                                </ul>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button variant="secondary" size="sm" onClick={() => edit.setOff(new Set())}>
                                        모두 고르기
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => edit.setOff(new Set(found.candidates.map((c) => c.id)))}
                                    >
                                        모두 빼기
                                    </Button>
                                </div>
                            </>
                        )}
                        {tooMany && (
                            <Text size="xs" tone="danger" role="alert">
                                한 번에 {maxPick}개까지만 담을 수 있어요. 빼고 싶은 것을 꺼 주세요.
                            </Text>
                        )}
                    </>
                )}
            </div>
        </Modal>
    );
}

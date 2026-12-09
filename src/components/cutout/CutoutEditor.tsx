"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { Tabs } from "@/components/common/Tabs";
import {
    CUTOUT_MODES,
    hasShape,
    initialMode,
    methodOf,
    replacesHandMade,
    type Candidates,
    type CutoutMode,
} from "@/lib/cutout/choose";
import type { Mask } from "@/lib/cutout/mask";
import { loadToCanvas, maskToPng, pngToMask } from "@/lib/cutout/render";
import { useProductImages } from "@/lib/db/hooks";
import { removeCutout, saveCutout } from "@/lib/db/products";

import { AutoMode } from "./AutoMode";
import { DrawMode } from "./DrawMode";
import { TapMode } from "./TapMode";

export interface CutoutEditorProps {
    open: boolean;
    onClose: () => void;
    productId: string;
    /** 오리거나 고칠 사진 */
    imageId: string;
}

const TAB_ITEMS = CUTOUT_MODES.map(({ value, label }) => ({ value, label }));

/**
 * 누끼 만들기·고치기 창(#263, #386). 방법을 고른다: 자동 / 눌러서(MobileSAM) / 그려서.
 * 어느 방법이든 고른 모양은 미리 보여 주기만 하고, '저장'을 눌러야 사진 기록에 남는다.
 * 눌러서·그려서로 만든 모양은 방법을 hand 로 남긴다 — 자동 오리기는 그것을 덮지 않는다(src/lib/cutout/covers.ts).
 * 사용자가 '자동'을 골라 저장하는 것만 손으로 고친 모양을 바꾸는데, 그때는 저장하기 전에 한 번 묻는다.
 * "누끼 지우기"는 오린 모양을 지워 원래 사진으로 돌린다. 사진 자체는 건드리지 않는다.
 */
export function CutoutEditor({ open, onClose, productId, imageId }: CutoutEditorProps) {
    const images = useProductImages(open ? productId : null);
    const image = images?.find((each) => each.id === imageId);
    const photo = image?.blob;
    const stored = image?.cutout ?? null;
    const storedMask = stored?.mask;

    const [source, setSource] = useState<HTMLCanvasElement | null>(null);
    /** 지금 저장된 모양 */
    const [storedShape, setStoredShape] = useState<Mask | null>(null);
    const [mode, setMode] = useState<CutoutMode | null>(null);
    /** 한 번이라도 고른 방법 — 고른 뒤에야 그 방법의 화면을 띄워(받기·읽기가 시작되지 않게), 오가도 하던 것을 지키려고 둔다 */
    const [visited, setVisited] = useState<ReadonlySet<CutoutMode>>(() => new Set());
    const [candidates, setCandidates] = useState<Candidates>({});
    const [busy, setBusy] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [notice, setNotice] = useState<{ tone: "muted" | "danger"; text: string } | null>(null);
    /** 사진을 읽어 둔 사진 번호 — 같은 사진이면 다시 읽지 않는다(누른 점과 읽어 둔 사진을 지키려고) */
    const loadedFor = useRef<string | null>(null);

    const choose = useCallback((next: CutoutMode) => {
        setMode(next);
        setVisited((prev) => (prev.has(next) ? prev : new Set(prev).add(next)));
        setConfirming(false);
        setNotice(null);
    }, []);

    const setAuto = useCallback((mask: Mask | null) => setCandidates((prev) => ({ ...prev, auto: mask })), []);
    const setTap = useCallback((mask: Mask | null) => setCandidates((prev) => ({ ...prev, tap: mask })), []);
    const setDraw = useCallback((mask: Mask | null) => setCandidates((prev) => ({ ...prev, draw: mask })), []);

    // 사진을 읽는다. 저장소에서 다시 읽혀 새 Blob 이 와도 같은 사진이면 그대로 둔다
    useEffect(() => {
        if (!open || !photo || loadedFor.current === imageId) return;
        let alive = true;
        void loadToCanvas(photo)
            .then((canvas) => {
                if (!alive) return;
                loadedFor.current = imageId;
                setSource(canvas);
            })
            .catch(() => {
                if (alive) setNotice({ tone: "danger", text: "사진을 읽지 못했어요." });
            });
        return () => {
            alive = false;
        };
    }, [open, photo, imageId]);

    // 저장된 모양을 사진 크기로 읽는다
    useEffect(() => {
        if (!source) return;
        if (!storedMask) {
            setStoredShape(null);
            return;
        }
        let alive = true;
        void pngToMask(storedMask, source.width, source.height)
            .then((mask) => {
                if (alive) setStoredShape(mask);
            })
            .catch(() => {
                if (alive) setNotice({ tone: "danger", text: "사진을 읽지 못했어요." });
            });
        return () => {
            alive = false;
        };
    }, [source, storedMask]);

    // 창을 처음 열 때 방법을 정한다: 이미 오린 모양이 있으면 전처럼 그려서, 처음 오리면 자동으로
    useEffect(() => {
        if (mode === null && image) choose(initialMode(Boolean(image.cutout)));
    }, [mode, image, choose]);

    // 창을 닫으면 하던 것은 버린다
    useEffect(() => {
        if (open) return;
        setSource(null);
        setStoredShape(null);
        setMode(null);
        setVisited(new Set());
        setCandidates({});
        setConfirming(false);
        setNotice(null);
        loadedFor.current = null;
    }, [open]);

    const candidate = mode ? (candidates[mode] ?? null) : null;
    const replacing = mode ? replacesHandMade(stored, mode) : false;

    const commit = async () => {
        if (!mode || !hasShape(candidate)) return;
        setBusy(true);
        try {
            const saved = await saveCutout(imageId, await maskToPng(candidate), methodOf(mode));
            if (!saved) throw new Error("gone");
            onClose();
        } catch {
            // 그 사이에 사진이나 물건을 지웠거나 저장 공간이 모자라다
            setNotice({ tone: "danger", text: "저장하지 못했어요. 다시 해 주세요." });
        } finally {
            setBusy(false);
            setConfirming(false);
        }
    };

    // 손으로 고친 모양을 자동 결과로 바꾸는 저장은 한 번 묻는다
    const save = () => (replacing ? setConfirming(true) : void commit());

    const clear = async () => {
        setBusy(true);
        try {
            await removeCutout(imageId);
            setCandidates({});
            setNotice({ tone: "muted", text: "누끼를 지웠어요. 원래 사진으로 보여요." });
        } catch {
            setNotice({ tone: "danger", text: "지우지 못했어요. 다시 해 주세요." });
        } finally {
            setBusy(false);
        }
    };

    const reset = () => {
        if (mode === "tap") setTap(null);
        else if (mode === "draw") setDraw(null);
    };

    const footer = confirming ? (
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Text size="xs" role="alert" className="min-w-0 flex-1 break-keep">
                손으로 고친 모양이 없어지고 자동으로 오린 모양으로 바뀌어요. 바꿀까요?
            </Text>
            <div className="flex shrink-0 gap-2">
                <Button variant="ghost" size="sm" onClick={() => setConfirming(false)} disabled={busy}>
                    그대로 두기
                </Button>
                <Button size="sm" onClick={() => void commit()} disabled={busy}>
                    바꾸기
                </Button>
            </div>
        </div>
    ) : (
        <>
            {stored && !candidate && (
                <Button variant="ghost" size="sm" onClick={() => void clear()} disabled={busy}>
                    누끼 지우기
                </Button>
            )}
            {stored?.method === "hand" && mode !== "auto" && (
                <Button variant="ghost" size="sm" onClick={() => choose("auto")} disabled={busy}>
                    자동으로 다시
                </Button>
            )}
            {candidate && mode !== "auto" && (
                <Button variant="ghost" size="sm" onClick={reset} disabled={busy}>
                    다시 하기
                </Button>
            )}
            <Button size="sm" onClick={save} disabled={!hasShape(candidate) || busy}>
                저장
            </Button>
        </>
    );

    return (
        <Modal open={open} onClose={onClose} title={stored ? "누끼 고치기" : "물건 오리기"} footer={footer}>
            <div className="space-y-3">
                {mode && source && photo ? (
                    <>
                        <Tabs items={TAB_ITEMS} value={mode} onChange={choose} aria-label="오리는 방법" />
                        <Text size="sm" className="break-keep">
                            {CUTOUT_MODES.find((each) => each.value === mode)?.hint}
                        </Text>
                        {visited.has("auto") && (
                            <div role="tabpanel" aria-label="자동" className={mode === "auto" ? undefined : "hidden"}>
                                <AutoMode
                                    imageId={imageId}
                                    photo={photo}
                                    source={source}
                                    stored={storedShape}
                                    candidate={candidates.auto ?? null}
                                    replacesHandMade={stored?.method === "hand"}
                                    onCandidate={setAuto}
                                />
                            </div>
                        )}
                        {visited.has("tap") && (
                            <div role="tabpanel" aria-label="눌러서" className={mode === "tap" ? undefined : "hidden"}>
                                <TapMode
                                    source={source}
                                    stored={storedShape}
                                    candidate={candidates.tap ?? null}
                                    onCandidate={setTap}
                                />
                            </div>
                        )}
                        {visited.has("draw") && (
                            <div role="tabpanel" aria-label="그려서" className={mode === "draw" ? undefined : "hidden"}>
                                <DrawMode
                                    source={source}
                                    stored={storedShape}
                                    candidate={candidates.draw ?? null}
                                    onCandidate={setDraw}
                                />
                            </div>
                        )}
                    </>
                ) : images !== undefined && !image ? (
                    <Text size="sm">사진을 찾지 못했어요.</Text>
                ) : (
                    <Text size="sm" tone="muted" role="status">
                        사진을 불러오는 중이에요…
                    </Text>
                )}
                {notice && (
                    <Text size="xs" tone={notice.tone} role={notice.tone === "danger" ? "alert" : "status"}>
                        {notice.text}
                    </Text>
                )}
            </div>
        </Modal>
    );
}

"use client";

import { useEffect, useState } from "react";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { removeCutout, saveCutout } from "@/lib/db/products";
import { useProductImages } from "@/lib/db/hooks";
import { isUsableLasso, lassoMask, type Point } from "@/lib/cutout/lasso";
import { coverage, type Mask } from "@/lib/cutout/mask";
import { loadToCanvas, maskToPng, pngToMask } from "@/lib/cutout/render";

import { LassoSurface } from "./LassoSurface";

export interface CutoutEditorProps {
    open: boolean;
    onClose: () => void;
    productId: string;
    /** 고칠 사진 */
    imageId: string;
}

/**
 * 누끼 고치기(#263). 사진 위에 물건 둘레를 손가락으로 한 바퀴 그리면 그 모양으로 다시 오린다.
 * 저장하면 방법을 hand 로 남긴다 — 자동 오리기는 손으로 고친 것을 덮지 않는다(src/lib/cutout/covers.ts).
 * "누끼 지우기"는 오린 모양을 지워 원래 사진으로 돌린다. 사진 자체는 건드리지 않는다.
 */
export function CutoutEditor({ open, onClose, productId, imageId }: CutoutEditorProps) {
    const images = useProductImages(open ? productId : null);
    const image = images?.find((each) => each.id === imageId);
    const [source, setSource] = useState<HTMLCanvasElement | null>(null);
    /** 지금 저장된 모양 */
    const [stored, setStored] = useState<Mask | null>(null);
    /** 방금 그린 모양(아직 저장하지 않음) */
    const [drawn, setDrawn] = useState<Mask | null>(null);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState<{ tone: "muted" | "danger"; text: string } | null>(null);

    const photo = image?.blob;
    const storedMask = image?.cutout?.mask;

    useEffect(() => {
        if (!open || !photo) return;
        let alive = true;
        void (async () => {
            try {
                const canvas = await loadToCanvas(photo);
                const mask = storedMask ? await pngToMask(storedMask, canvas.width, canvas.height) : null;
                if (!alive) return;
                setSource(canvas);
                setStored(mask);
            } catch {
                if (alive) setNotice({ tone: "danger", text: "사진을 읽지 못했어요." });
            }
        })();
        return () => {
            alive = false;
        };
    }, [open, photo, storedMask]);

    // 창을 닫으면 그리던 것은 버린다
    useEffect(() => {
        if (open) return;
        setDrawn(null);
        setNotice(null);
    }, [open]);

    const onLasso = (points: Point[]) => {
        if (!source) return;
        if (!isUsableLasso(points)) {
            setNotice({ tone: "muted", text: "조금 더 크게, 물건 둘레를 한 바퀴 그려 주세요." });
            return;
        }
        setDrawn(lassoMask(points, source.width, source.height));
        setNotice(null);
    };

    const save = async () => {
        if (!drawn || coverage(drawn) === 0) return;
        setBusy(true);
        try {
            const saved = await saveCutout(imageId, await maskToPng(drawn), "hand");
            if (!saved) throw new Error("gone");
            onClose();
        } catch {
            // 그 사이에 사진이나 물건을 지웠거나 저장 공간이 모자라다
            setNotice({ tone: "danger", text: "저장하지 못했어요. 다시 해 주세요." });
        } finally {
            setBusy(false);
        }
    };

    const clear = async () => {
        setBusy(true);
        try {
            await removeCutout(imageId);
            setDrawn(null);
            setNotice({ tone: "muted", text: "누끼를 지웠어요. 원래 사진으로 보여요." });
        } catch {
            setNotice({ tone: "danger", text: "지우지 못했어요. 다시 해 주세요." });
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="누끼 고치기"
            footer={
                <>
                    {stored && !drawn && (
                        <Button variant="ghost" size="sm" onClick={() => void clear()} disabled={busy}>
                            누끼 지우기
                        </Button>
                    )}
                    {drawn && (
                        <Button variant="ghost" size="sm" onClick={() => setDrawn(null)} disabled={busy}>
                            다시 그리기
                        </Button>
                    )}
                    <Button size="sm" onClick={() => void save()} disabled={!drawn || busy}>
                        저장
                    </Button>
                </>
            }
        >
            <div className="space-y-3">
                <Text size="sm">물건 둘레를 손가락으로 한 바퀴 그려 주세요. 먹색으로 덮인 곳이 오려집니다.</Text>
                {source ? (
                    <LassoSurface
                        source={source}
                        mask={drawn ?? stored}
                        onLasso={onLasso}
                        disabled={busy}
                        label="고칠 사진. 물건으로 본 곳은 먹색으로 덮여요."
                    />
                ) : (
                    images !== undefined && !image && <Text size="sm">사진을 찾지 못했어요.</Text>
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

"use client";

import { useEffect, useState } from "react";

import { Button, InfoRow, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { AiLoginNotice } from "@/components/product/AiLoginNotice";
import { recognizeGoods } from "@/lib/ai/client";
import {
    GOODS_IMAGE_EDGE,
    goodsRegistration,
    type GoodsRecognition,
    type GoodsRegistration,
} from "@/lib/ai/goodsRecognition";
import { useAiAccess } from "@/lib/ai/useAiAccess";
import { cn } from "@/lib/cn";
import { cutoutForAi, stickerFromStored, toPngBlob } from "@/lib/cutout/render";
import { useObjectUrl, useProduct, useProductImages } from "@/lib/db/hooks";
import { UNNAMED } from "@/lib/quickAdd";
import { canShareFile, shareOrDownload, stickerFileName } from "@/lib/share";

export interface StickerSheetProps {
    open: boolean;
    onClose: () => void;
    productId: string;
    imageId: string;
    /** 누끼 고치기(또는 아직 안 오렸으면 오리기)로 넘어간다 */
    onEdit: () => void;
    /**
     * AI 가 알아본 것을 등록 칸(이름·카테고리·브랜드·메모)에 채운다(#277). 넘기지 않으면 "AI에게 물어보기"를 보여 주지 않는다.
     * 기록에 바로 쓸지, 수정 화면의 칸에 넣을지는 부르는 쪽이 정한다. 넣지 못했으면 false 를 돌려준다.
     */
    onFill?: (fill: GoodsRegistration) => boolean | Promise<boolean>;
    /** 채운 뒤 보여 줄 말. 수정 화면처럼 저장을 눌러야 바뀌는 곳에서 바꿔 적는다 */
    filledNote?: string;
}

/** AI 에게 물어보기(#277). found 의 used 는 알아본 것을 등록 칸에 채웠는가 */
type Asking =
    | { kind: "idle" }
    | { kind: "loading" }
    | { kind: "found"; found: GoodsRecognition; used: boolean }
    | { kind: "unknown" }
    | { kind: "failed" }
    | { kind: "login" };

const UNSURE = "모르겠어요";

/**
 * 누끼 스티커 창(#273). 스티커를 크게 보여 주고 공유하거나 고친다.
 * 공유하는 그림은 바탕이 투명한 PNG(흰 테두리·먹선)다 — 메신저에서 스티커처럼 쓰이게.
 * 브라우저는 누른 그 순간에만 공유 창을 열어 주므로 창을 열 때 그림을 미리 만들어 둔다.
 *
 * "AI에게 물어보기"(#277)는 누를 때만 오린 물건 그림을 밖으로 보낸다. 배경은 지우고 작게 줄인 그림이고,
 * 원본 사진은 보내지 않는다. 답은 제안이다 — 등록 칸에 채우는 것은 사용자가 누른다(결정 기록 0011).
 */
export function StickerSheet({
    open,
    onClose,
    productId,
    imageId,
    onEdit,
    onFill,
    filledNote = "등록 칸에 채웠어요.",
}: StickerSheetProps) {
    const product = useProduct(open ? productId : null);
    const images = useProductImages(open ? productId : null);
    const image = images?.find((each) => each.id === imageId);
    const [file, setFile] = useState<File | null>(null);
    const [failed, setFailed] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [asking, setAsking] = useState<Asking>({ kind: "idle" });
    const aiAccess = useAiAccess();
    const previewUrl = useObjectUrl(file);
    const photoUrl = useObjectUrl(image && !image.cutout ? image.blob : null);

    const photo = image?.blob;
    const mask = image?.cutout?.mask;
    const name = product?.name || UNNAMED;

    useEffect(() => {
        if (!open || !photo || !mask) {
            setFile(null);
            return;
        }
        let alive = true;
        setFailed(false);
        stickerFromStored(photo, mask)
            .then((canvas) => (canvas ? toPngBlob(canvas) : null))
            .then((blob) => {
                if (!alive) return;
                if (blob) setFile(new File([blob], stickerFileName(name, new Date()), { type: "image/png" }));
                else setFailed(true);
            })
            .catch(() => {
                if (alive) setFailed(true);
            });
        return () => {
            alive = false;
        };
    }, [open, photo, mask, name]);

    useEffect(() => {
        if (!open) setNotice(null);
    }, [open]);

    // 다른 스티커를 열거나 누끼를 고치면 앞의 답은 그 그림의 답이 아니다
    useEffect(() => {
        setAsking({ kind: "idle" });
    }, [open, imageId, mask]);

    const ask = async () => {
        if (!photo || !mask) return;
        setAsking({ kind: "loading" });
        try {
            const picture = await cutoutForAi(photo, mask, GOODS_IMAGE_EDGE);
            const answer = picture ? await recognizeGoods(picture) : { kind: "failed" as const };
            setAsking(answer.kind === "found" ? { ...answer, used: false } : answer);
        } catch {
            // 보낼 그림을 만들지 못했다. 스티커와 기록은 그대로다
            setAsking({ kind: "failed" });
        }
    };

    const fill = asking.kind === "found" ? goodsRegistration(asking.found) : null;

    const applyFill = async () => {
        if (asking.kind !== "found" || !onFill || !fill?.name) return;
        if (await onFill(fill)) setAsking({ ...asking, used: true });
    };

    const canShare = file ? canShareFile(file) : false;

    const share = async () => {
        if (!file) return;
        const outcome = await shareOrDownload(file, `${name} 스티커`);
        if (outcome === "downloaded") setNotice("그림 파일로 저장했어요.");
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={mask ? "스티커" : "누끼"}
            footer={
                mask ? (
                    <>
                        <Button variant="ghost" size="sm" onClick={onEdit}>
                            누끼 고치기
                        </Button>
                        <Button size="sm" onClick={() => void share()} disabled={!file}>
                            {canShare ? "공유하기" : "그림으로 저장"}
                        </Button>
                    </>
                ) : (
                    <Button size="sm" onClick={onEdit} disabled={!image}>
                        오리기
                    </Button>
                )
            }
        >
            <div className="space-y-3">
                {mask ? (
                    <div
                        className={cn(
                            "checker flex items-center justify-center rounded-nemo p-4",
                            // AI 에게 물어보기가 아래에 있으면 스티커를 낮춰 그 버튼이 첫 화면에 보이게 한다
                            onFill ? "min-h-36" : "min-h-48",
                        )}
                    >
                        {previewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- 기기에서 그린 Blob URL 이라 next/image 로 줄일 것이 없다
                            <img
                                src={previewUrl}
                                alt={`${name} 스티커`}
                                className={cn("w-auto", onFill ? "max-h-[26vh]" : "max-h-[45vh]")}
                            />
                        ) : (
                            <Text size="sm" tone="muted" role="status">
                                {failed ? "스티커를 그리지 못했어요." : "스티커를 그리는 중이에요…"}
                            </Text>
                        )}
                    </div>
                ) : (
                    <>
                        {photoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element -- 기기 Blob URL
                            <img src={photoUrl} alt={name} className="mx-auto max-h-[35vh] w-auto rounded-nemo" />
                        )}
                        <Text size="sm" className="break-keep">
                            {image
                                ? "아직 오리지 않았어요. 물건을 꾹 눌러 오릴 수 있어요."
                                : "사진을 찾지 못했어요."}
                        </Text>
                    </>
                )}
                {mask && (
                    <Text size="xs" tone="muted">
                        바탕이 투명한 그림이에요. 메신저나 SNS에 스티커처럼 붙일 수 있어요.
                    </Text>
                )}
                {notice && (
                    <Text size="xs" role="status">
                        {notice}
                    </Text>
                )}
                {mask && onFill && (
                    <div className="space-y-2 rounded-nemo border border-line px-3 py-3">
                        {asking.kind === "found" ? (
                            <>
                                <InfoRow
                                    label="작품"
                                    value={asking.found.title ?? asking.found.titleOriginal ?? UNSURE}
                                />
                                <InfoRow
                                    label="캐릭터"
                                    value={asking.found.character ?? asking.found.characterOriginal ?? UNSURE}
                                />
                                <InfoRow label="종류" value={asking.found.kind ?? UNSURE} />
                                {asking.found.brand && <InfoRow label="만든 곳" value={asking.found.brand} />}
                                {fill?.name ? (
                                    <Text size="xs" tone="muted">
                                        AI의 답이라 틀릴 수 있어요. 맞으면 등록 칸에 채우세요. 이름은 「{fill.name}」
                                        {fill.category && `, 카테고리는 「${fill.category}」`}
                                        {fill.brandName && `, 브랜드는 「${fill.brandName}」`}
                                        {fill.memoLine && ", 작품·캐릭터(와 원문)는 메모에 적어요"}.
                                    </Text>
                                ) : (
                                    // 이름을 만들 작품·캐릭터를 알아보지 못했다(#501) — 이 창은 이름이 있어야 채운다
                                    <Text size="xs" tone="muted">
                                        이름은 알아보지 못했어요. 직접 적어 주세요.
                                    </Text>
                                )}
                                {asking.used ? (
                                    <Text size="xs" role="status">
                                        {filledNote}
                                    </Text>
                                ) : (
                                    fill?.name && (
                                        <Button variant="secondary" size="sm" onClick={() => void applyFill()}>
                                            등록 칸에 채우기
                                        </Button>
                                    )
                                )}
                            </>
                        ) : !aiAccess ? (
                            // AI 는 로그인한 사람만 쓴다(#324)
                            <AiLoginNotice>로그인하면 AI가 이 물건이 무엇인지 알려 줘요.</AiLoginNotice>
                        ) : (
                            <>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => void ask()}
                                    isLoading={asking.kind === "loading"}
                                    disabled={!file}
                                >
                                    {asking.kind === "loading" ? "물어보는 중…" : "AI에게 물어보기"}
                                </Button>
                                {asking.kind === "unknown" && (
                                    <Text size="xs" role="status">
                                        AI도 잘 모르겠대요. 이름은 직접 적어 주세요.
                                    </Text>
                                )}
                                {asking.kind === "failed" && (
                                    <Text size="xs" role="status">
                                        지금은 물어보지 못했어요. 잠시 뒤 다시 해 보세요.
                                    </Text>
                                )}
                                {asking.kind === "login" && (
                                    <Text size="xs" role="status">
                                        로그인하면 AI에게 물어볼 수 있어요.
                                    </Text>
                                )}
                                <Text size="xs" tone="muted">
                                    누르면 오린 물건 그림만 Google의 AI(Gemini)로 보내 어떤 작품의 어떤 캐릭터인지
                                    물어봐요. 배경과 다른 기록은 보내지 않아요. 보낸 그림은 Google이 서비스를 개선하는
                                    데 쓸 수 있고, 사람이 볼 수도 있어요.
                                </Text>
                            </>
                        )}
                    </div>
                )}
            </div>
        </Modal>
    );
}

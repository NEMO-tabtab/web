"use client";

import { useEffect, useState } from "react";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { stickerFromStored, toPngBlob } from "@/lib/cutout/render";
import { useObjectUrl, useProduct, useProductImages } from "@/lib/db/hooks";
import { UNNAMED } from "@/lib/quickAdd";
import { canShareFile, shareOrDownload, stickerFileName } from "@/lib/share";

export interface StickerSheetProps {
    open: boolean;
    onClose: () => void;
    productId: string;
    imageId: string;
    /** 누끼 고치기(또는 아직 안 오렸으면 손으로 오리기)로 넘어간다 */
    onEdit: () => void;
}

/**
 * 누끼 스티커 창(#273). 스티커를 크게 보여 주고 공유하거나 고친다.
 * 공유하는 그림은 바탕이 투명한 PNG(흰 테두리·먹선)다 — 메신저에서 스티커처럼 쓰이게.
 * 브라우저는 누른 그 순간에만 공유 창을 열어 주므로 창을 열 때 그림을 미리 만들어 둔다.
 */
export function StickerSheet({ open, onClose, productId, imageId, onEdit }: StickerSheetProps) {
    const product = useProduct(open ? productId : null);
    const images = useProductImages(open ? productId : null);
    const image = images?.find((each) => each.id === imageId);
    const [file, setFile] = useState<File | null>(null);
    const [failed, setFailed] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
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
                        손으로 오리기
                    </Button>
                )
            }
        >
            <div className="space-y-3">
                {mask ? (
                    <div className="checker flex min-h-48 items-center justify-center rounded-nemo p-4">
                        {previewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- 기기에서 그린 Blob URL 이라 next/image 로 줄일 것이 없다
                            <img src={previewUrl} alt={`${name} 스티커`} className="max-h-[45vh] w-auto" />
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
                        <Text size="sm">
                            {image
                                ? "아직 오리지 않았어요. 물건 둘레를 손으로 그려 오릴 수 있어요."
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
            </div>
        </Modal>
    );
}

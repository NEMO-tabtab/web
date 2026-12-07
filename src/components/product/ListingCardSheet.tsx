"use client";

import { useEffect, useState } from "react";

import { Button, Text } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { useObjectUrl } from "@/lib/db/hooks";
import { buildListingCard, type ListingCardSource } from "@/lib/listingCardRender";
import { canShareFile, shareOrDownload } from "@/lib/share";
import { track } from "@/lib/stats";

export interface ListingCardSheetProps {
    /** 카드로 만들 물건. null 이면 닫혀 있다. 열 때 한 번 받아 그린다 — 열려 있는 동안 바뀌어도 다시 그리지 않는다 */
    source: ListingCardSource | null;
    onClose: () => void;
}

/**
 * 판매 카드 창(#363). 보낼 그림을 먼저 보여 주고, 공유하거나 파일로 저장한다.
 * 브라우저는 누른 그 순간에만 공유 창을 열어 주므로 창을 열 때 그림을 미리 만들어 둔다.
 * 그림은 기기에서 그리고 서버로 보내지 않는다. 설명 문장은 두지 않는다(#346).
 */
export function ListingCardSheet({ source, onClose }: ListingCardSheetProps) {
    const [file, setFile] = useState<File | null>(null);
    const [failed, setFailed] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const previewUrl = useObjectUrl(file);

    useEffect(() => {
        setFile(null);
        setFailed(false);
        setNotice(null);
        if (!source) return;
        let alive = true;
        buildListingCard(source)
            .then((built) => {
                if (alive) setFile(built);
            })
            .catch(() => {
                if (alive) setFailed(true);
            });
        return () => {
            alive = false;
        };
    }, [source]);

    const canShare = file ? canShareFile(file) : false;

    const share = async () => {
        if (!file || !source) return;
        const outcome = await shareOrDownload(file, `${source.name.trim() || "물건"} 판매 카드`);
        track("card_shared", { outcome });
        if (outcome === "downloaded") setNotice("그림 파일로 저장했어요.");
    };

    return (
        <Modal
            open={source !== null}
            onClose={onClose}
            title="판매 카드"
            footer={
                <Button size="sm" onClick={() => void share()} disabled={!file}>
                    {canShare ? "공유하기" : "그림으로 저장"}
                </Button>
            }
        >
            <div className="space-y-3">
                {previewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- 기기에서 그린 Blob URL 이라 next/image 로 줄일 것이 없다
                    <img
                        src={previewUrl}
                        alt={`${source?.name.trim() || "물건"} 판매 카드`}
                        className="mx-auto max-h-[60vh] w-auto rounded-nemo border border-line"
                    />
                ) : (
                    <Text size="sm" tone="muted" role="status">
                        {failed ? "카드를 그리지 못했어요." : "카드를 그리는 중이에요…"}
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

"use client";

import { Modal } from "@/components/common/Modal";
import { formatWon } from "@/lib/format";
import { useProducts } from "@/lib/db/hooks";
import type { Series } from "@/lib/shops/schema";

import { SeriesStickers } from "./SeriesStickers";

/** 검색에서 고른 시리즈의 종류를 스티커 칸으로 보여 주는 창(#469) */
export function SeriesDialog({ series, onClose }: { series: Series | null; onClose: () => void }) {
    const products = useProducts();
    const facts = series
        ? [
              series.maker,
              series.price !== undefined ? `${formatWon(series.price)}원` : null,
              series.releasedAt ? `${series.releasedAt} 발매` : null,
          ].filter(Boolean)
        : [];

    return (
        <Modal open={series !== null} onClose={onClose} title={series?.name ?? ""}>
            {series && (
                <>
                    {facts.length > 0 && <p className="text-[13px] text-ink-soft">{facts.join(" · ")}</p>}
                    <SeriesStickers series={series} products={products} />
                </>
            )}
        </Modal>
    );
}

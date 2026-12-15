"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { Button, Checkbox, Icon, Input, Text } from "@/components/common";
import { PriceInput } from "@/components/common/PriceInput";
import { stickerCache } from "@/lib/cutout/stickerCache";
import { useObjectUrl } from "@/lib/db/hooks";
import { priceDisplay } from "@/lib/priceInput";

import type { Draft } from "./useQuickDrafts";

/** 대기 목록 썸네일의 긴 변(px) — 72px 칸의 고해상도 화면까지 */
const THUMB_EDGE = 192;

/** 오린 모양이 있으면 누끼 스티커로, 없으면 사진으로 */
function Thumbnail({ draft, alt }: { draft: Draft; alt: string }) {
    const { id, photo, mask, addedAt } = draft;
    const photoUrl = useObjectUrl(photo);
    const [sticker, setSticker] = useState<string | null>(null);

    useEffect(() => {
        setSticker(null);
        if (!mask) return;
        let alive = true;
        void stickerCache.url({ id, blob: photo, cutout: { mask, createdAt: addedAt } }, THUMB_EDGE).then((url) => {
            if (alive) setSticker(url);
        });
        return () => {
            alive = false;
        };
    }, [id, photo, mask, addedAt]);

    if (sticker) return <Image src={sticker} alt={alt} fill sizes="72px" unoptimized className="object-contain p-1" />;
    if (!photoUrl) return null;
    return <Image src={photoUrl} alt={alt} fill sizes="72px" className="object-cover" />;
}

export interface DraftRowProps {
    draft: Draft;
    /** 0부터. 화면의 "물건 n" */
    index: number;
    /** 시리즈를 골랐으면 이름 칸은 그 시리즈의 종류다 */
    hasSeries: boolean;
    /** AI 로 이름을 채울 수 있는가(로그인했다, #324) — 이름 칸의 안내가 달라진다 */
    aiReady?: boolean;
    /** 함께 넣는 1개 값 — 이 물건의 값 칸이 비면 이 값이 들어간다 */
    commonPrice: string;
    /** 이미 있는 것 같다는 말(막지 않는다) */
    warnings?: string[];
    /** 오리면서 알아본, 이 사진 안의 물건 수(둘 이상일 때만, #495) */
    goods?: number;
    /** 이 사진을 물건마다 나누는 창을 연다. 없으면 나눌 수 없는 사진이다(오리는 도구가 아직 없거나 사진을 남기지 않기로 함) */
    onSplit?: () => void;
    onChange: (change: Partial<Draft>) => void;
    onRemove: () => void;
}

/** 대기 중인 사진 한 줄 — 사진, 이름 칸, 알아낸 것, 이 물건만의 값 */
export function DraftRow({
    draft,
    index,
    hasSeries,
    aiReady = false,
    commonPrice,
    warnings,
    goods,
    onSplit,
    onChange,
    onRemove,
}: DraftRowProps) {
    // 따로 적어 둔 것이 있으면 펼쳐서 보여 준다 — 안 보이는 값이 들어가지 않게
    const [open, setOpen] = useState(() => Boolean(draft.price || draft.purchaseDate) || draft.keepPhoto === false);
    const number = `물건 ${index + 1}`;
    const known = [draft.barcode && `바코드 ${draft.barcode}`, draft.brandName && `브랜드 ${draft.brandName}`]
        .filter(Boolean)
        .join(" · ");

    return (
        <li className="space-y-2">
            <div className="flex items-center gap-3">
                <div className="sticker checker relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-nemo">
                    <Thumbnail draft={draft} alt={`${number} 사진`} />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                    <Input
                        aria-label={hasSeries ? `${number} 종류` : `${number} 이름`}
                        placeholder={
                            hasSeries
                                ? "종류 (몰라도 돼요)"
                                : aiReady
                                  ? "이름 (AI가 채워 줄 수 있어요)"
                                  : "이름 (나중에 적어도 돼요)"
                        }
                        value={draft.name}
                        onChange={(event) => onChange({ name: event.target.value })}
                    />
                    {draft.aiNote && (
                        <Text size="xs" tone="muted">
                            {draft.aiNote}
                        </Text>
                    )}
                    {known && (
                        <Text size="xs" tone="muted" className="font-sans tabular-nums">
                            {known}
                        </Text>
                    )}
                    {warnings?.map((warning) => (
                        <Text key={warning} size="xs" weight="bold" role="status">
                            {warning}
                        </Text>
                    ))}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <button
                            type="button"
                            className="text-xs text-ink-soft underline focus-visible:outline-3 focus-visible:outline-ink"
                            aria-expanded={open}
                            aria-label={`${number} 값·날짜`}
                            onClick={() => setOpen((prev) => !prev)}
                        >
                            값·날짜
                        </button>
                    </div>
                </div>
                <Button
                    variant="ghost"
                    shape="circle"
                    size="sm"
                    aria-label={`${number} 빼기`}
                    leftIcon={<Icon name="close" className="text-lg" />}
                    onClick={onRemove}
                />
            </div>
            {onSplit && goods !== undefined && goods >= 2 && (
                <div className="flex items-center justify-between gap-2 rounded-nemo bg-cream px-3 py-2">
                    <Text size="xs" weight="bold" role="status" className="break-keep">
                        이 사진에서 물건 {goods}개를 찾았어요
                    </Text>
                    <Button
                        size="sm"
                        variant="secondary"
                        className="shrink-0"
                        aria-label={`${number} 골라서 나누기`}
                        onClick={onSplit}
                    >
                        골라서 나누기
                    </Button>
                </div>
            )}
            {open && (
                <div className="space-y-2 rounded-nemo bg-cream px-3 py-3">
                    <div className="grid grid-cols-2 gap-2">
                        <PriceInput
                            label="이 물건 값"
                            placeholder={commonPrice ? priceDisplay(commonPrice) : "0"}
                            value={draft.price ?? ""}
                            onValueChange={(digits) => onChange({ price: digits })}
                        />
                        <Input
                            label="구매일"
                            type="date"
                            className="font-sans tabular-nums"
                            value={draft.purchaseDate || draft.addedDay}
                            onChange={(event) => onChange({ purchaseDate: event.target.value })}
                        />
                    </div>
                    <Checkbox
                        label="사진은 남기지 않기"
                        checked={draft.keepPhoto === false}
                        onChange={(event) => onChange({ keepPhoto: !event.target.checked })}
                    />
                    <Text size="xs" tone="muted">
                        주문 화면처럼 이름·주소가 보이는 사진은 남기지 않을 수 있어요.
                    </Text>
                    {/* 물건이 여럿 보이면 위에서 알린다. 못 알아본 사진은 여기서 손으로 연다 */}
                    {onSplit && (
                        <div className="flex items-center justify-between gap-2">
                            <Text size="xs" tone="muted" className="break-keep">
                                한 사진에 물건이 여럿이면 나눠 담을 수 있어요.
                            </Text>
                            <Button
                                size="sm"
                                variant="secondary"
                                className="shrink-0"
                                aria-label={`${number} 여러 개 나누기`}
                                onClick={onSplit}
                            >
                                여러 개 나누기
                            </Button>
                        </div>
                    )}
                </div>
            )}
        </li>
    );
}

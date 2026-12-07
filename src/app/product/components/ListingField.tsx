"use client";

import { Button, Card, Chip, Heading, Input } from "@/components/common";
import type { ListingKind } from "@/lib/db";
import { LISTING_NOTE_MAX } from "@/lib/db/products";

/** 등록·수정 화면에서 입력 중인 내놓기. 가격은 입력 그대로(문자열) 두고 저장할 때 숫자로 바꾼다 */
export interface ListingDraft {
    kind: ListingKind | null;
    price: string;
    note: string;
}

export const EMPTY_LISTING: ListingDraft = { kind: null, price: "", note: "" };

const OPTIONS: readonly { kind: ListingKind | null; label: string }[] = [
    { kind: null, label: "안 내놓음" },
    { kind: "sell", label: "팔아요" },
    { kind: "swap", label: "바꿔요" },
];

const NOTE_PLACEHOLDER: Record<ListingKind, string> = {
    sell: "예: 미개봉",
    swap: "예: 치이카와 구해요",
};

interface ListingFieldProps {
    value: ListingDraft;
    onChange: (next: ListingDraft) => void;
    /** 주면 내놓기를 정했을 때 '카드 만들기' 버튼이 보인다(#363) */
    onMakeCard?: () => void;
}

/**
 * 등록·수정 화면의 "내놓기" 칸(#362, 결정 기록 0015) — 이 물건을 팔지, 바꿀지.
 * 설명 문장은 두지 않는다. 칸 이름과 선택지 이름으로 쓸 수 있게 한다(#346).
 */
export function ListingField({ value, onChange, onMakeCard }: ListingFieldProps) {
    return (
        <Card padding="sm" className="space-y-4">
            <Heading level={3} as="h2">
                내놓기
            </Heading>
            <div className="flex flex-wrap gap-2" role="group" aria-label="내놓기">
                {OPTIONS.map((option) => (
                    <Chip
                        key={option.label}
                        selected={value.kind === option.kind}
                        aria-pressed={value.kind === option.kind}
                        onClick={() => onChange({ ...value, kind: option.kind })}
                    >
                        {option.label}
                    </Chip>
                ))}
            </div>

            {value.kind === "sell" && (
                <Input
                    label="희망 가격"
                    placeholder="0"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    className="font-sans tabular-nums"
                    icon={<span className="font-bold text-ink-soft">₩</span>}
                    value={value.price}
                    onChange={(event) => onChange({ ...value, price: event.target.value })}
                />
            )}

            {value.kind && (
                <Input
                    label="메모"
                    placeholder={NOTE_PLACEHOLDER[value.kind]}
                    maxLength={LISTING_NOTE_MAX}
                    value={value.note}
                    onChange={(event) => onChange({ ...value, note: event.target.value })}
                />
            )}

            {value.kind && onMakeCard && (
                <Button type="button" variant="secondary" shape="pill" size="sm" onClick={onMakeCard}>
                    카드 만들기
                </Button>
            )}
        </Card>
    );
}

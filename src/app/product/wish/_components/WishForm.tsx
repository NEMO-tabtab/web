"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";

import { ActionBar, Button, Icon, Input, Text, Textarea } from "@/components/common";
import { PriceInput } from "@/components/common/PriceInput";
import { SeriesField } from "@/app/product/components/SeriesField";
import { useSession } from "@/lib/auth/useSession";
import type { Wish } from "@/lib/db";
import { useProducts } from "@/lib/db/hooks";
import type { WishInput } from "@/lib/db/wishes";
import { compressImage } from "@/lib/image";
import { photoMaxBytesFor, photoScreenMessage } from "@/lib/quota/photoLimit";
import { mySeries, toCatalog } from "@/lib/series";
import { isBadLink, normalizeLink } from "@/lib/wish/link";
import { useLinkImageOn } from "@/lib/wish/linkImage";

import { WishArt } from "./WishArt";

const toFields = (wish: Wish | undefined) => ({
    name: wish?.name ?? "",
    work: wish?.work ?? "",
    seriesName: wish?.catalog?.seriesName ?? "",
    variantName: wish?.catalog?.variantName ?? "",
    price: wish?.expectedPrice ? String(wish.expectedPrice) : "",
    link: wish?.link ?? "",
    place: wish?.place ?? "",
    memo: wish?.memo ?? "",
});

export interface WishFormProps {
    /** 고칠 찜. 없으면 새로 담는 것 */
    wish?: Wish;
    submitLabel: string;
    /** `image` 는 그림을 바꿨을 때만 넘긴다(null = 뺐다) */
    onSubmit: (input: WishInput, image: Blob | null | undefined) => Promise<void>;
    /** 고칠 때 저장 바 바로 위에 놓을 것(찜 지우기 등). 실수로 누르면 곤란한 것은 바 안이 아니라 여기에 둔다 */
    aboveBar?: React.ReactNode;
}

/**
 * 찜을 담고 고치는 칸(#218). 새로 담을 때는 이름 칸만 보이고, 나머지는 펼쳐서 적는다 —
 * 가게에 서서도 몇 초 만에 담을 수 있어야 한다.
 */
export function WishForm({ wish, submitLabel, onSubmit, aboveBar }: WishFormProps) {
    const loggedIn = useSession() !== null;
    const showLinkImage = useLinkImageOn();
    const products = useProducts();
    const suggestions = useMemo(() => mySeries(products ?? []), [products]);

    const [fields, setFields] = useState(() => toFields(wish));
    // undefined = 그림을 건드리지 않았다
    const [image, setImage] = useState<Blob | null | undefined>(undefined);
    const [open, setOpen] = useState(wish !== undefined);
    const [saving, setSaving] = useState(false);
    const [nameError, setNameError] = useState(false);
    const [linkError, setLinkError] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [canPaste, setCanPaste] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);
    const nameInput = useRef<HTMLInputElement>(null);

    useEffect(() => setCanPaste(typeof navigator.clipboard?.read === "function"), []);

    const shownImage = image === undefined ? (wish?.image ?? null) : image;
    const set = (patch: Partial<typeof fields>) => setFields((prev) => ({ ...prev, ...patch }));

    const takeImage = async (file: Blob) => {
        if (file.size > photoMaxBytesFor(loggedIn)) {
            setNotice(photoScreenMessage({ tooLarge: 1, noRoom: 0 }));
            return;
        }
        setNotice(null);
        setImage(await compressImage(file));
    };

    const paste = async () => {
        try {
            for (const item of await navigator.clipboard.read()) {
                const type = item.types.find((each) => each.startsWith("image/"));
                if (type) return await takeImage(await item.getType(type));
            }
            setNotice("복사한 그림이 없어요. 그림을 길게 눌러 복사한 뒤 다시 눌러 주세요.");
        } catch {
            setNotice("붙여넣지 못했어요. '사진에서 고르기'로 넣어 주세요.");
        }
    };

    /** 키보드로 붙여 넣은 그림도 받는다. 글을 붙여 넣는 것은 그대로 둔다 */
    const handlePaste = (event: React.ClipboardEvent) => {
        const file = Array.from(event.clipboardData.files).find((each) => each.type.startsWith("image/"));
        if (!file) return;
        event.preventDefault();
        setOpen(true);
        void takeImage(file);
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (saving) return;
        if (!fields.name.trim()) {
            setNameError(true);
            nameInput.current?.focus();
            return;
        }
        if (isBadLink(fields.link)) {
            setLinkError(true);
            setOpen(true);
            return;
        }

        setSaving(true);
        setNotice(null);
        try {
            await onSubmit(
                {
                    name: fields.name,
                    work: fields.work,
                    catalog: toCatalog(fields.seriesName, fields.variantName, wish?.catalog ?? null),
                    expectedPrice: Number(fields.price) || null,
                    link: fields.link,
                    place: fields.place,
                    memo: fields.memo,
                },
                image,
            );
            // 새로 담았으면 다음 것을 바로 적을 수 있게 비운다
            if (!wish) {
                setFields(toFields(undefined));
                setImage(undefined);
                setOpen(false);
            }
        } catch {
            setNotice("저장하지 못했어요. 저장 공간을 확인하고 다시 눌러 주세요.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <form className="space-y-4" onSubmit={handleSubmit} onPaste={handlePaste} noValidate>
            <Input
                ref={nameInput}
                label="갖고 싶은 것"
                placeholder="예: 하치와레 마스코트"
                value={fields.name}
                onChange={(event) => {
                    setNameError(false);
                    set({ name: event.target.value });
                }}
                error={nameError ? "이름을 적어 주세요." : undefined}
                fullWidth
            />

            {open && (
                <>
                    <Input
                        label="작품"
                        placeholder="예: 치이카와"
                        value={fields.work}
                        onChange={(event) => set({ work: event.target.value })}
                        fullWidth
                    />
                    <SeriesField
                        seriesName={fields.seriesName}
                        onSeriesChange={(seriesName) => set({ seriesName })}
                        variantName={fields.variantName}
                        onVariantChange={(variantName) => set({ variantName })}
                        suggestions={suggestions}
                    />
                    <PriceInput
                        label="예상 가격"
                        value={fields.price}
                        onValueChange={(price) => set({ price })}
                        fullWidth
                    />
                    <Input
                        label="참고 링크"
                        inputMode="url"
                        placeholder="소개 페이지나 판매 글 주소"
                        value={fields.link}
                        onChange={(event) => {
                            setLinkError(false);
                            set({ link: event.target.value });
                        }}
                        error={linkError ? "주소를 다시 확인해 주세요. 비워 두어도 돼요." : undefined}
                        fullWidth
                    />
                    <Input
                        label="파는 곳"
                        placeholder="예: 가챠오션 홍대점"
                        value={fields.place}
                        onChange={(event) => set({ place: event.target.value })}
                        fullWidth
                    />
                    <Textarea
                        label="메모"
                        value={fields.memo}
                        onChange={(event) => set({ memo: event.target.value })}
                        fullWidth
                    />

                    <div>
                        <span className="mb-2 block text-[13px] font-bold text-ink">그림</span>
                        <div className="flex items-start gap-3">
                            <WishArt
                                seed={wish?.id ?? "new-wish"}
                                image={shownImage}
                                link={normalizeLink(fields.link)}
                                showLinkImage={showLinkImage}
                                alt="넣은 그림"
                                className="size-20"
                            />
                            <div className="flex min-w-0 flex-wrap gap-2">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    leftIcon={<Icon name="image" />}
                                    onClick={() => fileInput.current?.click()}
                                >
                                    사진에서 고르기
                                </Button>
                                {canPaste && (
                                    <Button type="button" variant="secondary" size="sm" onClick={() => void paste()}>
                                        붙여넣기
                                    </Button>
                                )}
                                {shownImage && (
                                    <Button type="button" variant="ghost" size="sm" onClick={() => setImage(null)}>
                                        그림 빼기
                                    </Button>
                                )}
                            </div>
                        </div>
                        <Text size="xs" tone="muted" className="mt-2">
                            넣지 않으면 네모 얼굴이 들어가요. 넣은 그림은 이 기기에만 저장돼요.
                        </Text>
                        <input
                            ref={fileInput}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(event) => {
                                const file = event.target.files?.[0];
                                if (file) void takeImage(file);
                                // 같은 파일을 다시 골라도 change 가 나도록 값을 비운다
                                event.target.value = "";
                            }}
                        />
                    </div>
                </>
            )}

            {notice && (
                <Text size="sm" tone="danger" role="alert">
                    {notice}
                </Text>
            )}

            {wish ? (
                <>
                    {aboveBar}
                    {/* 길게 고치므로 저장은 화면 아래에 붙인다(#497). 목록 위에서 이름만 적어 담을 때는 아래 줄 그대로 */}
                    <ActionBar>
                        <Button type="submit" fullWidth size="lg" isLoading={saving} className="font-display text-lg">
                            {submitLabel}
                        </Button>
                    </ActionBar>
                </>
            ) : (
                <div className="flex items-center justify-between gap-3">
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={open}
                        onClick={() => setOpen((prev) => !prev)}
                    >
                        {open ? "접기" : "더 적기 (선택)"}
                    </Button>
                    <Button type="submit" disabled={saving}>
                        {submitLabel}
                    </Button>
                </div>
            )}
        </form>
    );
}

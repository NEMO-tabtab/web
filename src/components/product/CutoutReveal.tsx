"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/common";
import { CutoutEditor } from "@/components/cutout/CutoutEditor";
import { StickerSheet } from "@/components/cutout/StickerSheet";
import { cutOutCovers } from "@/lib/cutout/covers";
import { FIRST_DOWNLOAD_BYTES, isCutterReady, prepareCutter } from "@/lib/cutout/engine";
import { rememberFailed } from "@/lib/cutout/pending";
import { stickerFromStored, toPngBlob } from "@/lib/cutout/render";
import { useObjectUrl, useProductImages } from "@/lib/db/hooks";
import { fillProduct } from "@/lib/db/products";

/** 카드에 띄우는 스티커 수. 나머지도 오려 저장하지만 "+n" 으로만 센다 */
const MAX_SHOWN = 6;
/** 휴대폰 저장 공간 표시와 같은 단위(MiB)로 — 결정 기록 0010 의 "약 19MB" 와 같은 값이다 */
const FIRST_DOWNLOAD_MB = Math.round(FIRST_DOWNLOAD_BYTES / 1024 / 1024);

type Phase =
    | { kind: "checking" }
    /** 모델을 아직 받지 않았다 — 처음 한 번은 사용자가 눌러야 받는다(결정 기록 0010) */
    | { kind: "ask" }
    | { kind: "preparing" }
    | { kind: "cutting"; done: number }
    | { kind: "done" }
    | { kind: "failed" };

interface Shown {
    productId: string;
    imageId: string;
    /** 나타나기까지 기다릴 시간(ms). 만들 때 한 번 정한다 — 다시 그릴 때 바뀌면 이미 나온 스티커가 다시 숨는다 */
    delay: number;
}

export interface CutoutRevealProps {
    /** 방금 등록한 물건들. 등록한 순서대로 */
    productIds: string[];
    /** 기계가 돌고 캡슐이 나올 때까지(ms) — 스티커는 그 뒤에 나타난다 */
    after: number;
}

/**
 * 방금 등록한 물건을 물건 모양대로 오려 스티커로 띄운다(누끼, #262).
 * 이 기기에서 모델을 받은 적이 있으면 저절로 오리고, 없으면 "오려 보기" 버튼 하나만 보인다 — 처음에 약 19MB 를
 * 받아야 해서 모바일 데이터로 모르는 사이에 받지 않게 한다. 오린 모양은 사진 기록에 저장해 다시 오리지 않는다.
 * 못 오린 물건은 조용히 건너뛰고, 하나도 못 오리면 아무것도 보이지 않는다 — 카드는 지금과 같다.
 * 스티커를 누르면 스티커 창이 떠 공유하거나(#273) 손으로 고친다(#263). 스티커는 저장된 기록을 따라 그리므로 고친 모양이 바로 보인다.
 */
export function CutoutReveal({ productIds, after }: CutoutRevealProps) {
    const [phase, setPhase] = useState<Phase>({ kind: "checking" });
    const [shown, setShown] = useState<Shown[]>([]);
    /** 오린 물건 수(이미 오려 둔 것 포함). 화면에 띄우지 않은 것은 "+n" 으로 센다 */
    const [cutCount, setCutCount] = useState(0);
    /** 0 이면 아직 오리지 않는다. 올리면 오리기를 (다시) 시작한다 */
    const [attempt, setAttempt] = useState(0);
    /** 누른 스티커. sheet = 스티커 창(공유), edit = 고치기 창 */
    const [selected, setSelected] = useState<{ item: Shown; mode: "sheet" | "edit" } | null>(null);
    const mountedAt = useRef(performance.now());

    useEffect(() => {
        let alive = true;
        void isCutterReady().then((ready) => {
            if (!alive) return;
            if (ready) setAttempt(1);
            else setPhase({ kind: "ask" });
        });
        return () => {
            alive = false;
        };
    }, []);

    useEffect(() => {
        if (attempt === 0) return;
        // 이 카드가 사라져도 오리기는 멈추지 않는다 — 이어서 다음 물건을 등록하거나 다른 화면으로 가도 뒤에서 계속 오린다(#323).
        // 사라진 카드의 상태는 건드리지 않게 `alive` 로만 가린다
        let alive = true;
        let done = 0;

        void (async () => {
            try {
                if (alive) setPhase({ kind: "preparing" });
                await prepareCutter();
                if (alive) setPhase({ kind: "cutting", done: 0 });
                await cutOutCovers(productIds, {
                    // 못 오린 사진은 목록의 "한꺼번에 오리기"가 다시 세지 않게 적어 둔다(#270)
                    onFail: (imageId) => rememberFailed(imageId),
                    onEach: (cutout) => {
                        done += 1;
                        if (!alive) return;
                        setPhase({ kind: "cutting", done });
                        setCutCount(done);
                        if (done > MAX_SHOWN) return;
                        // 캡슐이 나온 뒤에 나타나게 — 오리기가 그보다 늦게 끝나면 바로 나타난다
                        const delay = Math.max(0, Math.round(after - (performance.now() - mountedAt.current)));
                        setShown((prev) =>
                            prev.some((each) => each.productId === cutout.productId)
                                ? prev
                                : [...prev, { productId: cutout.productId, imageId: cutout.imageId, delay }],
                        );
                    },
                });
                if (alive) setPhase({ kind: "done" });
            } catch {
                // 모델을 받지 못했다(연결 끊김·저장 공간 등). 사진은 그대로이니 알리고 다시 해 볼 수 있게 둔다
                if (alive) setPhase({ kind: "failed" });
            }
        })();

        return () => {
            alive = false;
        };
    }, [attempt, productIds, after]);

    const extra = Math.max(0, cutCount - MAX_SHOWN);

    if (phase.kind === "checking") return null;

    if (phase.kind === "ask") {
        return (
            <div className="flex items-center justify-between gap-3 rounded-nemo bg-cream px-3 py-2">
                <p className="min-w-0 break-keep text-[13px] font-bold">
                    물건만 오려서 스티커로 볼까요?
                    <span className="block font-normal text-ink-soft">
                        처음 한 번 약 {FIRST_DOWNLOAD_MB}MB를 받아요
                    </span>
                </p>
                <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setAttempt(1)}>
                    오려 보기
                </Button>
            </div>
        );
    }

    if (phase.kind === "failed") {
        return (
            <div className="flex items-center justify-between gap-3 rounded-nemo bg-cream px-3 py-2">
                <p className="min-w-0 break-keep text-[13px] font-bold text-danger">
                    지금은 오리지 못했어요. 연결을 확인해 주세요.
                </p>
                <Button size="sm" variant="secondary" className="shrink-0" onClick={() => setAttempt((n) => n + 1)}>
                    다시 해 보기
                </Button>
            </div>
        );
    }

    if (phase.kind === "done" && shown.length === 0) return null;

    return (
        <div className="space-y-1">
            {shown.length > 0 && (
                <ul className="flex flex-wrap items-end gap-2">
                    {shown.map((each) => (
                        <li key={each.productId} className="cutout-pop" style={{ animationDelay: `${each.delay}ms` }}>
                            <StoredSticker {...each} onOpen={() => setSelected({ item: each, mode: "sheet" })} />
                        </li>
                    ))}
                    {extra > 0 && (
                        <li className="self-center font-sans text-[13px] font-bold tabular-nums text-ink-soft">
                            +{extra}
                        </li>
                    )}
                </ul>
            )}
            {(phase.kind === "preparing" || phase.kind === "cutting") && (
                <p className="text-[13px] font-bold text-ink-soft">
                    {phase.kind === "preparing"
                        ? "오릴 준비를 하고 있어요…"
                        : `물건을 오리는 중이에요… ${Math.min(phase.done, productIds.length)}/${productIds.length}`}
                    <span className="block font-normal">다른 일을 해도 뒤에서 계속 오려요</span>
                </p>
            )}
            {phase.kind === "done" && shown.length > 0 && (
                <p className="text-[13px] font-bold text-ink-soft">
                    스티커를 눌러 공유하거나 고치고, 무엇인지 AI에게 물어볼 수 있어요.
                </p>
            )}
            {selected?.mode === "sheet" && (
                <StickerSheet
                    open
                    onClose={() => setSelected(null)}
                    productId={selected.item.productId}
                    imageId={selected.item.imageId}
                    onEdit={() => setSelected({ item: selected.item, mode: "edit" })}
                    onFill={(fill) => fillProduct(selected.item.productId, fill)}
                />
            )}
            {selected?.mode === "edit" && (
                <CutoutEditor
                    open
                    onClose={() => setSelected(null)}
                    productId={selected.item.productId}
                    imageId={selected.item.imageId}
                />
            )}
        </div>
    );
}

/**
 * 저장된 사진과 오린 모양으로 그린 스티커. 기록을 따라가므로 손으로 고치거나 지우면 바로 바뀐다.
 * 오린 모양을 지웠으면 원래 사진을 작게 보여 준다 — 다시 눌러 그릴 수 있게.
 */
function StoredSticker({ productId, imageId, onOpen }: Shown & { onOpen: () => void }) {
    const images = useProductImages(productId);
    const image = images?.find((each) => each.id === imageId);
    const [sticker, setSticker] = useState<Blob | null>(null);
    const stickerUrl = useObjectUrl(sticker);
    const photoUrl = useObjectUrl(image && !image.cutout ? image.blob : null);

    const photo = image?.blob;
    const mask = image?.cutout?.mask;
    useEffect(() => {
        if (!photo || !mask) {
            setSticker(null);
            return;
        }
        let alive = true;
        stickerFromStored(photo, mask)
            .then((canvas) => (canvas ? toPngBlob(canvas) : null))
            .then((blob) => {
                if (alive) setSticker(blob);
            })
            // 스티커를 못 그려도 오린 모양은 저장돼 있다. 이 자리만 비운다
            .catch(() => {
                if (alive) setSticker(null);
            });
        return () => {
            alive = false;
        };
    }, [photo, mask]);

    const url = mask ? stickerUrl : photoUrl;
    if (!url) return null;

    return (
        <button type="button" onClick={onOpen} aria-label="스티커 보기" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- 기기에서 그린 Blob URL 이라 next/image 로 줄일 것이 없다 */}
            <img
                src={url}
                alt={mask ? "방금 등록한 물건을 오린 스티커" : "방금 등록한 물건의 사진"}
                className={mask ? "h-20 w-auto" : "h-14 w-14 rounded-nemo border border-line object-cover"}
            />
        </button>
    );
}

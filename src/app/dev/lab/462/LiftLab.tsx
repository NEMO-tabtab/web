"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button, PageHeader, PageShell, Text } from "@/components/common";
import { ModelGate, type GateState } from "@/components/cutout/ModelGate";
import { maskBox, type Mask } from "@/lib/cutout/mask";
import {
    SAM_DOWNLOAD_BYTES,
    SAM_DOWNLOAD_MB,
    embedImage,
    isSamReady,
    prepareSam,
    samFailureText,
    samStatus,
    segmentWithPoints,
    type SamEmbedding,
    type SamResult,
} from "@/lib/cutout/mobileSam";
import { loadToCanvas, stickerCanvas, toPngBlob } from "@/lib/cutout/render";
import { shareOrDownload, stickerFileName } from "@/lib/share";

import { bySize, nextShape, pickLift, placeSticker, type Spot } from "./lift";
import { LiftSurface, type Lifted } from "./LiftSurface";
import { LIFT_CSS } from "./styles";

type Model = { kind: "checking" } | { kind: "ready" } | GateState;

/** 지금 떠오른 것 — '더 작게·더 크게'와 저장에 쓴다 */
interface Found {
    spot: Spot;
    result: SamResult;
    /** 후보 번호를 작은 것부터 */
    order: number[];
    index: number;
    /** 저장할 스티커 파일. 브라우저는 누른 순간에만 공유 창을 열어 주므로 미리 만들어 둔다 */
    file: File;
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}초`;

export default function LiftLab() {
    const [model, setModel] = useState<Model>({ kind: "checking" });
    const [source, setSource] = useState<HTMLCanvasElement | null>(null);
    /** 사진을 읽는 데 걸린 시간. 아직 읽는 중이면 null */
    const [readMs, setReadMs] = useState<number | null>(null);
    /** 누른 뒤 떠오를 때까지 걸린 시간 */
    const [pickMs, setPickMs] = useState<number | null>(null);
    const [waiting, setWaiting] = useState<Spot | null>(null);
    const [lifted, setLifted] = useState<Lifted | null>(null);
    const [found, setFound] = useState<Found | null>(null);
    const [message, setMessage] = useState<string | null>(null);
    const embedding = useRef<Promise<SamEmbedding> | null>(null);
    /** 가장 마지막에 시작한 일의 번호. 늦게 끝난 예전 일의 결과는 버린다 */
    const turn = useRef(0);
    const stickerUrl = useRef<string | null>(null);

    /** 떠오른 것을 내려놓고, 하던 일이 있으면 그 결과를 버리게 한다 */
    const drop = useCallback(() => {
        turn.current += 1;
        setLifted(null);
        setFound(null);
        setWaiting(null);
        if (stickerUrl.current) URL.revokeObjectURL(stickerUrl.current);
        stickerUrl.current = null;
    }, []);
    useEffect(
        () => () => {
            if (stickerUrl.current) URL.revokeObjectURL(stickerUrl.current);
        },
        [],
    );

    const download = useCallback(async () => {
        setModel({ kind: "downloading", loaded: 0, total: SAM_DOWNLOAD_BYTES });
        try {
            await prepareSam((loaded, total) => setModel({ kind: "downloading", loaded, total }));
            setModel({ kind: "ready" });
        } catch (error) {
            setModel({ kind: "failed", text: samFailureText(error) });
        }
    }, []);

    // 받아 둔 기기면 바로 준비하고, 아니면 크기를 알리고 누를 때까지 기다린다(앱의 누끼 창과 같다)
    useEffect(() => {
        let gone = false;
        void (async () => {
            const have = samStatus() !== "idle" || (await isSamReady());
            if (gone) return;
            if (have) void download();
            else setModel({ kind: "ask" });
        })();
        return () => {
            gone = true;
        };
    }, [download]);

    // 사진을 고르면 누르기 전에 미리 읽어 둔다 — 느린 부분을 앞당겨 두면 누른 뒤에는 바로 떠오른다
    useEffect(() => {
        if (!source || model.kind !== "ready") return;
        const reading = embedImage(source);
        embedding.current = reading;
        setReadMs(null);
        reading.then(
            (done) => {
                if (embedding.current === reading) setReadMs(done.ms);
            },
            (error) => {
                if (embedding.current !== reading) return;
                embedding.current = null;
                setMessage(samFailureText(error));
            },
        );
    }, [source, model.kind]);

    const pickPhoto = async (file: File) => {
        drop();
        setMessage(null);
        setReadMs(null);
        setPickMs(null);
        embedding.current = null;
        try {
            setSource(await loadToCanvas(file));
        } catch {
            setMessage("사진을 읽지 못했어요. 다른 사진을 골라 주세요.");
        }
    };

    /** 모양 하나를 스티커로 만들어 띄운다. 그 사이에 다른 일이 시작됐으면 false */
    const show = async (mine: number, photo: HTMLCanvasElement, mask: Mask, next: Omit<Found, "file">) => {
        const sticker = stickerCanvas(photo, mask);
        const box = maskBox(mask);
        if (!sticker || !box) return false;
        const blob = await toPngBlob(sticker);
        if (turn.current !== mine) return false;
        if (stickerUrl.current) URL.revokeObjectURL(stickerUrl.current);
        stickerUrl.current = URL.createObjectURL(blob);
        setLifted({ key: mine, url: stickerUrl.current, place: placeSticker(box, sticker, photo) });
        setFound({ ...next, file: new File([blob], stickerFileName("", new Date()), { type: "image/png" }) });
        return true;
    };

    const hold = async (spot: Spot) => {
        if (!source) return;
        const reading = embedding.current;
        if (!reading) {
            setMessage(
                model.kind === "ready"
                    ? "사진을 읽지 못했어요. 사진을 다시 골라 주세요."
                    : "먼저 위의 '받고 시작하기'를 눌러 주세요.",
            );
            return;
        }
        drop();
        const mine = turn.current;
        navigator.vibrate?.(15);
        setMessage(null);
        setWaiting(spot);
        const startedAt = performance.now();
        try {
            const result = await segmentWithPoints(await reading, [{ ...spot, label: 1 }]);
            if (turn.current !== mine) return;
            const picked = pickLift(result.candidates, result.ious, spot);
            if (!picked) {
                setMessage("여기에서는 물건을 찾지 못했어요. 물건 위를 꾹 눌러 주세요.");
                setWaiting(null);
                return;
            }
            const order = bySize(result.candidates);
            if (await show(mine, source, picked.mask, { spot, result, order, index: picked.index })) {
                setPickMs(performance.now() - startedAt);
                setWaiting(null);
            }
        } catch (error) {
            if (turn.current !== mine) return;
            setMessage(samFailureText(error));
            setWaiting(null);
        }
    };

    const resize = async (step: 1 | -1) => {
        if (!source || !found) return;
        const next = nextShape(found.result.candidates, found.order, found.index, step, found.spot);
        if (!next) {
            setMessage(step === 1 ? "이보다 크게 잡은 모양은 없어요." : "이보다 작게 잡은 모양은 없어요.");
            return;
        }
        setMessage(null);
        turn.current += 1;
        await show(turn.current, source, next.mask, { ...found, index: next.index });
    };

    const save = async () => {
        if (!found) return;
        if ((await shareOrDownload(found.file, "NEMO 스티커")) === "downloaded") setMessage("스티커를 내려받았어요.");
    };

    const status = !source
        ? null
        : waiting
          ? readMs === null
              ? "사진을 읽는 중이에요. 다 읽으면 바로 떠올라요."
              : "떠올리는 중이에요…"
          : lifted
            ? null
            : model.kind !== "ready"
              ? null
              : readMs === null
                ? "사진을 읽는 중이에요…"
                : "물건을 꾹 눌러 보세요.";

    return (
        <PageShell className="space-y-4">
            <style>{LIFT_CSS}</style>
            <PageHeader
                title="꾹 눌러 스티커 (#462)"
                description="사진 속 물건을 꾹 누르면 그 물건만 떠올라요. 사진은 이 화면 안에서만 쓰고 어디로도 보내지 않아요."
                backHref="/dev/lab"
            />

            {model.kind !== "ready" && model.kind !== "checking" && (
                <ModelGate
                    state={model}
                    title={`꾹 눌러 오리려면 처음 한 번 약 ${SAM_DOWNLOAD_MB}MB를 받아요.`}
                    note="한 번 받으면 다시 받지 않아요. 모바일 데이터라면 Wi-Fi에서 받는 것을 권해요."
                    actionLabel="받고 시작하기"
                    onStart={() => void download()}
                />
            )}

            <label className="sticker-press bg-paper rounded-nemo inline-block cursor-pointer px-4 py-2 text-sm font-bold">
                {source ? "다른 사진 고르기" : "사진 고르기"}
                <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    aria-label="사진 고르기"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        // 같은 사진을 다시 골라도 바뀐 것으로 치게 비운다
                        event.target.value = "";
                        if (file) void pickPhoto(file);
                    }}
                />
            </label>

            {source && (
                <div className="space-y-3">
                    <LiftSurface
                        source={source}
                        lifted={lifted}
                        waiting={waiting}
                        onHold={(spot) => void hold(spot)}
                        onTap={() => {
                            if (lifted) {
                                drop();
                                setMessage(null);
                            } else setMessage("짧게 누르지 말고 꾹 눌러 주세요.");
                        }}
                    />
                    <Text size="sm" role="status" className="min-h-5 text-center break-keep">
                        {message ?? status}
                    </Text>
                    {found && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                            <Button onClick={() => void save()}>스티커로 저장</Button>
                            <Button variant="ghost" onClick={() => void resize(-1)}>
                                더 작게
                            </Button>
                            <Button variant="ghost" onClick={() => void resize(1)}>
                                더 크게
                            </Button>
                        </div>
                    )}
                    {readMs !== null && (
                        <Text size="xs" tone="muted" className="text-center" data-testid="times">
                            사진 읽기 {seconds(readMs)}
                            {pickMs !== null && ` · 누른 뒤 ${seconds(pickMs)}`}
                        </Text>
                    )}
                </div>
            )}
        </PageShell>
    );
}

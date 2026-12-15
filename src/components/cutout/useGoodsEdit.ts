"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { addCandidate, candidateAt, removeCandidate, type Candidate, type Found } from "@/lib/cutout/goods";
import { pickLift, type Spot } from "@/lib/cutout/lift";
import { createLongPress } from "@/lib/cutout/longPress";
import { resizeMask } from "@/lib/cutout/mask";
import {
    SAM_DOWNLOAD_BYTES,
    embedImage,
    isSamReady,
    prepareSam,
    samFailureText,
    samStatus,
    segmentWithPoints,
    type SamEmbedding,
} from "@/lib/cutout/mobileSam";
import { readEnv } from "@/lib/models/env";
import { decidePrefetch } from "@/lib/models/policy";

import type { GateState } from "./ModelGate";

/** 되돌릴 수 있는 고치기의 수 */
const HISTORY_LIMIT = 30;

/** 사진을 꾹 눌러 찾는 모델이 읽은 결과를 사진(캔버스)마다 한 번만 만든다 — 읽기는 느리다 */
const embeddings = new WeakMap<HTMLCanvasElement, Promise<SamEmbedding>>();

function embeddingOf(source: HTMLCanvasElement): Promise<SamEmbedding> {
    let found = embeddings.get(source);
    if (!found) {
        found = embedImage(source);
        embeddings.set(source, found);
        // 실패하면 다음에 다시 해 볼 수 있게 잊는다
        found.catch(() => embeddings.delete(source));
    }
    return found;
}

/**
 * 찾은 물건을 손으로 고르고 고치는 상태(#483). 빠른 등록의 나누기 창과 시험 화면이 함께 쓴다.
 * - 번호를 짧게 눌러 켜고 끈다(처음에는 모두 고른 상태)
 * - 사진을 꾹 누르면: 찾은 물건 위면 지우고, 빈 곳이면 그 자리의 물건을 찾아 더한다(#462 의 MobileSAM)
 * - 고친 것은 되돌릴 수 있다. `base`(처음 찾은 결과)가 바뀌면 고친 것은 지우고 처음부터 시작한다
 */
export function useGoodsEdit(base: Found | null, source: HTMLCanvasElement | null) {
    const [off, setOff] = useState<ReadonlySet<number>>(new Set());
    const [edited, setEdited] = useState<Found | null>(null);
    const [history, setHistory] = useState<(Found | null)[]>([]);
    const [note, setNote] = useState<string | null>(null);
    /** 지금 누르고 있는 자리와, 찾고 있는 자리 */
    const [pressing, setPressing] = useState<Spot | null>(null);
    const [waiting, setWaiting] = useState<Spot | null>(null);
    /** 모델을 받아야 하면 그 안내 — 꾹 누른 자리는 받은 뒤에 이어서 찾는다 */
    const [gate, setGate] = useState<GateState | null>(null);
    const askedSpot = useRef<Spot | null>(null);
    /** 가장 마지막에 시작한 찾기의 번호. 늦게 끝난 예전 찾기의 결과는 버린다 */
    const turn = useRef(0);
    /** 꾹 누른 직후에 손을 뗄 때 번호 단추가 눌린 것으로 세지 않게 한다 */
    const suppressClick = useRef(false);
    const spot = useRef<Spot>({ x: 0.5, y: 0.5 });
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const found = edited ?? base;

    // 처음 찾은 결과가 새로 정해지면(사진·기준을 바꿈) 고친 것은 지우고 모두 고른 상태로 시작한다
    useEffect(() => {
        setOff(new Set());
        setEdited(null);
        setHistory([]);
        setNote(null);
        setGate(null);
        askedSpot.current = null;
        turn.current += 1;
    }, [base]);

    /** 화면에 보이는 번호 — 읽는 순서의 자리. 아이디는 고쳐도 그대로라서 따로 센다 */
    const numberOf = useMemo(() => new Map((found?.candidates ?? []).map((c, i) => [c.id, i + 1])), [found]);

    // 이벤트와 비동기 일 안에서 가장 새 값을 읽으려고 ref 에 담아 둔다
    const latest = useRef({ found, source, waiting });
    useEffect(() => {
        latest.current = { found, source, waiting };
    });

    const selected = useMemo(
        () => new Set((found?.candidates ?? []).map((c) => c.id).filter((id) => !off.has(id))),
        [found, off],
    );

    const toggle = (id: number) => {
        // 꾹 누른 뒤에 손을 떼며 생긴 눌림은 번호를 켜고 끄는 것으로 세지 않는다
        if (suppressClick.current) {
            suppressClick.current = false;
            return;
        }
        setOff((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    /** 고친 결과를 받아들이고, 직전 모습을 되돌리기에 쌓는다 */
    const commit = (next: Found) => {
        setHistory((prev) => [...prev.slice(-(HISTORY_LIMIT - 1)), edited]);
        setEdited(next);
    };

    const remove = (candidate: Candidate) => {
        if (!found) return;
        commit(removeCandidate(found, candidate.id));
        setNote(`${numberOf.get(candidate.id)}번을 지웠어요. 잘못 지웠으면 '되돌리기'를 눌러 주세요.`);
    };

    const undo = () => {
        const previous = history[history.length - 1];
        if (previous === undefined) return;
        setHistory(history.slice(0, -1));
        setEdited(previous);
        setNote("방금 고친 것을 되돌렸어요.");
    };

    const resetEdits = () => {
        setEdited(null);
        setHistory([]);
        setNote("고친 것을 모두 지우고 처음 찾은 결과로 돌아왔어요.");
    };

    /** 빈 곳의 물건을 찾아 더한다. 모델이 없으면 받는다(Wi-Fi 이거나 사용자가 허락했을 때만) */
    const addAt = async (at: Spot, accepted: boolean) => {
        const photo = latest.current.source;
        if (!photo) return;
        turn.current += 1;
        const mine = turn.current;
        setWaiting(at);
        setNote(null);
        try {
            if (!(await isSamReady())) {
                const auto =
                    accepted || samStatus() === "loading" || decidePrefetch(await readEnv(), SAM_DOWNLOAD_BYTES).run;
                if (!auto) {
                    askedSpot.current = at;
                    setGate({ kind: "ask" });
                    return;
                }
                setGate({ kind: "downloading", loaded: 0, total: SAM_DOWNLOAD_BYTES });
                try {
                    await prepareSam((loaded, total) => {
                        if (mounted.current && turn.current === mine) setGate({ kind: "downloading", loaded, total });
                    });
                } catch (error) {
                    askedSpot.current = at;
                    if (mounted.current) setGate({ kind: "failed", text: samFailureText(error) });
                    return;
                }
                if (mounted.current) setGate(null);
                askedSpot.current = null;
            }
            if (!mounted.current || turn.current !== mine) return;
            setNote("사진을 읽는 중이에요… 처음 한 번은 몇 초 걸려요.");
            const result = await segmentWithPoints(await embeddingOf(photo), [{ ...at, label: 1 }]);
            if (!mounted.current || turn.current !== mine) return;
            const picked = pickLift(result.candidates, result.ious, at);
            // 고치는 사이에 다른 고침이 있었을 수 있으니, 가장 새 결과 위에 더한다
            const current = latest.current.found;
            const added =
                picked && current
                    ? addCandidate(current, resizeMask(picked.mask, current.width, current.height))
                    : null;
            if (!added) {
                setNote("여기에서는 물건을 찾지 못했어요. 물건 위를 꾹 눌러 주세요.");
                return;
            }
            commit(added.found);
            const number = added.found.candidates.findIndex((c) => c.id === added.id) + 1;
            setNote(`${number}번으로 더했어요. 마음에 안 들면 '되돌리기'를 눌러 주세요.`);
        } catch (error) {
            if (mounted.current && turn.current === mine) setNote(samFailureText(error));
        } finally {
            if (mounted.current && turn.current === mine) setWaiting(null);
        }
    };

    /** 꾹 눌렀다. 찾은 물건 위면 그 물건을 지우고, 빈 곳이면 그 자리의 물건을 찾아 더한다 */
    const correct = async (at: Spot) => {
        const { found: current, source: photo, waiting: busy } = latest.current;
        if (!current || !photo || busy) return;
        navigator.vibrate?.(15);
        const hit = candidateAt(current, at);
        if (hit) {
            remove(hit);
            return;
        }
        await addAt(at, false);
    };

    /** 모델 받기 안내의 '받고 시작하기'·'다시 해 보기' */
    const startDownload = () => {
        const at = askedSpot.current;
        if (at) void addAt(at, true);
    };

    const handlers = useRef({ correct });
    useEffect(() => {
        handlers.current = { correct };
    });
    const [press] = useState(() =>
        createLongPress({
            onStart: () => setPressing(spot.current),
            onHold: () => {
                setPressing(null);
                suppressClick.current = true;
                void handlers.current.correct(spot.current);
            },
            onEnd: () => setPressing(null),
        }),
    );
    useEffect(() => () => press.cancel(), [press]);

    /**
     * 손을 뗀 뒤에 따라오는 눌림(click)이 번호 단추를 눌렀다고 세어지지 않게 막은 것을, 그 눌림이 지나간 뒤에 푼다.
     * 풀지 않으면 꾹 눌러 지운 직후의 눌림이 오지 않았을 때(단추가 사라졌거나 다른 자리에서 뗌) 다음 진짜 눌림이 삼켜진다
     */
    const releaseClick = () => {
        window.setTimeout(() => {
            suppressClick.current = false;
        }, 50);
    };

    /** 사진 면(상자)에 펼쳐 붙이는 손가락 처리 */
    const surfaceProps = {
        onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
            if (event.button !== 0) return;
            suppressClick.current = false;
            const rect = event.currentTarget.getBoundingClientRect();
            spot.current = {
                x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
                y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
            };
            press.down(event.pointerId, event.clientX, event.clientY);
        },
        onPointerMove: (event: React.PointerEvent<HTMLElement>) =>
            press.move(event.pointerId, event.clientX, event.clientY),
        onPointerUp: (event: React.PointerEvent<HTMLElement>) => {
            press.up(event.pointerId);
            releaseClick();
        },
        onPointerCancel: () => {
            press.cancel();
            releaseClick();
        },
        onContextMenu: (event: React.MouseEvent<HTMLElement>) => event.preventDefault(),
    };

    return {
        found,
        /** 손으로 고친 것이 있다 */
        edited: edited !== null,
        canUndo: history.length > 0,
        note,
        off,
        setOff,
        selected,
        numberOf,
        toggle,
        remove,
        undo,
        resetEdits,
        pressing,
        waiting,
        gate,
        startDownload,
        surfaceProps,
    };
}

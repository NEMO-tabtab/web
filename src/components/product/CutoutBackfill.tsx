"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/common";
import { cutOutCovers } from "@/lib/cutout/covers";
import { FIRST_DOWNLOAD_BYTES, isCutterReady, prepareCutter } from "@/lib/cutout/engine";
import { dismissOffer, pendingCutouts, readFailed, rememberFailed, shouldOffer } from "@/lib/cutout/pending";
import { useProductCovers } from "@/lib/db/hooks";

/** 휴대폰 저장 공간 표시와 같은 단위(MiB)로 — 결정 기록 0010 의 "약 19MB" 와 같은 값이다 */
const FIRST_DOWNLOAD_MB = Math.round(FIRST_DOWNLOAD_BYTES / 1024 / 1024);

type Phase =
    | { kind: "idle" }
    | { kind: "preparing" }
    | { kind: "cutting"; done: number; total: number }
    | { kind: "failed" };

/**
 * 이미 등록한 물건의 사진을 한꺼번에 오린다(#270). 물건 목록 위에 한 줄로 놓인다.
 * 사진은 있는데 아직 오리지 않은 물건이 있을 때만 보인다. 다 오리면(또는 못 오린 사진만 남으면) 사라진다.
 * 닫으면 그때보다 오리지 않은 물건이 늘 때까지 다시 보이지 않는다.
 */
export function CutoutBackfill() {
    const covers = useProductCovers();
    /** 못 오린 사진 — 오리는 동안 늘어나므로 상태로 들고 있다 */
    const [failed, setFailed] = useState<Set<string>>(() => new Set());
    const [ready, setReady] = useState<boolean | null>(null);
    const [phase, setPhase] = useState<Phase>({ kind: "idle" });
    const [dismissed, setDismissed] = useState(false);
    const controller = useRef<AbortController | null>(null);

    // 기기 저장소는 화면이 뜬 뒤에야 읽는다
    useEffect(() => {
        setFailed(readFailed());
        void isCutterReady().then(setReady);
        // 화면을 떠나도 오리기는 멈추지 않는다(#323). 멈추는 것은 "멈추기"를 눌렀을 때뿐이다
    }, []);

    const pending = useMemo(() => (covers ? pendingCutouts(covers, failed) : []), [covers, failed]);
    const offered = useMemo(() => !dismissed && shouldOffer(pending.length), [dismissed, pending.length]);
    const busy = phase.kind === "preparing" || phase.kind === "cutting";

    if (ready === null || (!busy && phase.kind !== "failed" && !offered)) return null;

    const start = async () => {
        const run = new AbortController();
        controller.current = run;
        const ids = pending;
        let done = 0;
        try {
            setPhase({ kind: "preparing" });
            await prepareCutter();
            setReady(true);
            setPhase({ kind: "cutting", done: 0, total: ids.length });
            await cutOutCovers(ids, {
                signal: run.signal,
                onEach: () => setPhase({ kind: "cutting", done: ++done, total: ids.length }),
                onFail: (imageId) => {
                    rememberFailed(imageId);
                    setFailed((prev) => new Set(prev).add(imageId));
                    setPhase({ kind: "cutting", done: ++done, total: ids.length });
                },
            });
            setPhase({ kind: "idle" });
        } catch {
            // 모델을 받지 못했다(연결 끊김·저장 공간 등). 알리고 다시 해 볼 수 있게 둔다
            if (!run.signal.aborted) setPhase({ kind: "failed" });
        }
    };

    const stop = () => {
        controller.current?.abort();
        setPhase({ kind: "idle" });
    };

    const close = () => {
        dismissOffer(pending.length);
        setDismissed(true);
    };

    return (
        <div className="flex items-center justify-between gap-3 rounded-nemo bg-cream px-3 py-2" role="status">
            <p className="min-w-0 break-keep text-[13px] font-bold">
                {phase.kind === "preparing" && "오릴 준비를 하고 있어요…"}
                {phase.kind === "cutting" && (
                    <>
                        물건을 오리는 중이에요…{" "}
                        <span className="font-sans tabular-nums">
                            {Math.min(phase.done, phase.total)}/{phase.total}
                        </span>
                    </>
                )}
                {phase.kind === "failed" && (
                    <span className="text-danger">지금은 오리지 못했어요. 연결을 확인해 주세요.</span>
                )}
                {phase.kind === "idle" && (
                    <>
                        사진이 있는 물건 <span className="font-sans tabular-nums">{pending.length}</span>개를 아직
                        오리지 않았어요
                        <span className="block font-normal text-ink-soft">
                            {ready
                                ? "오리면 목록에서 스티커로 보여요"
                                : `처음 한 번 약 ${FIRST_DOWNLOAD_MB}MB를 받아요`}
                        </span>
                    </>
                )}
            </p>
            <div className="flex shrink-0 items-center gap-1">
                {busy ? (
                    <Button size="sm" variant="ghost" onClick={stop}>
                        멈추기
                    </Button>
                ) : (
                    <>
                        <Button size="sm" variant="ghost" onClick={close}>
                            괜찮아요
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => void start()}>
                            {phase.kind === "failed" ? "다시 해 보기" : "오리기"}
                        </Button>
                    </>
                )}
            </div>
        </div>
    );
}

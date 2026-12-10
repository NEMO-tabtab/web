"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { Button, Checkbox, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";
import { Nemo, NemoSymbol } from "@/components/nemo/Nemo";

import { GACHA_CSS } from "./gachaStyles";
import GachaLayer from "./GachaScenes";
import {
    FRAME_MS,
    LEAVES,
    MOTION_GROUPS,
    NOD_FRAMES,
    SLOW_FACTOR,
    isGachaMotion,
    leaveInfo,
    motionInfo,
    motionsIn,
    planFor,
    scaled,
    type LeaveId,
    type MotionId,
} from "./motions";
import QuickLab from "./QuickLab";
import { LAB_CSS } from "./styles";
import { useSystemReducedMotion } from "./useReducedMotion";

/** idle 저장 전 → saving 움직임 → holding 잠깐 머무름 → leaving 이전 화면으로 넘어감 → done 목록 */
type Phase = "idle" | "saving" | "holding" | "leaving" | "done";

const PHASE_TEXT: Record<Phase, string> = {
    idle: "‘저장’을 눌러 보세요.",
    saving: "저장하는 중이에요.",
    holding: "저장했어요.",
    leaving: "목록으로 넘어가는 중이에요.",
    done: "목록으로 넘어왔어요. 처음으로 돌아가 다시 볼 수 있어요.",
};

/** 시험용으로 쓰는 가짜 물건 — 아무것도 저장하지 않는다 */
const FAKE_ROWS = ["캔뱃지", "인형 키링", "미니 피규어"] as const;

function CapsuleDrawing() {
    return (
        <svg
            width="40"
            height="40"
            viewBox="0 0 40 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            aria-hidden="true"
        >
            <circle cx="20" cy="20" r="13" />
            <path d="M7 20h26" />
            <path d="M24 12.5q3 1.5 4 4.5" />
        </svg>
    );
}

export default function SaveMotionLab() {
    const [motion, setMotion] = useState<MotionId>("stamp");
    const [leave, setLeave] = useState<LeaveId>("slide");
    const [forceReduced, setForceReduced] = useState(false);
    const [slow, setSlow] = useState(false);
    const [phase, setPhase] = useState<Phase>("idle");
    const [frame, setFrame] = useState(0);
    const timers = useRef<number[]>([]);

    const systemReduced = useSystemReducedMotion();
    const reduced = systemReduced || forceReduced;
    const plan = planFor(motion, leave, reduced);
    const info = motionInfo(motion);
    const slowFactor = slow ? SLOW_FACTOR : 1;
    const busy = phase === "saving" || phase === "holding" || phase === "leaving";

    const clearTimers = () => {
        timers.current.splice(0).forEach((id) => window.clearTimeout(id));
    };
    useEffect(() => {
        const pending = timers.current;
        return () => {
            pending.splice(0).forEach((id) => window.clearTimeout(id));
        };
    }, []);

    // 네모 끄덕: 초당 8장으로 장면을 바꾼다. 움직임이 도는 동안만 돌고, 끝나면 마지막 장면에 머문다
    useEffect(() => {
        if (phase !== "saving" || motion !== "nod" || reduced) return;
        const id = window.setInterval(
            () => setFrame((index) => Math.min(index + 1, NOD_FRAMES.length - 1)),
            scaled(FRAME_MS, slow),
        );
        return () => window.clearInterval(id);
    }, [phase, motion, reduced, slow]);

    const reset = () => {
        clearTimers();
        setFrame(0);
        setPhase("idle");
    };

    const later = (ms: number, next: Phase) => {
        timers.current.push(window.setTimeout(() => setPhase(next), scaled(ms, slow)));
    };

    const save = () => {
        if (phase !== "idle") return;
        clearTimers();
        setFrame(0);
        if (plan.totalMs === 0) {
            // 지금처럼 — 아무것도 없이 바로 목록
            setPhase("done");
            return;
        }
        setPhase(plan.motionMs > 0 ? "saving" : "holding");
        let at = 0;
        if (plan.motionMs > 0) {
            at += plan.motionMs;
            later(at, "holding");
        }
        at += plan.holdMs;
        if (plan.leaveMs > 0) {
            later(at, "leaving");
            at += plan.leaveMs;
        }
        later(at, "done");
    };

    // 고르는 것을 바꾸면 처음으로 돌아가 새 설정으로 다시 눌러 볼 수 있게 한다
    const change = (apply: () => void) => {
        reset();
        apply();
    };

    const timeline =
        plan.totalMs === 0
            ? "바로 넘어가요 (0ms)"
            : reduced
              ? `움직임 없이 ‘저장했어요’ 표시 ${plan.holdMs}ms`
              : `움직임 ${plan.motionMs}ms + 머무름 ${plan.holdMs}ms + 넘어가기 ${plan.leaveMs}ms = ${plan.totalMs}ms`;

    const run = phase !== "idle";
    const nodFrame = NOD_FRAMES[frame];
    const countAfter = phase === "leaving" || phase === "done";

    return (
        <PageShell className="space-y-6">
            <style>{LAB_CSS + GACHA_CSS}</style>
            <PageHeader
                title="시험: 저장하는 순간의 움직임"
                description="저장을 눌렀을 때 짧은 움직임이 어떤 느낌인지 봐요. 가짜 화면이라 아무것도 저장하지 않아요."
                backHref="/dev/lab"
            />

            <div className="rounded-xl border border-line bg-cream px-4 py-3">
                <Text size="sm" weight="bold">
                    무엇을 보면 되나요
                </Text>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
                    <li>어느 움직임이 ‘저장됐다’는 느낌을 가장 잘 주는지</li>
                    <li>가챠 뽑기에서 따온 움직임이 앱의 중심(가챠)과 어울리는지</li>
                    <li>거슬리지 않는지, 목록으로 넘어갈 때 기다리게 하지 않는지</li>
                    <li>휴대폰에서 끊기지 않는지, 연속으로 눌러도 막히지 않는지</li>
                </ul>
            </div>

            <Section title="움직임 고르기">
                <div className="space-y-3">
                    <div className="space-y-3" role="group" aria-label="저장하는 순간의 움직임">
                        {MOTION_GROUPS.map((group) => (
                            <div key={group.id} className="space-y-1.5">
                                <Text size="xs" weight="bold">
                                    {group.title}
                                </Text>
                                <div className="flex flex-wrap gap-2">
                                    {motionsIn(group.id).map((item) => (
                                        <Chip
                                            key={item.id}
                                            selected={motion === item.id}
                                            disabled={busy}
                                            onClick={() => change(() => setMotion(item.id))}
                                        >
                                            {item.title}
                                        </Chip>
                                    ))}
                                </div>
                                <Text size="xs" tone="muted">
                                    {group.note}
                                </Text>
                            </div>
                        ))}
                    </div>
                    <Text size="sm" tone="muted">
                        {info.summary}
                    </Text>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="이전 화면으로 넘어가는 모습">
                        {LEAVES.map((item) => (
                            <Chip
                                key={item.id}
                                selected={leave === item.id}
                                disabled={busy || motion === "none"}
                                onClick={() => change(() => setLeave(item.id))}
                            >
                                {item.title}
                            </Chip>
                        ))}
                    </div>
                    <Text size="xs" tone="muted">
                        {motion === "none"
                            ? "지금처럼은 바로 바뀌어서 넘어가는 모습을 고르지 않아요."
                            : leaveInfo(leave).summary}
                    </Text>
                    <div className="space-y-2">
                        <Checkbox
                            label="움직임 줄이기를 켠 것처럼 보기"
                            checked={reduced}
                            disabled={systemReduced || busy}
                            onChange={(event) => change(() => setForceReduced(event.target.checked))}
                        />
                        {systemReduced && (
                            <Text size="xs" tone="muted">
                                이 기기는 이미 움직임 줄이기가 켜져 있어서 움직임이 나오지 않아요.
                            </Text>
                        )}
                        <Checkbox
                            label={`느리게 보기 (${SLOW_FACTOR}배 느리게)`}
                            checked={slow}
                            disabled={busy}
                            onChange={(event) => change(() => setSlow(event.target.checked))}
                        />
                    </div>
                </div>
            </Section>

            <Section title="저장해 보기" description={timeline}>
                <div
                    className="lab387-stage sticker relative mx-auto h-[440px] w-full max-w-[360px] overflow-hidden rounded-nemo bg-paper"
                    data-phase={phase}
                    data-run={run ? "on" : "off"}
                    data-motion={motion}
                    data-leave={leave}
                    data-reduced={reduced ? "yes" : "no"}
                    style={{ "--lab-slow": slowFactor } as CSSProperties}
                    role="group"
                    aria-label="저장 움직임 시험 무대 (가짜 화면)"
                >
                    {/* 이전 화면 — 저장하고 돌아갈 목록 */}
                    <div className="lab387-list absolute inset-0 bg-cream p-4">
                        <div className="flex items-baseline justify-between">
                            <span className="font-display text-lg">내 물건</span>
                            <span className="text-xs text-ink-soft">{countAfter ? 4 : 3}개</span>
                        </div>
                        <ul className="mt-3 space-y-2">
                            <li className="lab387-newrow sticker flex items-center gap-3 rounded-nemo bg-paper p-3">
                                <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-cream text-ink">
                                    <CapsuleDrawing />
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm font-bold">아크릴 키링</span>
                                <span className="rounded-full border border-ink px-2 text-[11px] font-bold">방금</span>
                            </li>
                            {FAKE_ROWS.map((name) => (
                                <li
                                    key={name}
                                    className="flex items-center gap-3 rounded-xl border border-line bg-paper p-3"
                                >
                                    <span className="size-10 shrink-0 rounded-lg bg-cream" />
                                    <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* 지금 화면 — 저장하는 등록 화면 */}
                    <div className="lab387-form absolute inset-0 bg-paper">
                        <div className="absolute inset-x-4 top-3 flex items-center justify-between">
                            <span className="font-display text-lg">물건 등록</span>
                            <span className="text-xs text-ink-soft">시험용 가짜 화면</span>
                        </div>

                        <div className="lab387-card sticker absolute inset-x-4 top-[60px] z-[5] flex h-[104px] items-center gap-3 rounded-nemo bg-paper p-3">
                            <span className="flex size-[72px] shrink-0 items-center justify-center rounded-xl bg-cream text-ink">
                                <CapsuleDrawing />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-bold">아크릴 키링</span>
                                <span className="block text-xs text-ink-soft">5,000원 · 책장</span>
                                <span className="block text-xs text-ink-soft">첫 뽑기</span>
                            </span>
                        </div>

                        <div className="absolute inset-x-4 top-[184px] space-y-2 text-sm">
                            <div className="flex justify-between rounded-xl border border-line px-3 py-2">
                                <span className="text-ink-soft">보관 장소</span>
                                <span>책장</span>
                            </div>
                            <div className="flex justify-between rounded-xl border border-line px-3 py-2">
                                <span className="text-ink-soft">메모</span>
                                <span>첫 뽑기</span>
                            </div>
                        </div>

                        {/* 도장 꾹 */}
                        {motion === "stamp" && (
                            <>
                                <span
                                    className="lab387-stamp absolute right-6 top-[40px] z-10 flex size-[68px] items-center justify-center rounded-full border-[3px] border-ink bg-paper"
                                    aria-hidden="true"
                                >
                                    <span className="absolute inset-1.5 rounded-full border border-ink/40" />
                                    <NemoSymbol size={34} />
                                </span>
                                <span
                                    className="lab387-oof absolute right-[104px] top-[34px] z-10 font-display text-base"
                                    aria-hidden="true"
                                >
                                    {info.sound}
                                </span>
                            </>
                        )}

                        {/* 차곡 */}
                        {motion === "stack" && (
                            <>
                                <div
                                    className="lab387-pile absolute bottom-[92px] left-[calc(50%-75px)] h-[52px] w-[150px]"
                                    aria-hidden="true"
                                >
                                    {[
                                        { bottom: 0, rotate: -2 },
                                        { bottom: 8, rotate: 1.5 },
                                        { bottom: 16, rotate: -1 },
                                    ].map((card) => (
                                        <span
                                            key={card.bottom}
                                            className="sticker absolute inset-x-0 h-9 rounded-lg bg-cream"
                                            style={{ bottom: card.bottom, transform: `rotate(${card.rotate}deg)` }}
                                        />
                                    ))}
                                    <span className="absolute inset-x-0 -bottom-6 text-center text-xs text-ink-soft">
                                        <span className="lab387-count-old">내 물건 3개</span>
                                        <span className="lab387-count-new absolute inset-x-0">내 물건 4개</span>
                                    </span>
                                </div>
                                <span
                                    className="lab387-chakok absolute bottom-[146px] right-10 z-10 font-display text-base"
                                    aria-hidden="true"
                                >
                                    {info.sound}
                                </span>
                            </>
                        )}

                        {/* 체크 슥 */}
                        {motion === "check" && (
                            <div
                                className="lab387-check-layer absolute inset-x-0 bottom-[84px] top-[40px] z-10 flex flex-col items-center justify-center gap-2 bg-paper/75"
                                aria-hidden="true"
                            >
                                <svg width="104" height="104" viewBox="-52 -52 104 104" fill="none">
                                    <circle className="lab387-check-fill" r="22" fill="rgb(var(--color-cheek))" />
                                    <circle
                                        className="lab387-check-circle"
                                        r="22"
                                        stroke="var(--color-ink)"
                                        strokeWidth="3.4"
                                        strokeLinecap="round"
                                        transform="rotate(-90)"
                                    />
                                    <path
                                        className="lab387-check-tick"
                                        d="M-9 1 L-2 8 L10 -7"
                                        stroke="var(--color-ink)"
                                        strokeWidth="4.6"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </svg>
                                <span className="lab387-check-label font-display text-lg">담았어요</span>
                            </div>
                        )}

                        {/* 네모 끄덕 — 초당 8장 */}
                        {motion === "nod" && run && !reduced && (
                            <div
                                className="lab387-nod-layer absolute inset-x-0 bottom-[84px] top-[40px] z-10 flex items-center justify-center bg-paper/90"
                                aria-hidden="true"
                            >
                                <div className="relative">
                                    <div
                                        style={{
                                            transform: `translateY(${nodFrame.dy}px) rotate(${nodFrame.rotate}deg)`,
                                        }}
                                    >
                                        <Nemo pose={nodFrame.pose} expression={nodFrame.expression} size={112} />
                                    </div>
                                    <span className="lab387-nod-sound absolute -right-14 -top-1 font-display text-base">
                                        {info.sound}
                                    </span>
                                </div>
                            </div>
                        )}

                        {/* 가챠 뽑기에서 따온 움직임 — 기계·캡슐 장면(GachaScenes.tsx) */}
                        {isGachaMotion(motion) && <GachaLayer motion={motion} />}

                        {/* 움직임 줄이기 — 움직임 없이 짧은 표시 */}
                        <div
                            className="lab387-still sticker absolute inset-x-4 top-[60px] z-20 h-[104px] items-center justify-center gap-2 rounded-nemo bg-paper/95"
                            role="status"
                        >
                            <svg width="28" height="28" viewBox="-14 -14 28 28" fill="none" aria-hidden="true">
                                <circle r="11" stroke="var(--color-ink)" strokeWidth="2.6" />
                                <path
                                    d="M-5 0.5 L-1 4.5 L6 -4"
                                    stroke="var(--color-ink)"
                                    strokeWidth="3"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                />
                            </svg>
                            <span className="font-display text-lg">저장했어요</span>
                        </div>

                        <div className="absolute inset-x-4 bottom-4">
                            <Button fullWidth size="lg" onClick={save} disabled={phase !== "idle"}>
                                저장
                            </Button>
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Text size="sm" tone="muted" role="status" aria-live="polite">
                        {PHASE_TEXT[phase]}
                    </Text>
                    <Button variant="outline" size="sm" onClick={reset} disabled={phase === "idle"}>
                        처음으로
                    </Button>
                </div>
            </Section>

            <Section
                title="연속으로 저장할 때"
                description={`빠른 등록처럼 계속 저장하는 흐름이에요. 움직임은 ${motion === "none" || reduced ? "없어요" : "0.25초로 짧아져요"}.`}
            >
                <QuickLab motion={motion} reduced={reduced} slow={slow} />
            </Section>
        </PageShell>
    );
}

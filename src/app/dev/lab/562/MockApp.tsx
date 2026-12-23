"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Icon, Input } from "@/components/common";
import type { IconName } from "@/components/common";
import { Nemo } from "@/components/nemo/Nemo";
import { cn } from "@/lib/cn";

import { HintCard, HintSlot, anchorRing, type HintContent } from "./Hint";
import { Intro } from "./Intro";
import { SamplePhoto } from "./SamplePhoto";
import { SAMPLES, canSplit, findSample, splitDraft, type Draft, type SampleKind } from "./samples";
import {
    EMPTY_SEEN,
    TUTORIAL_STEPS,
    dueFor,
    markIntroSeen,
    markStepSeen,
    needsIntro,
    turnOff,
    type SeenState,
    type StepId,
    type StepTrigger,
    type TutorialStep,
} from "./steps";
import type { HintStyle } from "./storage";

/*
 * 앱을 흉내 낸 작은 화면(#562). 진짜 빠른 등록 화면을 쓰지 않고 이 시험 화면이 그린다 — 기록 저장소를 건드리지 않기 위해서다(E4).
 * 사진은 견본 그림이고 어디에도 저장하지 않는다. '기록하기'를 눌러도 기록에 남지 않는다.
 *
 * 화면 전체가 한 묶음(`isolate`)이라, 안의 겹침 순서가 바깥의 하단 메뉴(z-40)와 견주어지지 않는다(U12).
 */

/** app: 평소처럼 쓰는 사람(소개는 본 적이 없을 때만), practice: 견본 사진으로 연습 */
export type RunMode = "app" | "practice";

type Screen = "home" | "quick" | "my";
type Sheet = { kind: "album" } | { kind: "split"; key: string } | null;

export interface MockAppProps {
    mode: RunMode;
    style: HintStyle;
    seen: SeenState;
    onSeenChange: (next: SeenState) => void;
    /** 견본으로 연습하기를 처음부터 시작한다(소개의 마지막 카드, 마이의 줄) */
    onStartPractice: () => void;
    /** 연습을 마치거나 그만두고 평소 화면으로 돌아간다 */
    onEndPractice: () => void;
}

const STEP_BY_ID = new Map(TUTORIAL_STEPS.map((step) => [step.id, step]));

const tapRing = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink";

/** 빠른 등록의 세 단추와 같은 모양 */
const pickButton = cn(
    "sticker sticker-press flex flex-1 flex-col items-center justify-center gap-1 rounded-nemo bg-cream py-4 text-ink",
    tapRing,
);

let draftSeq = 0;
const newDraft = (sample: SampleKind): Draft => {
    draftSeq += 1;
    return { key: `d${draftSeq}`, sample, name: "" };
};

export function MockApp({ mode, style, seen, onSeenChange, onStartPractice, onEndPractice }: MockAppProps) {
    const practice = mode === "practice";
    const [screen, setScreen] = useState<Screen>(practice ? "quick" : "home");
    const [introOpen, setIntroOpen] = useState(() => !practice && needsIntro(seen));
    const [drafts, setDrafts] = useState<Draft[]>([]);
    const [sheet, setSheet] = useState<Sheet>(null);
    const [together, setTogether] = useState({ series: "", price: "", place: "" });
    const [savedNote, setSavedNote] = useState<string | null>(null);
    const [queue, setQueue] = useState<StepId[]>([]);
    const [practiceAt, setPracticeAt] = useState(0);
    const [practiceDone, setPracticeDone] = useState(false);
    const [practiceNote, setPracticeNote] = useState<string | null>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    // 안내를 부르는 쪽(효과)이 늘 마지막 기록을 보게 한다
    const seenRef = useRef(seen);
    seenRef.current = seen;

    const enqueue = useCallback(
        (trigger: StepTrigger) => {
            if (practice) return;
            setQueue((current) => {
                const add = dueFor(seenRef.current, trigger)
                    .map((step) => step.id)
                    .filter((id) => !current.includes(id));
                return add.length > 0 ? [...current, ...add] : current;
            });
        },
        [practice],
    );

    /** 한 단계를 마친 것으로 적는다 — 안내를 닫았거나, 안내가 말한 것을 직접 했을 때 */
    const finish = useCallback(
        (id: StepId) => {
            onSeenChange(markStepSeen(seenRef.current, id));
            setQueue((current) => current.filter((each) => each !== id));
        },
        [onSeenChange],
    );

    // 그 기능을 처음 쓰는 순간들
    useEffect(() => {
        if (screen === "quick" && !introOpen) enqueue("open-quick");
    }, [screen, introOpen, enqueue]);

    useEffect(() => {
        if (drafts.length >= 1) enqueue("first-photo");
        if (drafts.length >= 2) enqueue("two-photos");
        if (drafts.some(canSplit)) enqueue("goods-found");
    }, [drafts, enqueue]);

    // 연습: 나눠 담기 단계에 여럿 찍힌 사진이 없으면 하나 넣어 준다
    useEffect(() => {
        if (!practice || practiceDone) return;
        const step = TUTORIAL_STEPS[practiceAt];
        if (step?.id === "split" && !drafts.some(canSplit)) {
            setDrafts((current) => [newDraft("keyrings3"), ...current]);
            setPracticeNote("물건이 세 개 찍힌 견본 사진을 하나 더 넣었어요.");
        }
    }, [practice, practiceAt, practiceDone, drafts]);

    const practiceStep: TutorialStep | undefined = practice && !practiceDone ? TUTORIAL_STEPS[practiceAt] : undefined;

    /** 연습의 지금 단계를 마치고 다음으로 간다. 지금 단계가 아니면 아무것도 하지 않는다 */
    const advancePractice = useCallback(
        (id: StepId) => {
            if (!practice || practiceDone || TUTORIAL_STEPS[practiceAt]?.id !== id) return;
            onSeenChange(markStepSeen(seenRef.current, id));
            setPracticeNote(null);
            if (practiceAt + 1 >= TUTORIAL_STEPS.length) setPracticeDone(true);
            else setPracticeAt(practiceAt + 1);
        },
        [practice, practiceDone, practiceAt, onSeenChange],
    );

    // 연습을 그만두면 견본 사진은 버리고 평소 화면으로 돌아간다(이 화면을 새로 그린다)
    const stopPractice = useCallback(() => onEndPractice(), [onEndPractice]);

    // 지금 보여 줄 안내 하나 — 창이 열려 있거나 소개 중이면 기다린다
    const active = useMemo((): { anchor: string; content: HintContent } | null => {
        if (introOpen || sheet || savedNote) return null;

        if (practiceStep) {
            const total = TUTORIAL_STEPS.length;
            const badge = `연습 ${practiceAt + 1}/${total}`;
            const stop = { label: "연습 그만하기", onClick: stopPractice };
            if (practiceStep.practiceFrom && practiceStep.practiceFrom.screen === screen) {
                return {
                    anchor: practiceStep.practiceFrom.anchor,
                    content: { title: practiceStep.title, text: practiceStep.practice, badge, secondary: stop },
                };
            }
            if (practiceStep.screen !== screen) return null;
            const onLast = practiceAt + 1 >= total;
            return {
                anchor: practiceStep.anchor,
                content: {
                    title: practiceStep.title,
                    text: practiceStep.practiceFrom ? practiceStep.text : practiceStep.practice,
                    badge,
                    primary:
                        practiceStep.practiceNextOnly || practiceStep.practiceFrom
                            ? {
                                  label: onLast ? "연습 마치기" : "다음",
                                  onClick: () => advancePractice(practiceStep.id),
                              }
                            : undefined,
                    secondary: stop,
                },
            };
        }

        const id = queue.find((each) => STEP_BY_ID.get(each)?.screen === screen);
        const step = id ? STEP_BY_ID.get(id) : undefined;
        if (!step) return null;
        return {
            anchor: step.anchor,
            content: {
                title: step.title,
                text: step.text,
                primary: { label: "알겠어요", onClick: () => finish(step.id) },
                secondary: {
                    label: "안내 그만 보기",
                    onClick: () => {
                        onSeenChange(turnOff(seenRef.current));
                        setQueue([]);
                    },
                },
            },
        };
    }, [
        introOpen,
        sheet,
        savedNote,
        practiceStep,
        practiceAt,
        screen,
        queue,
        finish,
        advancePractice,
        stopPractice,
        onSeenChange,
    ]);

    const activeAnchor = active?.anchor ?? null;

    // 가리키는 곳이 보이게 모의 화면 안에서만 굴린다(바깥 페이지는 움직이지 않는다)
    useEffect(() => {
        const box = scrollRef.current;
        if (!box || !activeAnchor) return;
        const target = box.querySelector<HTMLElement>(`[data-tutorial="${activeAnchor}"]`);
        if (!target) return;
        const top = target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
        const visible = box.clientHeight * (style === "card" ? 0.45 : 0.6);
        if (top < box.scrollTop + 8 || top > box.scrollTop + visible) {
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            box.scrollTo({ top: Math.max(0, top - 64), behavior: reduce ? "auto" : "smooth" });
        }
    }, [activeAnchor, style, screen]);

    const ring = (anchor: string) => (activeAnchor === anchor ? anchorRing : undefined);
    const slot = (anchor: string, className?: string) => (
        <HintSlot
            anchor={anchor}
            activeAnchor={activeAnchor}
            style={style}
            content={active?.content ?? null}
            className={className}
        />
    );

    const goQuick = () => {
        setSavedNote(null);
        setScreen("quick");
    };

    const leaveQuick = () => {
        setScreen("home");
        if (drafts.length > 0) enqueue("left-with-photos");
    };

    const addPhotos = (kinds: SampleKind[], via: "album" | "camera") => {
        if (kinds.length === 0) return;
        setDrafts((current) => [...current, ...kinds.map(newDraft)]);
        setSavedNote(null);
        if (via === "album") {
            // 안내가 말한 것을 직접 했으면 그 안내는 마친 것이다
            if (!practice) finish("album");
            else if (drafts.length + kinds.length >= 2) advancePractice("album");
            else setPracticeNote("한 장을 넣었어요. 여러 장도 한 번에 고를 수 있어요.");
        }
    };

    const save = () => {
        const count = drafts.length;
        setDrafts([]);
        setTogether({ series: "", price: "", place: "" });
        setSavedNote(`견본이라 기록에는 남기지 않았어요. 실제 앱이면 ${count}개가 기록돼요.`);
        setQueue((current) => current.filter((id) => STEP_BY_ID.get(id)?.screen !== "quick"));
    };

    const cardContent = style === "card" ? active?.content : undefined;
    const shownSamples = new Set(drafts.map((draft) => draft.sample));
    const nextCameraSample = SAMPLES.find((sample) => !shownSamples.has(sample.id) && sample.goods === 1)?.id;

    return (
        <div
            data-lab="mock-app"
            className="relative isolate mx-auto flex h-[min(620px,calc(100dvh-170px))] min-h-[480px] w-full max-w-[400px] flex-col overflow-hidden break-keep rounded-nemo border-2 border-ink bg-paper"
        >
            <div className="relative min-h-0 flex-1">
                <div
                    ref={scrollRef}
                    className={cn(
                        "absolute inset-0 overflow-y-auto overscroll-contain px-4 pt-4",
                        cardContent ? "pb-56" : "pb-6",
                    )}
                >
                    {screen === "home" && (
                        <HomeScreen
                            waiting={drafts.length}
                            ring={ring}
                            slot={slot}
                            onQuick={goQuick}
                            note={savedNote}
                        />
                    )}
                    {screen === "my" && (
                        <MyScreen
                            seen={seen}
                            onReplay={() => {
                                onSeenChange({ ...EMPTY_SEEN });
                                setQueue([]);
                                setScreen("home");
                                setIntroOpen(true);
                            }}
                            onToggleHints={() => onSeenChange({ ...seen, off: !seen.off })}
                            onPractice={onStartPractice}
                        />
                    )}
                    {screen === "quick" && (
                        <div className="space-y-5">
                            <header className="flex items-start gap-2">
                                <button
                                    type="button"
                                    aria-label="뒤로 가기"
                                    data-tutorial="quick-back"
                                    onClick={leaveQuick}
                                    className={cn(
                                        "sticker sticker-press flex size-11 shrink-0 items-center justify-center rounded-full bg-paper",
                                        tapRing,
                                        ring("quick-back"),
                                    )}
                                >
                                    <Icon name="arrow-left" className="text-xl" />
                                </button>
                                <div className="min-w-0 pt-0.5">
                                    <h3 className="font-display text-xl font-bold leading-snug">빠른 등록</h3>
                                    <p className="text-sm text-ink-soft">
                                        사진만 찍어 두고, 이름은 나중에 적어도 돼요.
                                    </p>
                                </div>
                            </header>
                            {slot("quick-back")}

                            {savedNote && (
                                <p role="status" className="rounded-nemo bg-cream px-3 py-2 text-sm font-bold">
                                    {savedNote}
                                </p>
                            )}
                            {practiceNote && (
                                <p role="status" className="rounded-nemo bg-cream px-3 py-2 text-sm">
                                    {practiceNote}
                                </p>
                            )}

                            <section className="space-y-3">
                                <h4 className="text-base font-bold">사진</h4>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        className={pickButton}
                                        disabled={!nextCameraSample}
                                        onClick={() => nextCameraSample && addPhotos([nextCameraSample], "camera")}
                                    >
                                        <Icon name="camera" className="text-2xl" />
                                        <span className="text-xs font-bold">사진 찍기</span>
                                    </button>
                                    <button
                                        type="button"
                                        data-tutorial="quick-pick-album"
                                        className={cn(pickButton, ring("quick-pick-album"))}
                                        onClick={() => setSheet({ kind: "album" })}
                                    >
                                        <Icon name="image" className="text-2xl" />
                                        <span className="text-xs font-bold">앨범에서 고르기</span>
                                    </button>
                                    <button type="button" className={pickButton} aria-disabled="true">
                                        <Icon name="pencil" className="text-2xl" />
                                        <span className="text-xs font-bold">자세히 적기</span>
                                    </button>
                                </div>
                                {slot("quick-pick-album")}

                                {drafts.length > 0 && (
                                    <ul className="space-y-3 pt-1">
                                        {drafts.map((draft, index) => (
                                            <DraftLine
                                                key={draft.key}
                                                draft={draft}
                                                index={index}
                                                first={index === 0}
                                                ring={ring}
                                                slot={slot}
                                                onName={(name) =>
                                                    setDrafts((current) =>
                                                        current.map((each) =>
                                                            each.key === draft.key ? { ...each, name } : each,
                                                        ),
                                                    )
                                                }
                                                onRemove={() =>
                                                    setDrafts((current) =>
                                                        current.filter((each) => each.key !== draft.key),
                                                    )
                                                }
                                                onSplit={() => setSheet({ kind: "split", key: draft.key })}
                                                splitAnchor={drafts.findIndex(canSplit) === index}
                                            />
                                        ))}
                                    </ul>
                                )}
                            </section>

                            <section
                                data-tutorial="quick-together"
                                className={cn("sticker space-y-3 rounded-nemo bg-paper p-3", ring("quick-together"))}
                            >
                                <h4 className="font-display text-lg font-bold">모든 물건에 같이 넣기</h4>
                                <Input
                                    label="시리즈"
                                    placeholder="예: 동물 키링 2탄"
                                    value={together.series}
                                    onChange={(event) => setTogether({ ...together, series: event.target.value })}
                                />
                                <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2">
                                    <Input
                                        label="1개 값"
                                        placeholder="0"
                                        inputMode="numeric"
                                        value={together.price}
                                        onChange={(event) =>
                                            setTogether({ ...together, price: event.target.value.replace(/\D/g, "") })
                                        }
                                    />
                                    <Input
                                        label="구매처"
                                        placeholder="예: 홍대 가챠샵"
                                        value={together.place}
                                        onChange={(event) => setTogether({ ...together, place: event.target.value })}
                                    />
                                </div>
                            </section>
                            {slot("quick-together")}
                        </div>
                    )}
                </div>

                {cardContent && (
                    <div className="absolute inset-x-3 bottom-3 z-10">
                        <HintCard content={cardContent} />
                    </div>
                )}
            </div>

            {screen === "quick" ? (
                <div className="border-t-2 border-ink bg-paper px-4 py-3">
                    <button
                        type="button"
                        disabled={drafts.length === 0}
                        onClick={save}
                        className={cn(
                            "sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-ink font-display text-lg font-bold text-paper disabled:opacity-40",
                            tapRing,
                        )}
                    >
                        {drafts.length > 0 ? `${drafts.length}개 기록하기` : "사진을 먼저 넣어 주세요"}
                    </button>
                </div>
            ) : (
                <MockTabBar
                    screen={screen}
                    onGo={(next) => {
                        if (next === "quick") goQuick();
                        else setScreen(next);
                    }}
                />
            )}

            {sheet?.kind === "album" && (
                <AlbumSheet
                    taken={shownSamples}
                    onClose={() => setSheet(null)}
                    onPick={(kinds) => {
                        setSheet(null);
                        addPhotos(kinds, "album");
                    }}
                />
            )}
            {sheet?.kind === "split" && (
                <SplitSheet
                    draft={drafts.find((draft) => draft.key === sheet.key)}
                    onClose={() => setSheet(null)}
                    onSplit={(parts) => {
                        setDrafts((current) => splitDraft(current, sheet.key, parts));
                        setSheet(null);
                        if (practice) advancePractice("split");
                        else finish("split");
                    }}
                />
            )}

            {practice && practiceDone && (
                <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-paper px-6 text-center">
                    <Nemo pose="stand" expression="happy" size={120} />
                    <div className="space-y-2">
                        <h3 className="font-display text-xl font-bold">연습을 마쳤어요</h3>
                        <p className="text-base text-ink-soft">견본 사진이라 기록에는 남지 않았어요.</p>
                    </div>
                    <button
                        type="button"
                        onClick={stopPractice}
                        className={cn(
                            "sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-ink font-display text-lg font-bold text-paper",
                            tapRing,
                        )}
                    >
                        견본 사진 치우기
                    </button>
                </div>
            )}

            {introOpen && (
                <Intro
                    onClose={() => {
                        onSeenChange(markIntroSeen(seenRef.current));
                        setIntroOpen(false);
                    }}
                    onPractice={() => {
                        onSeenChange(markIntroSeen(seenRef.current));
                        setIntroOpen(false);
                        onStartPractice();
                    }}
                />
            )}
        </div>
    );
}

type RingFn = (anchor: string) => string | undefined;
type SlotFn = (anchor: string, className?: string) => React.ReactNode;

function HomeScreen({
    waiting,
    ring,
    slot,
    onQuick,
    note,
}: {
    waiting: number;
    ring: RingFn;
    slot: SlotFn;
    onQuick: () => void;
    note: string | null;
}) {
    return (
        <div className="space-y-4">
            <h3 className="font-display text-2xl font-bold">NEMO</h3>
            {note && (
                <p role="status" className="rounded-nemo bg-cream px-3 py-2 text-sm font-bold">
                    {note}
                </p>
            )}
            {waiting > 0 && (
                <>
                    <button
                        type="button"
                        data-tutorial="home-waiting"
                        onClick={onQuick}
                        className={cn(
                            "sticker sticker-press flex min-h-12 w-full items-center justify-between gap-3 rounded-nemo bg-cream px-4 text-left",
                            tapRing,
                            ring("home-waiting"),
                        )}
                    >
                        <span className="text-base font-bold">등록 대기 {waiting}개</span>
                        <Icon name="chevron-right" className="text-xl" />
                    </button>
                    {slot("home-waiting")}
                </>
            )}
            <div className="sticker space-y-3 rounded-nemo bg-paper p-4">
                <p className="text-base font-bold">오늘은 뭘 기록할까요?</p>
                <button
                    type="button"
                    onClick={onQuick}
                    className={cn(
                        "sticker sticker-press flex min-h-12 w-full items-center justify-center gap-2 rounded-nemo bg-ink font-bold text-paper",
                        tapRing,
                    )}
                >
                    <Icon name="plus" className="text-lg" />
                    물건 등록
                </button>
            </div>
            <p className="text-xs text-ink-soft">모의 홈이에요. 굿즈·지도 칸은 이 시험에서 열지 않아요.</p>
        </div>
    );
}

function MyScreen({
    seen,
    onReplay,
    onToggleHints,
    onPractice,
}: {
    seen: SeenState;
    onReplay: () => void;
    onToggleHints: () => void;
    onPractice: () => void;
}) {
    const row = cn(
        "flex min-h-12 w-full items-center justify-between gap-3 border-b border-line px-1 text-left last:border-b-0",
        tapRing,
    );
    return (
        <div className="space-y-4">
            <h3 className="font-display text-2xl font-bold">마이</h3>
            <section className="sticker rounded-nemo bg-paper px-3">
                <h4 className="pt-3 text-sm font-bold text-ink-soft">사용법</h4>
                <button type="button" onClick={onReplay} className={row}>
                    <span className="text-base font-bold">사용법 다시 보기</span>
                    <Icon name="chevron-right" className="text-xl" />
                </button>
                <button type="button" onClick={onPractice} className={row}>
                    <span className="text-base font-bold">견본 사진으로 연습하기</span>
                    <Icon name="chevron-right" className="text-xl" />
                </button>
                <button type="button" onClick={onToggleHints} className={row} aria-pressed={!seen.off}>
                    <span className="text-base font-bold">기능을 처음 쓸 때 안내 보기</span>
                    <span className="rounded-full border-2 border-ink px-3 py-1 text-sm font-bold">
                        {seen.off ? "꺼짐" : "켜짐"}
                    </span>
                </button>
            </section>
            <p className="text-xs text-ink-soft">
                &lsquo;사용법 다시 보기&rsquo;는 소개와 그 자리 안내를 처음부터 다시 보여 줘요.
            </p>
        </div>
    );
}

const TABS: { id: Screen | "goods" | "map"; label: string; icon: IconName }[] = [
    { id: "home", label: "홈", icon: "box" },
    { id: "goods", label: "굿즈", icon: "storage" },
    { id: "quick", label: "등록", icon: "plus" },
    { id: "map", label: "지도", icon: "map-pin" },
    { id: "my", label: "마이", icon: "users" },
];

function MockTabBar({ screen, onGo }: { screen: Screen; onGo: (next: Screen) => void }) {
    return (
        <nav aria-label="모의 하단 메뉴" className="grid grid-cols-5 border-t-2 border-ink bg-paper">
            {TABS.map((tab) => {
                const live = tab.id === "home" || tab.id === "quick" || tab.id === "my";
                const current = tab.id === screen;
                return (
                    <button
                        key={tab.id}
                        type="button"
                        aria-current={current ? "page" : undefined}
                        aria-disabled={live ? undefined : "true"}
                        onClick={() => live && onGo(tab.id as Screen)}
                        className={cn(
                            "flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-bold",
                            live ? "text-ink" : "text-ink-soft/60",
                            tapRing,
                        )}
                    >
                        <span
                            className={cn(
                                "flex h-7 w-11 items-center justify-center rounded-full",
                                current && "bg-sand",
                            )}
                        >
                            <Icon name={tab.icon} className="text-lg" />
                        </span>
                        {tab.label}
                    </button>
                );
            })}
        </nav>
    );
}

function DraftLine({
    draft,
    index,
    first,
    ring,
    slot,
    onName,
    onRemove,
    onSplit,
    splitAnchor,
}: {
    draft: Draft;
    index: number;
    first: boolean;
    ring: RingFn;
    slot: SlotFn;
    onName: (name: string) => void;
    onRemove: () => void;
    onSplit: () => void;
    /** 여럿 찍힌 사진 가운데 첫 줄 — 나눠 담기 안내는 여기를 가리킨다 */
    splitAnchor: boolean;
}) {
    const number = `물건 ${index + 1}`;
    const goods = findSample(draft.sample).goods;
    return (
        <li className="space-y-2">
            <div className="flex items-center gap-3">
                <div className="sticker size-16 shrink-0 overflow-hidden rounded-nemo">
                    <SamplePhoto kind={draft.sample} part={draft.part} />
                </div>
                <div
                    className={cn("min-w-0 flex-1", first && ring("quick-first-name"))}
                    data-tutorial={first ? "quick-first-name" : undefined}
                >
                    <Input
                        aria-label={`${number} 이름`}
                        placeholder="이름 (나중에 적어도 돼요)"
                        value={draft.name}
                        onChange={(event) => onName(event.target.value)}
                    />
                </div>
                <button
                    type="button"
                    aria-label={`${number} 빼기`}
                    onClick={onRemove}
                    className={cn(
                        "flex size-11 shrink-0 items-center justify-center rounded-full text-ink-soft",
                        tapRing,
                    )}
                >
                    <Icon name="close" className="text-lg" />
                </button>
            </div>
            {first && slot("quick-first-name", "mt-2")}
            {canSplit(draft) && (
                <>
                    <div className="flex items-center justify-between gap-2 rounded-nemo bg-cream px-3 py-2">
                        <p role="status" className="text-xs font-bold">
                            이 사진에서 물건 {goods}개를 찾았어요
                        </p>
                        <button
                            type="button"
                            data-tutorial={splitAnchor ? "quick-split" : undefined}
                            onClick={onSplit}
                            className={cn(
                                "sticker sticker-press min-h-11 shrink-0 rounded-nemo bg-paper px-3 text-sm font-bold",
                                tapRing,
                                splitAnchor && ring("quick-split"),
                            )}
                        >
                            골라서 나누기
                        </button>
                    </div>
                    {splitAnchor && slot("quick-split", "mt-2")}
                </>
            )}
        </li>
    );
}

function AlbumSheet({
    taken,
    onClose,
    onPick,
}: {
    taken: ReadonlySet<SampleKind>;
    onClose: () => void;
    onPick: (kinds: SampleKind[]) => void;
}) {
    const [picked, setPicked] = useState<SampleKind[]>([]);
    const toggle = (id: SampleKind) =>
        setPicked((current) => (current.includes(id) ? current.filter((each) => each !== id) : [...current, id]));

    return (
        <div
            className="absolute inset-0 z-20 flex flex-col justify-end bg-ink/40"
            role="dialog"
            aria-modal="true"
            aria-label="앨범(견본)"
        >
            <div className="toast-pop space-y-3 rounded-t-nemo border-t-2 border-ink bg-paper px-4 pb-4 pt-3">
                <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold">앨범 (견본 사진)</h4>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="앨범 닫기"
                        className={cn("flex size-11 items-center justify-center rounded-full", tapRing)}
                    >
                        <Icon name="close" className="text-lg" />
                    </button>
                </div>
                <p className="text-sm text-ink-soft">여러 장을 눌러 한 번에 골라요. 고른 순서대로 담겨요.</p>
                <ul className="grid grid-cols-3 gap-2">
                    {SAMPLES.map((sample) => {
                        const order = picked.indexOf(sample.id);
                        const used = taken.has(sample.id);
                        return (
                            <li key={sample.id}>
                                <button
                                    type="button"
                                    disabled={used}
                                    aria-pressed={order >= 0}
                                    aria-label={`${sample.label}${used ? " (이미 담음)" : ""}`}
                                    onClick={() => toggle(sample.id)}
                                    className={cn(
                                        "relative block aspect-square w-full overflow-hidden rounded-nemo border-2 disabled:opacity-35",
                                        order >= 0 ? "border-ink" : "border-line",
                                        tapRing,
                                    )}
                                >
                                    <SamplePhoto kind={sample.id} />
                                    {order >= 0 && (
                                        <span className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-ink text-xs font-bold text-paper">
                                            {order + 1}
                                        </span>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>
                <button
                    type="button"
                    disabled={picked.length === 0}
                    onClick={() => onPick(picked)}
                    className={cn(
                        "sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-ink text-base font-bold text-paper disabled:opacity-40",
                        tapRing,
                    )}
                >
                    {picked.length > 0 ? `${picked.length}장 담기` : "사진을 골라요"}
                </button>
            </div>
        </div>
    );
}

function SplitSheet({
    draft,
    onClose,
    onSplit,
}: {
    draft: Draft | undefined;
    onClose: () => void;
    onSplit: (parts: number[]) => void;
}) {
    const goods = draft ? findSample(draft.sample).goods : 0;
    const [chosen, setChosen] = useState<number[]>(() => Array.from({ length: goods }, (_, at) => at + 1));
    if (!draft) return null;
    const toggle = (part: number) =>
        setChosen((current) =>
            current.includes(part) ? current.filter((each) => each !== part) : [...current, part].sort(),
        );

    return (
        <div
            className="absolute inset-0 z-20 flex flex-col justify-end bg-ink/40"
            role="dialog"
            aria-modal="true"
            aria-label="골라서 나누기"
        >
            <div className="toast-pop space-y-3 rounded-t-nemo border-t-2 border-ink bg-paper px-4 pb-4 pt-3">
                <div className="flex items-center justify-between">
                    <h4 className="text-base font-bold">어떤 굿즈를 따로 담을까요?</h4>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="나누기 닫기"
                        className={cn("flex size-11 items-center justify-center rounded-full", tapRing)}
                    >
                        <Icon name="close" className="text-lg" />
                    </button>
                </div>
                <div className="sticker mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-nemo">
                    <SamplePhoto kind={draft.sample} showParts chosen={chosen} />
                </div>
                <div className="flex justify-center gap-2">
                    {Array.from({ length: goods }, (_, at) => at + 1).map((part) => (
                        <button
                            key={part}
                            type="button"
                            aria-pressed={chosen.includes(part)}
                            onClick={() => toggle(part)}
                            className={cn(
                                "sticker sticker-press min-h-11 min-w-16 rounded-full px-3 text-sm font-bold",
                                chosen.includes(part) ? "bg-ink text-paper" : "bg-paper text-ink",
                                tapRing,
                            )}
                        >
                            {part}번
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    disabled={chosen.length === 0}
                    onClick={() => onSplit(chosen)}
                    className={cn(
                        "sticker sticker-press flex min-h-12 w-full items-center justify-center rounded-nemo bg-ink text-base font-bold text-paper disabled:opacity-40",
                        tapRing,
                    )}
                >
                    {chosen.length > 0 ? `${chosen.length}개로 나눠 담기` : "담을 것을 골라요"}
                </button>
            </div>
        </div>
    );
}

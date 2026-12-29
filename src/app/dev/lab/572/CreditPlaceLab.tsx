"use client";

import { useRef, useState } from "react";

import { Button, Checkbox, Chip, PageHeader, PageShell, Section, Text } from "@/components/common";

import { BALANCE_PRESETS, DAILY_CAP, earn, initialState, pull, sampleHistory, type CreditState } from "./credits";
import {
    CreditScreenMock,
    MockFrame,
    ProfileCardMock,
    PullScreenMock,
    ReactionCardMock,
    type SavedReaction,
} from "./MockScreens";
import { LAB_CSS } from "./styles";

/** 기록한 셈 치는 가챠 이름 — 돌아가며 쓴다 */
const FAKE_GOODS = ["인형 키링", "캔뱃지", "미니 피규어", "아크릴 스탠드", "러버 스트랩"] as const;

/** 뽑으면 나오는 것 — #505 시험 화면의 시·도 이름 키링 중 몇 가지 */
const FAKE_DEX = [
    "서울특별시 키링",
    "부산광역시 키링",
    "제주특별자치도 키링",
    "강원특별자치도 키링",
    "세종특별자치시 키링",
];

const chipClass = "min-h-11 min-w-11 justify-center";

/**
 * 크레딧을 보일 세 자리를 모의 잔액으로 견주어 보는 시험 화면(#572).
 * 잔액은 마이 프로필 카드, 받는 순간은 그 자리(저장 뒤 반응 카드), 쓰는 곳은 네모 도감 뽑기 화면 맨 위.
 * 숫자는 이 화면 안에서만 살고 어디에도 저장하지 않는다.
 */
export default function CreditPlaceLab() {
    const [credit, setCredit] = useState<CreditState>(() => initialState());
    const [view, setView] = useState<"my" | "credits">("my");
    const [reaction, setReaction] = useState<SavedReaction | null>(null);
    const [lastPull, setLastPull] = useState<string | null>(null);
    const nextId = useRef(1);
    const recorded = useRef(0);
    const pullRef = useRef<HTMLDivElement>(null);

    const capReached = credit.todayEarned >= DAILY_CAP;

    const record = (items: number) => {
        const names = Array.from(
            { length: items },
            (_, index) => FAKE_GOODS[(recorded.current + index) % FAKE_GOODS.length],
        );
        recorded.current += items;
        const label = items === 1 ? `${names[0]} 기록` : `가챠 ${items}개 기록`;
        const { state, granted } = earn(credit, items, label, nextId.current++);
        setCredit(state);
        setReaction({ seq: nextId.current, names, total: recorded.current, granted });
    };

    const doPull = () => {
        const next = pull(credit, nextId.current++);
        if (!next) return;
        setCredit(next);
        setLastPull(FAKE_DEX[Math.floor(Math.random() * FAKE_DEX.length)]);
    };

    const setBalance = (balance: number) => {
        setCredit((current) => ({ ...current, balance, history: sampleHistory(balance) }));
        setLastPull(null);
    };

    const setLoggedIn = (loggedIn: boolean) => {
        setCredit((current) => ({ ...current, loggedIn }));
        if (!loggedIn) setView("my");
        setReaction(null);
        setLastPull(null);
    };

    const reset = () => {
        setCredit(initialState());
        setView("my");
        setReaction(null);
        setLastPull(null);
        recorded.current = 0;
    };

    const enterDex = () => {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        pullRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    };

    return (
        <PageShell className="space-y-6">
            <style>{LAB_CSS}</style>
            <PageHeader
                title="시험: 크레딧을 보일 자리"
                description="크레딧을 어디서 보고, 받는 순간을 어떻게 알고, 어디서 쓰는지 모의 잔액으로 봐요. 아무것도 저장하지 않아요."
                backHref="/dev/lab"
            />

            <div className="rounded-xl border border-line bg-cream px-4 py-3">
                <Text size="sm" weight="bold">
                    정한 것 (2026-12-26)
                </Text>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-ink-soft">
                    <li>
                        잔액은 마이 프로필 카드 한 곳에만 둬요. 누르면 받은 것·쓴 것과 네모 도감 입구가 있는 크레딧
                        화면이 열려요.
                    </li>
                    <li>받는 순간은 그 자리에서 작게 알려요. 오늘 받을 만큼 다 받았으면 아무것도 뜨지 않아요.</li>
                    <li>네모 도감 뽑기 화면 맨 위에 남은 크레딧과 한 번 뽑는 값을 둬요.</li>
                    <li>홈·하단 메뉴·굿즈 탭에는 숫자를 두지 않아요. 프로필 카드에 포인트는 두지 않아요.</li>
                    <li>로그인하지 않으면 크레딧은 어디에도 보이지 않고, 로그인을 권하지도 않아요.</li>
                </ul>
            </div>

            <Section
                title="보기 바꾸기"
                description="진짜 크레딧은 서버가 갖고 있어요. 여기 숫자는 이 화면에서만 써요."
            >
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-2" role="group" aria-label="로그인">
                        <Chip className={chipClass} selected={credit.loggedIn} onClick={() => setLoggedIn(true)}>
                            로그인함
                        </Chip>
                        <Chip className={chipClass} selected={!credit.loggedIn} onClick={() => setLoggedIn(false)}>
                            로그인 안 함
                        </Chip>
                    </div>
                    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="잔액">
                        <span className="text-sm font-bold">잔액</span>
                        {BALANCE_PRESETS.map((preset) => (
                            <Chip
                                key={preset}
                                className={chipClass}
                                selected={credit.balance === preset}
                                onClick={() => setBalance(preset)}
                            >
                                <span className="font-sans tabular-nums">{preset}</span>
                            </Chip>
                        ))}
                    </div>
                    <Checkbox
                        label="오늘 받을 크레딧을 다 받은 셈 치기"
                        checked={capReached}
                        onChange={(event) =>
                            setCredit((current) => ({ ...current, todayEarned: event.target.checked ? DAILY_CAP : 0 }))
                        }
                    />
                    <p className="text-xs text-ink-soft">
                        시험용 표시: 오늘 받은 크레딧{" "}
                        <span className="font-sans font-bold tabular-nums">
                            {credit.todayEarned}/{DAILY_CAP}
                        </span>
                        . 앱에는 이 숫자를 두지 않아요.
                    </p>
                    <Button variant="ghost" className="min-h-11" onClick={reset}>
                        처음으로
                    </Button>
                </div>
            </Section>

            <Section
                title="① 잔액 — 마이 프로필 카드"
                description="크레딧 줄을 누르면 크레딧 화면으로 바뀌어요. 로그인하지 않으면 줄이 없어요."
            >
                <MockFrame label={view === "my" ? "마이 화면" : "크레딧 화면"}>
                    {view === "my" || !credit.loggedIn ? (
                        <ProfileCardMock state={credit} onOpenCredits={() => setView("credits")} />
                    ) : (
                        <CreditScreenMock state={credit} onBack={() => setView("my")} onEnterDex={enterDex} />
                    )}
                </MockFrame>
            </Section>

            <Section
                title="② 받는 순간 — 저장 뒤 반응 카드"
                description="가챠를 기록하면 반응 카드에 한 줄이 붙어요. 따로 알림창은 띄우지 않아요."
            >
                <div className="flex flex-wrap gap-2">
                    <Button className="min-h-11" onClick={() => record(1)}>
                        가챠 하나 기록하기
                    </Button>
                    <Button variant="secondary" className="min-h-11" onClick={() => record(3)}>
                        세 개 한꺼번에
                    </Button>
                </div>
                <MockFrame label="빠른 등록 화면 — 저장 뒤">
                    {reaction ? (
                        <ReactionCardMock key={reaction.seq} reaction={reaction} />
                    ) : (
                        <p className="py-6 text-center text-sm text-ink-soft">
                            위 단추로 가챠를 기록하면 반응 카드가 여기에 떠요.
                        </p>
                    )}
                </MockFrame>
                <p className="text-xs text-ink-soft">
                    오늘 받을 만큼 다 받았거나 로그인하지 않았으면 크레딧 줄이 없어요. 파일을 받는 동안 상자를 칠 때의
                    &quot;+1&quot;은 #563 시험 화면에서 봐요.
                </p>
            </Section>

            <div ref={pullRef} className="scroll-mt-4">
                <Section
                    title="③ 쓰는 곳 — 네모 도감 뽑기 화면 맨 위"
                    description="남은 크레딧과 한 번 뽑는 값을 맨 위에 둬요. 모자라면 단추가 꺼지고 까닭만 알려요."
                >
                    <MockFrame label="네모 도감 뽑기 화면">
                        {credit.loggedIn ? (
                            <PullScreenMock state={credit} lastPull={lastPull} onPull={doPull} />
                        ) : (
                            <p className="py-6 text-center text-sm text-ink-soft">
                                로그인하지 않은 사람에게는 크레딧이 없어서 이 화면으로 가는 입구도 없어요.
                            </p>
                        )}
                    </MockFrame>
                </Section>
            </div>
        </PageShell>
    );
}

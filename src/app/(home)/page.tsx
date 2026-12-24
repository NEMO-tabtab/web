"use client";

import Link from "next/link";
import { useMemo } from "react";

import { Badge, Icon, PageShell, Section } from "@/components/common";
import { NemoFace } from "@/components/NemoFace";
import { NemoLogo } from "@/components/NemoLogo";
import { RecentStack } from "@/components/home/RecentStack";
import { useInboxCount, useProducts, useWishes } from "@/lib/db/hooks";
import { CARD_MAX_WIDTH, STAGE_HEIGHT } from "@/lib/pager/stack";

/** 홈의 최근 등록에 쌓아 둘 카드 수 — 넘으면 끝의 "더 보기" 카드가 굿즈 탭으로 보낸다(#395) */
const RECENT_LIMIT = 5;

/**
 * 홈 — 할 일 줄과 최근 등록 하나(#565). 물건이 없으면 최근 등록 자리 전체가 '물건 등록' 카드가 된다.
 * 등록 버튼은 따로 두지 않는다. 물건이 있으면 하단 메뉴 가운데의 '등록' 칸으로 등록한다.
 * 분석은 굿즈 탭 머리의 '분석'으로 들어간다. 분포 칩은 굿즈 탭의 걸러 보기와 같아 홈에서 뺐다(2026-12-23).
 */
export default function Home() {
    // 기기 저장소를 읽는다 — 다른 화면에서 등록·삭제하면 저절로 다시 그려진다
    const stored = useProducts();
    /** 넣어 두고 아직 기록하지 않은 사진(#294) */
    const waiting = useInboxCount() ?? 0;
    /** 갖고 싶어서 담아 둔 것(#216). 홈에서는 개수만 알리고 목록은 굿즈 탭의 '찜'이 보여 준다 */
    const wished = useWishes()?.length ?? 0;
    const loading = stored === undefined;
    const products = useMemo(() => stored ?? [], [stored]);

    const recent = products.slice(0, RECENT_LIMIT);
    const restProducts = products.length - recent.length;

    return (
        <PageShell width="wide" className="space-y-4">
            {/* 브랜드 머리 — 심볼 + 이름, 그 오른쪽에 작은 알약 한 줄(#394) */}
            <header className="flex items-center gap-2.5">
                <NemoLogo size={42} />
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <h1 className="font-display text-2xl leading-none">NEMO</h1>
                    <Badge className="bg-paper">오늘도 차곡차곡!</Badge>
                </div>
            </header>

            {loading ? (
                <p className="py-16 text-center text-sm text-ink-soft">여는 중…</p>
            ) : (
                <div className="flex flex-col gap-4">
                    {/* 할 일 — 앱을 여는 순간 이어서 할 것. 해당하는 것이 없으면 줄 전체가 없고, 재촉하는 말도 하지 않는다(#479) */}
                    {(waiting > 0 || wished > 0) && (
                        <section aria-label="할 일" className="flex flex-col gap-2.5">
                            {waiting > 0 && (
                                <TodoRow
                                    href="/product/quick"
                                    title={`등록 대기 ${waiting}개`}
                                    hint="넣어 둔 사진을 이어서 기록해 주세요."
                                />
                            )}
                            {wished > 0 && (
                                <TodoRow
                                    href="/product/wish"
                                    title={`찜한 것 ${wished}개`}
                                    hint="손에 넣었다면 '손에 넣었어요'로 기록해요."
                                />
                            )}
                        </section>
                    )}

                    {products.length > 0 ? (
                        // 최근 등록 — 카드가 쌓여 있고 맨 위 카드를 옆으로 밀어 넘긴다(#484, #526)
                        <Section
                            title="최근 등록"
                            action={
                                <Link href="/product" className="hit-44 text-xs font-bold text-ink-soft">
                                    전체 보기 →
                                </Link>
                            }
                        >
                            <RecentStack products={recent} rest={restProducts} />
                        </Section>
                    ) : (
                        <FirstRecord />
                    )}
                </div>
            )}
        </PageShell>
    );
}

/**
 * 물건이 없을 때 최근 등록 자리 전체 — 어디를 눌러도 빠른 등록이 열린다(#565).
 * 쌓인 카드 한 장과 같은 높이로 두어, 첫 물건을 기록하면 같은 자리에 카드가 쌓인다.
 * 네모는 홈에 이 한 번만 선다(U8 — 비었을 때). 재촉하지 않고 무엇이 되는지만 말한다(0013).
 */
function FirstRecord() {
    return (
        <Link
            href="/product/quick"
            className="sticker sticker-press mx-auto flex w-full flex-col items-center justify-center gap-3 rounded-nemo bg-paper px-6 text-center"
            style={{ minHeight: STAGE_HEIGHT - 40, maxWidth: CARD_MAX_WIDTH }}
        >
            <span className="leading-none">
                <NemoFace size={76} />
            </span>
            <span className="font-display text-2xl leading-snug">첫 물건을 기록해요</span>
            <span className="text-sm text-ink-soft">사진을 찍으면 여기에 카드로 쌓여요.</span>
            <span className="sticker mt-1 rounded-full bg-ink px-5 py-2.5 font-bold text-paper">+ 물건 등록</span>
        </Link>
    );
}

/** 할 일 줄의 한 칸 — 누르면 이어서 할 화면으로 간다. 먹을 채우지 않는다(먹 채움은 화면에서 가장 센 단추 하나에만) */
function TodoRow({ href, title, hint }: { href: string; title: string; hint: string }) {
    return (
        <Link
            href={href}
            className="sticker sticker-press flex items-center justify-between gap-3 rounded-nemo bg-cream px-4 py-3"
        >
            <span className="min-w-0">
                <span className="block text-sm font-bold">{title}</span>
                <span className="block text-xs text-ink-soft">{hint}</span>
            </span>
            <Icon name="chevron-right" className="text-lg text-ink-soft" />
        </Link>
    );
}

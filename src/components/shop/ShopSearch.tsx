"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { Button, EmptyState, Icon, IconTile, Input } from "@/components/common";
import { cn } from "@/lib/cn";
import { formatWon } from "@/lib/format";
import { loadCatalog } from "@/lib/shops/load";
import type { Series, Title } from "@/lib/shops/schema";
import { searchShop, type FloorSlots, type MachineHit } from "@/lib/shops/search";

import { MachineDialog } from "./MachineDialog";
import { SeriesDialog } from "./SeriesDialog";

/** 가게 밖의 관련 가챠를 한 번에 보이는 수 — 넘치면 검색어를 더 적게 한다 */
const SHOWN_ELSEWHERE = 30;

const rowClass = cn(
    "sticker sticker-press flex w-full items-center gap-3 rounded-nemo bg-paper px-3 py-2.5 text-left",
    "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
);

function MachineRow({ hit, onOpen }: { hit: MachineHit; onOpen: () => void }) {
    return (
        <button type="button" aria-haspopup="dialog" onClick={onOpen} className={rowClass}>
            <IconTile size="sm" shape="circle" aria-hidden="true">
                <span className="font-sans text-sm font-bold tabular-nums">{hit.info.number}</span>
            </IconTile>
            <span className="min-w-0 flex-1">
                <span className="block break-keep text-sm font-bold">
                    {hit.matched.map((series) => series.name).join(" · ")}
                </span>
                <span className="mt-0.5 block text-[11px] tabular-nums text-ink-soft">
                    {hit.floorLabel} {hit.info.number}번 기기
                </span>
            </span>
            <Icon name="chevron-right" className="shrink-0 text-lg text-ink-soft" />
        </button>
    );
}

function SeriesRow({ series, onOpen }: { series: Series; onOpen: () => void }) {
    const facts = [series.maker, series.price !== undefined ? `${formatWon(series.price)}원` : null].filter(Boolean);
    return (
        <button type="button" aria-haspopup="dialog" onClick={onOpen} className={rowClass}>
            <span className="min-w-0 flex-1">
                <span className="block break-keep text-sm font-bold">{series.name}</span>
                {facts.length > 0 && (
                    <span className="mt-0.5 block text-[11px] tabular-nums text-ink-soft">{facts.join(" · ")}</span>
                )}
            </span>
            <Icon name="chevron-right" className="shrink-0 text-lg text-ink-soft" />
        </button>
    );
}

export interface ShopSearchProps {
    /** 모든 층의 기기 */
    floors: readonly FloorSlots[];
    /** 가챠 목록 전체 */
    series: readonly Series[];
    /** 검색하지 않을 때 보일 것(지도와 기기 목록) */
    children: React.ReactNode;
}

/**
 * 가게의 가챠를 이름으로 찾는 칸(#469). 검색어를 적으면 지도 대신 결과를 보인다 —
 * 이 가게에서 맞는 가챠가 든 기기를 먼저, 그다음 이 가게 기기에서는 확인되지 않은 관련 가챠.
 * 기기 정보를 모두 아는 것은 아니라서 "이 가게에 없다"고 말하지 않는다.
 */
export function ShopSearch({ floors, series, children }: ShopSearchProps) {
    const [query, setQuery] = useState("");
    const [titles, setTitles] = useState<readonly Title[] | null>(null);
    const [machine, setMachine] = useState<MachineHit | null>(null);
    const [picked, setPicked] = useState<Series | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const searching = query.trim() !== "";

    // 작품 이름·별명은 처음 검색할 때 읽는다. 읽지 못해도 시리즈·종류 이름으로는 찾는다
    useEffect(() => {
        if (!searching || titles !== null) return;
        let alive = true;
        loadCatalog()
            .then((catalog) => {
                if (alive) setTitles(catalog.titles.titles);
            })
            .catch(() => {
                if (alive) setTitles([]);
            });
        return () => {
            alive = false;
        };
    }, [searching, titles]);

    const result = useMemo(() => searchShop(query, floors, series, titles ?? []), [query, floors, series, titles]);

    return (
        <>
            <div className="mt-6">
                <Input
                    ref={inputRef}
                    type="search"
                    aria-label="이 가게에서 가챠 찾기"
                    placeholder="작품이나 가챠 이름 (예: 치이카와)"
                    enterKeyHint="search"
                    autoComplete="off"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    icon={<Icon name="search" className="text-lg" />}
                    trailing={
                        query ? (
                            <Button
                                type="button"
                                variant="ghost"
                                shape="circle"
                                size="sm"
                                aria-label="검색어 지우기"
                                leftIcon={<Icon name="close-circle" className="text-lg" />}
                                onClick={() => {
                                    setQuery("");
                                    inputRef.current?.focus();
                                }}
                            />
                        ) : undefined
                    }
                />
            </div>

            {!result && children}

            {result && (
                <div className="mt-6 space-y-8">
                    {/* 결과 수가 바뀌면 화면 읽기 프로그램이 읽어 준다 */}
                    <p role="status" className="sr-only">
                        이 가게 기기 {result.machines.length}곳, 관련 가챠 {result.elsewhere.length}개
                    </p>

                    {result.machines.length === 0 && result.elsewhere.length === 0 ? (
                        // 작품 이름을 읽는 동안에는 "없어요"라고 말하지 않는다
                        titles !== null && (
                            <EmptyState
                                title="찾는 가챠가 목록에 없어요"
                                description="작품 이름이나 가챠 이름을 다르게 적어 보세요."
                            />
                        )
                    ) : (
                        <>
                            <section aria-label="이 가게에 있어요">
                                <h2 className="font-display text-lg">이 가게에 있어요</h2>
                                {result.machines.length > 0 ? (
                                    <ul className="mt-3 space-y-2">
                                        {result.machines.map((hit) => (
                                            <li key={`${hit.floorId}-${hit.info.slot.id}`}>
                                                <MachineRow hit={hit} onOpen={() => setMachine(hit)} />
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="mt-2 text-[13px] text-ink-soft">확인된 기기 중에는 없어요.</p>
                                )}
                            </section>

                            {result.elsewhere.length > 0 && (
                                <section aria-label="관련 가챠">
                                    <h2 className="font-display text-lg">관련 가챠</h2>
                                    <p className="mt-1 text-[13px] text-ink-soft">
                                        이 가게의 기기에서는 아직 확인하지 못했어요. 누르면 어떤 종류가 있는지 보여요.
                                    </p>
                                    <ul className="mt-3 space-y-2">
                                        {result.elsewhere.slice(0, SHOWN_ELSEWHERE).map((each) => (
                                            <li key={each.id}>
                                                <SeriesRow series={each} onOpen={() => setPicked(each)} />
                                            </li>
                                        ))}
                                    </ul>
                                    {result.elsewhere.length > SHOWN_ELSEWHERE && (
                                        <p className="mt-3 text-center text-[13px] text-ink-soft">
                                            {result.elsewhere.length - SHOWN_ELSEWHERE}개가 더 있어요. 이름을 더 적으면
                                            좁혀져요.
                                        </p>
                                    )}
                                </section>
                            )}
                        </>
                    )}
                </div>
            )}

            <MachineDialog info={machine?.info ?? null} onClose={() => setMachine(null)} />
            <SeriesDialog series={picked} onClose={() => setPicked(null)} />
        </>
    );
}

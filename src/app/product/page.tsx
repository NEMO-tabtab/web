"use client";

import { Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { BarcodeScanDialog } from "@/components/barcode/BarcodeScanDialog";
import { Badge, Button, Chip, EmptyState, Icon, Input, PageHeader, PageShell } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { ScrollRow } from "@/components/common/ScrollRow";
import { CutoutBackfill } from "@/components/product/CutoutBackfill";
import { GoodsSwitch } from "@/components/product/GoodsSwitch";
import { SeriesShelves } from "@/components/product/SeriesShelves";
import { StoredProductCard } from "@/components/product/StoredProductCard";
import { Tabs } from "@/components/common/Tabs";
import { barcodeForEmptyResult, registerWithBarcodeHref, scannedQuery } from "@/lib/barcodeSearch";
import type { Product } from "@/lib/db";
import { useProducts } from "@/lib/db/hooks";
import {
    EMPTY_QUERY,
    SORT_OPTIONS,
    facetOptions,
    hasFacet,
    isListed,
    isNarrowed,
    parseProductQuery,
    productQuerySearch,
    queryProducts,
    rememberProductList,
    type FacetField,
    type FacetOption,
    type ProductQuery,
    type ProductView,
} from "@/lib/productSearch";
import { track } from "@/lib/stats";
import { isUnnamed } from "@/lib/quickAdd";
import { collectSeries } from "@/lib/series";
import Loading from "./loading";

export default function ProductPage() {
    // useSearchParams 는 정적 생성 화면에서 Suspense 경계가 있어야 한다
    return (
        <Suspense fallback={<Loading />}>
            <ProductList />
        </Suspense>
    );
}

/**
 * 목록 조건(검색어·정렬·필터)을 이 화면의 상태로 두고 주소(`?q=&sort=…`)에 따라 적는다.
 *
 * 상태가 기준인 이유: 주소를 기준으로 두고 글자마다 되읽으면, 주소 반영이 늦게 도착할 때 옛 값이
 * 한글 조합 중인 입력을 덮는다. 대신 밖에서 주소가 바뀐 경우(검색한 채로 하단 탭 "제품"을 누름 등)는
 * 우리가 적은 값과 구별해 따라간다 — 같은 화면이라 다시 마운트되지 않아 상태가 그대로 남기 때문이다.
 */
function useListQuery() {
    const searchParams = useSearchParams();
    const [query, setQuery] = useState<ProductQuery>(() => parseProductQuery(searchParams));
    /** 주소에 적었지만 아직 useSearchParams 로 돌아오지 않은 쿼리. 적은 순서대로 */
    const pending = useRef<string[]>([]);

    // 상태 → 주소
    useEffect(() => {
        const search = productQuerySearch(query);
        rememberProductList(search);
        if (window.location.search === search) return;
        pending.current.push(search);
        // router.replace 는 화면 데이터를 다시 받으러 가고, push 는 뒤로 가기 기록을 글자마다 쌓는다.
        // history 를 직접 고치면 둘 다 없이 주소만 바뀐다(Next 가 useSearchParams 에 반영한다)
        window.history.replaceState(null, "", `/product${search}`);
    }, [query]);

    // 주소 → 상태
    useEffect(() => {
        const raw = searchParams.toString();
        const search = raw ? `?${raw}` : "";
        const index = pending.current.indexOf(search);
        if (index >= 0) {
            // 우리가 적은 값이 돌아왔다. 이것과 그보다 먼저 적은 값은 이제 기다리지 않는다
            pending.current.splice(0, index + 1);
            return;
        }
        pending.current = [];
        setQuery((prev) => (productQuerySearch(prev) === search ? prev : parseProductQuery(searchParams)));
    }, [searchParams]);

    return [query, setQuery] as const;
}

function ProductList() {
    const products = useProducts();
    const [query, setQuery] = useListQuery();

    // 기기 저장소를 여는 짧은 순간 — 목록과 같은 자리의 스켈레톤을 보여준다
    if (products === undefined) return <Loading />;

    return (
        <>
            <PageShell width="wide" className="space-y-4">
                {/* 제목에는 낙서 밑줄을 깔고, 개수는 작은 글자로 옆에 둔다 */}
                <PageHeader
                    title="내 굿즈"
                    action={
                        <span className="flex items-center gap-3">
                            <span className="font-sans text-sub font-bold tabular-nums text-ink-soft">
                                {products.length}개
                            </span>
                            {/* 분석은 하단 메뉴의 칸이 아니라 여기서 들어간다(#565, 전에는 홈의 인사 카드 #393). 물건이 없으면 볼 것이 없어 두지 않는다 */}
                            {products.length > 0 && (
                                <Link
                                    href="/analysis"
                                    className="hit-44 sticker-press inline-flex h-8 items-center gap-1 rounded-full border-2 border-ink bg-paper px-3 text-xs font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                                >
                                    <Icon name="chart-pie" className="text-sm" />
                                    분석
                                </Link>
                            )}
                        </span>
                    }
                />
                <GoodsSwitch current="owned" />

                {products.length > 0 ? (
                    <ProductBrowser products={products} query={query} setQuery={setQuery} />
                ) : (
                    <EmptyState
                        title="아직 등록한 굿즈가 없어요"
                        description="첫 물건을 네모에게 보여주세요!"
                        action={
                            <Link
                                href="/product/quick"
                                className="sticker sticker-press rounded-full bg-ink px-5 py-2.5 font-display text-paper"
                            >
                                + 굿즈 등록하기
                            </Link>
                        }
                    />
                )}
            </PageShell>
        </>
    );
}

interface ProductBrowserProps {
    products: Product[];
    query: ProductQuery;
    setQuery: React.Dispatch<React.SetStateAction<ProductQuery>>;
}

/** 검색 칸, 필터 칩, 정렬, 결과 목록 */
function ProductBrowser({ products, query, setQuery }: ProductBrowserProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [sortOpen, setSortOpen] = useState(false);
    // 검색칸 오른쪽 버튼으로 바코드를 찍어 찾는다(#442)
    const [scanOpen, setScanOpen] = useState(false);
    /** 방금 찍어 검색칸에 넣은 번호 — 숫자가 아닌 바코드도 결과가 없을 때 '바코드'로 알아보려고 적어 둔다 */
    const [scannedCode, setScannedCode] = useState<string | null>(null);

    // 카드가 많으면 글자마다 목록을 다시 그리느라 입력이 버벅인다 — 입력 칸은 바로, 목록은 한 박자 늦게 따라간다
    const shown = useDeferredValue(query);
    const results = useMemo(() => queryProducts(products, shown), [products, shown]);
    const categories = useMemo(() => facetOptions(products, shown, "category"), [products, shown]);
    const places = useMemo(() => facetOptions(products, shown, "place"), [products, shown]);
    // 빠른 등록(#199)으로 이름 없이 저장한 물건 — 다른 조건과 상관없이 전체에서 센다
    const unnamedCount = useMemo(() => products.filter(isUnnamed).length, [products]);
    // 내놓은(팔아요·바꿔요) 물건(#362) — 다른 조건과 상관없이 전체에서 센다
    const listedCount = useMemo(() => products.filter(isListed).length, [products]);
    // 시리즈별 모아 보기(#201) — 시리즈를 적은 기록이 하나라도 있어야 보기 전환을 띄운다
    const hasSeries = useMemo(() => products.some((product) => product.catalog), [products]);
    const shelves = useMemo(() => collectSeries(results), [results]);
    const loose = useMemo(() => results.filter((product) => !product.catalog).length, [results]);
    const openSeries = useMemo(
        () =>
            query.series === null ? null : (collectSeries(products).find((each) => each.key === query.series) ?? null),
        [products, query.series],
    );
    const seriesView = shown.view === "series" && hasSeries;

    const update = (patch: Partial<ProductQuery>) => setQuery((prev) => ({ ...prev, ...patch }));
    const closeScan = useCallback(() => setScanOpen(false), []);
    /** 찍은 번호를 검색어로 넣는다. 걸려 있던 필터는 풀어, 찾는 굿즈가 가려지지 않게 한다 */
    const handleScanned = useCallback(
        (code: string) => {
            setScanOpen(false);
            setScannedCode(code);
            setQuery((prev) => scannedQuery(prev, code));
            inputRef.current?.blur();
        },
        [setQuery],
    );
    // 정렬은 물건을 빼지 않으므로 그대로 둔다
    const clearConditions = () => setQuery((prev) => ({ ...EMPTY_QUERY, sort: prev.sort, view: prev.view }));

    const narrowed = isNarrowed(query);
    const sortLabel = SORT_OPTIONS.find((option) => option.value === query.sort)?.label;
    const searched = shown.q.trim();
    // 결과가 없는데 검색칸이 바코드면 "이 바코드의 굿즈가 아직 없어요"로 등록까지 잇는다
    const searchedBarcode = barcodeForEmptyResult(searched, scannedCode);
    const hasOtherConditions = isNarrowed({ ...query, q: "" });

    return (
        <>
            <form
                role="search"
                onSubmit={(event) => {
                    // 결과는 칠 때마다 바뀐다 — 엔터는 휴대폰 자판만 내린다
                    event.preventDefault();
                    inputRef.current?.blur();
                }}
            >
                <Input
                    ref={inputRef}
                    type="search"
                    aria-label="내 굿즈에서 찾기"
                    placeholder="이름, 브랜드, 보관 장소로 찾기"
                    enterKeyHint="search"
                    autoComplete="off"
                    value={query.q}
                    onChange={(event) => update({ q: event.target.value })}
                    icon={<Icon name="search" className="text-lg" />}
                    // 오른쪽 버튼 자리: 바코드 찍기(늘 보임) + 검색어 지우기(적었을 때만)
                    className={query.q ? "!pr-[5.25rem]" : "!pr-14"}
                    trailing={
                        <span className="flex items-center">
                            {query.q && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    shape="circle"
                                    size="sm"
                                    aria-label="검색어 지우기"
                                    leftIcon={<Icon name="close-circle" className="text-lg" />}
                                    onClick={() => {
                                        update({ q: "" });
                                        inputRef.current?.focus();
                                    }}
                                />
                            )}
                            <Button
                                type="button"
                                variant="ghost"
                                shape="circle"
                                size="md"
                                className="h-11 w-11"
                                aria-label="바코드로 찾기"
                                leftIcon={<Icon name="barcode" className="text-lg" />}
                                onClick={() => setScanOpen(true)}
                            />
                        </span>
                    }
                />
            </form>

            {hasSeries && (
                <Tabs<ProductView>
                    aria-label="보기 방식"
                    items={VIEW_TABS}
                    value={query.view}
                    // 시리즈별 보기로 갈 때는 걸려 있던 시리즈를 푼다 — 한 시리즈만 남은 선반은 뜻이 없다
                    onChange={(view) => update(view === "series" ? { view, series: null } : { view })}
                />
            )}

            {query.series !== null && (
                <div>
                    <Chip selected onRemove={() => update({ series: null })} onClick={() => update({ series: null })}>
                        시리즈: {openSeries?.name ?? "알 수 없는 시리즈"}
                    </Chip>
                </div>
            )}

            {(unnamedCount > 0 || query.unnamed || listedCount > 0 || query.listed) && (
                <div className="flex flex-wrap gap-2">
                    {(unnamedCount > 0 || query.unnamed) && (
                        <Chip selected={query.unnamed} onClick={() => update({ unnamed: !query.unnamed })}>
                            이름을 안 적은 물건
                            <span className="font-sans tabular-nums opacity-80">{unnamedCount}</span>
                        </Chip>
                    )}
                    {(listedCount > 0 || query.listed) && (
                        <Chip
                            selected={query.listed}
                            onClick={() => {
                                // 통계(#371): 필터를 켠 것만. 동의하지 않았으면 아무 일도 없다
                                if (!query.listed) track("list_filter", { filter: "listed" });
                                update({ listed: !query.listed });
                            }}
                        >
                            내놓은 것<span className="font-sans tabular-nums opacity-80">{listedCount}</span>
                        </Chip>
                    )}
                </div>
            )}

            {/* 이미 등록한 물건도 누끼로 — 오리지 않은 사진이 있을 때만 보인다(#270) */}
            <CutoutBackfill />

            {hasFacet(products, "category") && (
                <FacetRow
                    label="카테고리"
                    field="category"
                    options={categories}
                    value={query.category}
                    onSelect={(category) => update({ category })}
                />
            )}
            {hasFacet(products, "place") && (
                <FacetRow
                    label="보관 장소"
                    field="place"
                    options={places}
                    value={query.place}
                    onSelect={(place) => update({ place })}
                />
            )}

            <div className="flex min-h-8 items-center justify-between gap-3">
                {/* 결과 개수가 바뀌면 화면 읽기 프로그램이 읽어 준다 */}
                <p role="status" className="font-sans text-sub font-bold tabular-nums text-ink-soft">
                    {narrowed ? `${products.length}개 중 ${results.length}개` : ""}
                </p>
                <div className="flex items-center gap-1">
                    {narrowed && results.length > 0 && (
                        <Button variant="ghost" size="sm" onClick={clearConditions}>
                            조건 지우기
                        </Button>
                    )}
                    <Button
                        variant="ghost"
                        size="sm"
                        aria-haspopup="dialog"
                        onClick={() => setSortOpen(true)}
                        rightIcon={<Icon name="chevron-down" />}
                    >
                        <span className="sr-only">정렬: </span>
                        {sortLabel}
                    </Button>
                </div>
            </div>

            {seriesView && results.length > 0 ? (
                <>
                    {shelves.length > 0 ? (
                        <SeriesShelves shelves={shelves} onOpen={(series) => update({ view: "list", series })} />
                    ) : (
                        <EmptyState
                            title="시리즈를 적은 물건이 없어요"
                            description="고른 조건에 맞는 물건 중에는 시리즈를 적은 것이 없어요."
                        />
                    )}
                    {loose > 0 && (
                        <p className="text-center text-sub font-bold text-ink-soft">
                            시리즈를 안 적은 물건 <span className="font-sans tabular-nums">{loose}</span>개는 전체
                            목록에서 볼 수 있어요.
                        </p>
                    )}
                </>
            ) : results.length > 0 ? (
                /* 스크랩북처럼 카드가 조금씩 다른 각도로 붙는다 — 회전은 .paste-grid 가 맡는다 */
                <div className="paste-grid grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(9.75rem,1fr))]">
                    {results.map((product) => (
                        <StoredProductCard
                            key={product.id}
                            product={product}
                            showMemo
                            // '이름을 안 적은 물건'을 골라 둔 때만 이름 칸을 먼저 눌러 연다(#555)
                            fillName={query.unnamed}
                            badge={
                                isUnnamed(product) ? (
                                    <Badge variant="ink" size="sm">
                                        이름 적기
                                    </Badge>
                                ) : product.listing ? (
                                    <Badge variant="success" size="sm">
                                        {product.listing.kind === "sell" ? "팔아요" : "바꿔요"}
                                    </Badge>
                                ) : (
                                    <Badge variant="success" size="sm">
                                        보유 중
                                    </Badge>
                                )
                            }
                        />
                    ))}
                </div>
            ) : searchedBarcode ? (
                <EmptyState
                    title="이 바코드의 굿즈가 아직 없어요"
                    description={`${searchedBarcode} 바코드로 등록한 굿즈를 찾지 못했어요. 이 바코드로 바로 등록할 수 있어요.`}
                    action={
                        <div className="flex flex-col items-center gap-3">
                            <Link
                                href={registerWithBarcodeHref(searchedBarcode)}
                                className="sticker sticker-press rounded-full bg-ink px-5 py-2.5 font-display text-paper"
                            >
                                이 바코드로 등록하기
                            </Link>
                            {hasOtherConditions && (
                                <Button
                                    variant="ghost"
                                    shape="pill"
                                    onClick={() =>
                                        update({
                                            category: null,
                                            place: null,
                                            unnamed: false,
                                            series: null,
                                            listed: false,
                                        })
                                    }
                                >
                                    걸어 둔 조건 지우기
                                </Button>
                            )}
                        </div>
                    }
                />
            ) : (
                <EmptyState
                    title="맞는 물건이 없어요"
                    description={
                        searched
                            ? `'${searched}'(으)로 찾은 물건이 없어요. 다른 낱말로 찾거나 조건을 지워 보세요.`
                            : "고른 조건에 맞는 물건이 없어요. 조건을 지워 보세요."
                    }
                    action={
                        <Button variant="secondary" shape="pill" onClick={clearConditions}>
                            조건 지우기
                        </Button>
                    }
                />
            )}

            {/* 바코드를 찍는 창 — 열려 있는 동안만 카메라를 켠다(#442) */}
            <BarcodeScanDialog
                open={scanOpen}
                onClose={closeScan}
                onScanned={handleScanned}
                problemHint="검색칸에 바코드 숫자를 직접 넣어도 돼요."
            />

            {/* 라디오 대신 버튼 목록 — 라디오는 화살표 키로 옮기는 순간 값이 바뀌어, 고르자마자 닫으면 키보드로 고를 수 없다 */}
            <Modal open={sortOpen} onClose={() => setSortOpen(false)} title="정렬">
                <ul className="space-y-1">
                    {SORT_OPTIONS.map((option) => {
                        const selected = option.value === query.sort;
                        return (
                            <li key={option.value}>
                                <Button
                                    variant={selected ? "secondary" : "ghost"}
                                    fullWidth
                                    aria-pressed={selected}
                                    className="justify-between"
                                    rightIcon={selected ? <Icon name="check" /> : undefined}
                                    onClick={() => {
                                        update({ sort: option.value });
                                        setSortOpen(false);
                                    }}
                                >
                                    {option.label}
                                </Button>
                            </li>
                        );
                    })}
                </ul>
            </Modal>
        </>
    );
}

const VIEW_TABS = [
    { value: "list", label: "전체 목록" },
    { value: "series", label: "시리즈별" },
] as const satisfies readonly { value: ProductView; label: string }[];

interface FacetRowProps {
    label: string;
    field: FacetField;
    options: FacetOption[];
    value: string | null;
    onSelect: (value: string | null) => void;
}

/**
 * 필터 칩 한 줄. 넓은 화면에서도 줄을 바꾸지 않고 한 줄로 두며, 넘치면 옆으로 넘긴다(#385).
 * 넘기는 줄(스크롤바)은 숨기고 끝을 흐리게 해서 이어짐을 보여 주고, 마우스가 있으면 화살표와 휠로도 넘긴다.
 * 고른 칩이 화면 밖이면 보이는 자리로 옮긴다.
 */
function FacetRow({ label, field, options, value, onSelect }: FacetRowProps) {
    return (
        // 값이 "" 인 칩(미지정)과 아무것도 안 고른 상태(null)를 구별한다
        <ScrollRow label={label} revealKey={value === null ? "all" : `value:${value}`}>
            <span aria-hidden="true" className="mr-1 shrink-0 text-xs font-bold text-ink-soft">
                {label}
            </span>
            <Chip selected={value === null} onClick={() => onSelect(null)}>
                전체
            </Chip>
            {options.map((option) => (
                <Chip
                    key={`${field}:${option.value}`}
                    selected={value === option.value}
                    // 고른 칩을 다시 누르면 푼다
                    onClick={() => onSelect(value === option.value ? null : option.value)}
                >
                    {option.label}
                    <span className="font-sans tabular-nums opacity-80">{option.count}</span>
                </Chip>
            ))}
        </ScrollRow>
    );
}

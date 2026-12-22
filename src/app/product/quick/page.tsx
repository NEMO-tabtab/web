"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
    ActionBar,
    Button,
    Card,
    Heading,
    Icon,
    Input,
    PageHeader,
    PageShell,
    Section,
    Text,
} from "@/components/common";
import { PriceInput } from "@/components/common/PriceInput";
import { cn } from "@/lib/cn";
import { useAiAccess } from "@/lib/ai/useAiAccess";
import { useInboxSnapshot, useProducts } from "@/lib/db/hooks";
import { rememberSeen, removeInboxItems, saveInboxCommon } from "@/lib/db/inbox";
import { inboxRecords, needsName } from "@/lib/inbox/records";
import { saveCoverCutout } from "@/lib/cutout/covers";
import { FIRST_DOWNLOAD_BYTES } from "@/lib/cutout/engine";
import { countProducts, createProduct } from "@/lib/db/products";
import { ModelDownloadAsk } from "@/components/cutout/ModelDownloadAsk";
import { GoodsSplitDialog } from "@/components/product/GoodsSplitDialog";
import { PhotoFillPanel } from "@/components/product/PhotoFillPanel";
import { PhotoLimitNotice } from "@/components/product/PhotoLimitNotice";
import { ProductLimitDialog } from "@/components/product/ProductLimitDialog";
import { ProductLimitNotice } from "@/components/product/ProductLimitNotice";
import { PullResultCard } from "@/components/product/PullResultCard";
import { productListHref } from "@/lib/productSearch";
import { placeAll, type Placement } from "@/lib/pullResult";
import { QUICK_CATEGORY, QUICK_MAX, quickDefaults } from "@/lib/quickAdd";
import { photoMaxBytesFor, photoScreenMessage, screenPhotos } from "@/lib/quota/photoLimit";
import { currentProductLimit } from "@/lib/quota/currentLimit";
import { extendLimit } from "@/lib/quota/limitExtension";
import { EXTENDED_PRODUCT_LIMIT, isProductLimitError } from "@/lib/quota/productLimit";
import { useProductRoom } from "@/lib/quota/useProductRoom";
import { readPendingIntake } from "@/lib/inbox/intake";
import { canGoBackInApp, hasMoved } from "@/lib/navTrail";
import { mySeries } from "@/lib/series";
import { track } from "@/lib/stats";
import { SeriesField } from "../components/SeriesField";
import { DraftRow } from "./_components/DraftRow";
import { useQuickDrafts } from "./_components/useQuickDrafts";

/** 휴대폰 저장 공간 표시와 같은 단위(MiB)로 — 결정 기록 0010 의 "약 19MB" 와 같은 값이다 */
const FIRST_DOWNLOAD_MB = Math.round(FIRST_DOWNLOAD_BYTES / 1024 / 1024);

/** 쓸 때 오리는 도구를 받는 줄 — 처음 한 번 크기를 알리고, 누를 때만 받는다(0010) */
function CutterRow({ failed, onStart }: { failed: boolean; onStart: () => void }) {
    return (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-nemo bg-cream px-3 py-2">
            <Text size="xs" weight="bold" role="status">
                {failed ? "지금은 오리지 못했어요." : "물건만 오려서 볼까요?"}
                <span className="block font-normal text-ink-soft">처음 한 번 약 {FIRST_DOWNLOAD_MB}MB를 받아요</span>
            </Text>
            <Button size="sm" variant="secondary" className="shrink-0" onClick={onStart}>
                {failed ? "다시 해 보기" : "오려 보기"}
            </Button>
        </div>
    );
}

const pickButton = cn(
    "sticker sticker-press rounded-nemo bg-cream text-ink",
    "flex flex-1 flex-col items-center justify-center gap-1 py-5",
    "focus-visible:outline-ink focus-visible:outline-3 focus-visible:outline-offset-2",
    "disabled:opacity-50",
);

/**
 * 빠른 등록(#199) — 사진 한 장이 물건 하나. 이름은 나중에 적어도 되고, 값·구매처는 한 번만 적는다.
 * 매장에서 서서 한 손으로 쓰는 화면이라 꼭 적어야 하는 칸을 두지 않는다.
 */
export default function QuickAddPage() {
    const router = useRouter();
    const products = useProducts();
    const cameraRef = useRef<HTMLInputElement>(null);
    const galleryRef = useRef<HTMLInputElement>(null);
    // 저장 중 표시는 다시 그려진 뒤에야 버튼을 막는다 — 같은 순간 두 번 눌리는 것은 ref 로 막는다
    const savingRef = useRef(false);

    const stored = useInboxSnapshot();
    const aiAccess = useAiAccess();
    // 로그인하지 않으면 10개까지만 담는다(#311)
    const quota = useProductRoom();
    /** 사진을 고르다 5MB 규칙에 걸렸을 때의 안내. 다음에 고르면 바뀌거나 사라진다 */
    const [photoNotice, setPhotoNotice] = useState<string | null>(null);
    const {
        drafts,
        room,
        pending,
        unsaved,
        warnings,
        addFiles,
        patch,
        remove,
        ask,
        asking,
        askableCount,
        askableAllCut,
        cutter,
        hasUncut,
        startCutting,
        recheckCutter,
        splitDraft,
        goods,
    } = useQuickDrafts(stored);
    /** 물건마다 나누는 창에 열려 있는 사진(#495) */
    const [splitting, setSplitting] = useState<(typeof drafts)[number] | null>(null);
    const [price, setPrice] = useState("");
    const [purchasePlace, setPurchasePlace] = useState("");
    const [seriesName, setSeriesName] = useState("");
    const seriesSuggestions = useMemo(() => mySeries(products ?? []), [products]);
    const hasSeries = seriesName.trim() !== "";
    const [isSaving, setIsSaving] = useState(false);
    /** 한도에 막혔을 때 그 한도(10 또는 30). 없으면 창을 열지 않는다(#482) */
    const [limitPrompt, setLimitPrompt] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    /** 이 화면을 연 뒤로 기록한 수와, 그중 이름을 안 적은 수 */
    const [saved, setSaved] = useState({ count: 0, unnamed: 0 });
    /** 방금 등록한 묶음의 반응(#202). seq 가 바뀌면 카드를 새로 그려 움직임을 다시 튼다 */
    const [result, setResult] = useState<{
        seq: number;
        placements: Placement[];
        hasUnnamed: boolean;
        /** 방금 저장한 물건 — 반응 카드가 대표 사진을 오린다(누끼, #262) */
        productIds: string[];
    } | null>(null);

    // 등록할 때마다 목록이 바뀌어도 "지난번 값"은 화면을 열었을 때의 것으로 둔다 — 방금 넣은 값이 되돌아와 덮지 않게
    const [defaults, setDefaults] = useState<ReturnType<typeof quickDefaults>>(null);
    const defaultsRead = useRef(false);
    useEffect(() => {
        if (!products || !stored || defaultsRead.current) return;
        defaultsRead.current = true;
        const found = quickDefaults(products, new Date());
        setDefaults(found);
        // 대기 중이거나 담는 중인 사진이 있으면 그때 적어 둔 값을 그대로 잇는다
        const waiting = stored.items.length > 0 || readPendingIntake() > 0;
        // 오늘 이미 등록했다면 같은 자리에서 이어 뽑는 중으로 보고 미리 채운다
        const today = found?.fromToday ? found : null;
        const common = waiting
            ? stored.common
            : {
                  price: today?.price ? String(today.price) : "",
                  purchasePlace: today?.purchasePlace ?? "",
                  seriesName: "",
              };
        setPrice(common.price);
        setPurchasePlace(common.purchasePlace);
        setSeriesName(common.seriesName);
        // 바뀐 것이 없어도 적는다 — 지난 묶음의 값이 남아 있다가 새 사진에 붙지 않게
        void saveInboxCommon(common).catch(() => {});
    }, [products, stored]);

    // 함께 넣을 값도 대기함에 적어 둔다 — 읽어 오기 전의 빈 값으로 덮지 않게, 읽은 뒤에만
    useEffect(() => {
        if (!defaultsRead.current) return;
        // 적지 못해도 화면의 값은 그대로 쓴다
        void saveInboxCommon({ price, purchasePlace, seriesName }).catch(() => {});
    }, [price, purchasePlace, seriesName]);

    // 기록하기 버튼은 화면 아래에 있다 — 저장하면 맨 위의 결과가 보이도록 올려 준다
    const resultRef = useRef<HTMLDivElement>(null);
    const resultSeq = result?.seq;
    useEffect(() => {
        if (resultSeq === undefined) return;
        const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        resultRef.current?.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });
    }, [resultSeq]);

    // 하단 메뉴의 '등록'은 어느 화면에서든 연다 — 들어온 화면으로 돌아가고, 주소를 바로 열었으면 제품 목록으로 간다(#250)
    const handleBack = () => {
        const navigation = (window as { navigation?: { canGoBack?: boolean } }).navigation;
        if (canGoBackInApp(navigation, hasMoved())) router.back();
        else router.replace(productListHref());
    };

    const canOfferLast = useMemo(
        () =>
            defaults !== null &&
            !defaults.fromToday &&
            (defaults.price > 0 || defaults.purchasePlace !== "") &&
            price === "" &&
            purchasePlace === "",
        [defaults, price, purchasePlace],
    );

    const handleFiles = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        // 같은 사진을 다시 고를 수 있게 비운다
        event.target.value = "";
        if (files.length === 0) return;
        setError(null);
        // 로그인하지 않으면 사진 한 장은 5MB까지다(#388). 사진 한 장이 물건 하나라 장수는 따지지 않고, 크기는 줄이기 전의 원본 파일로 센다
        const { accepted, ...screened } = screenPhotos(files, {
            have: 0,
            perProduct: Infinity,
            maxBytes: photoMaxBytesFor(quota.loggedIn),
        });
        setPhotoNotice(quota.loggedIn ? null : photoScreenMessage(screened));
        if (accepted.length === 0) return;
        void addFiles(accepted);
    };

    const handleSave = async () => {
        if (savingRef.current || drafts.length === 0) return;
        savingRef.current = true;
        setIsSaving(true);
        setError(null);

        const batch = drafts;
        // 한도와 담아 둔 수는 누르는 순간에 읽는다 — '계속 담기'로 방금 늘렸어도, 다른 탭에서 담았어도 맞게
        const limit = currentProductLimit();
        const room = Math.max(0, limit - (await countProducts()));
        // 늘려 받을 수 있는데 이번에 다 못 담으면 일부만 담지 않고 먼저 창을 띄운다(#482). 한 장도 못 담을 때도 띄운다
        if (batch.length > room && (room === 0 || limit < EXTENDED_PRODUCT_LIMIT)) {
            setLimitPrompt(limit);
            savingRef.current = false;
            setIsSaving(false);
            return;
        }
        // 이미 30개까지 늘려 받았으면 남은 자리만큼만 기록하고, 나머지는 화면에 그대로 둔다(#311)
        const allowed = Math.min(batch.length, room);
        let left = batch.length - allowed;
        const records = inboxRecords(batch, {
            price,
            purchasePlace,
            category: defaults?.category ?? QUICK_CATEGORY,
            seriesName,
        });
        const inputs = records.map((record) => record.input);

        // 저장하기 전의 기록 — 방금 넣은 것이 새 종류인지 가를 기준이다
        const before = products ?? [];
        let done = 0;
        let unnamed = 0;
        const created: string[] = [];
        try {
            // 하나씩 저장한다 — 중간에 실패해도 앞의 것은 남고, 남은 사진은 화면에 그대로 둔다
            for (const [index, { id, input, photos }] of records.entries()) {
                if (index >= allowed) break;
                // 대기 항목의 id 를 물건의 id 로 — 중간에 끊겨 다시 눌러도 두 번 저장되지 않는다
                created.push(await createProduct(input, photos, id));
                done += 1;
                // 통계(#371): 어디서 저장했는지, 사진·시리즈가 있는지만. 동의하지 않았으면 아무 일도 없다
                track("product_saved", { source: "quick", photo: photos.length > 0, series: hasSeries });
                const { hash } = batch[index];
                // 같은 사진을 다음에 알아보려는 것. 못 적거나 못 빼도 위의 id 덕분에 같은 물건이 두 번 생기지는 않는다
                if (hash) await rememberSeen([{ hash, productId: id }]).catch(() => {});
                // 대기함에서 오려 둔 모양은 그대로 붙인다. 못 붙여도 기록은 남고 나중에 다시 오릴 수 있다
                const { mask } = batch[index];
                if (mask && photos.length > 0) await saveCoverCutout(id, mask).catch(() => {});
                await removeInboxItems([id]).catch(() => {});
                // 시리즈를 골랐으면 이름을 안 적어도 시리즈 이름으로 저장된다
                if (!batch[index].name.trim() && !hasSeries) unnamed += 1;
            }
        } catch (caught) {
            if (isProductLimitError(caught)) {
                // 다른 탭에서 먼저 찼다 — 남은 사진은 그대로 둔다
                left = batch.length - done;
            } else {
                // 무엇을 적었는지는 로그에 남기지 않는다(R4). 화면에서 알리고 남은 사진은 다시 시도할 수 있게 둔다
                left = 0;
                setError(`${batch.length - done}개를 기록하지 못했어요. 저장 공간을 확인하고 다시 눌러 주세요.`);
            }
        }
        if (left > 0) setError(`${left}개는 남겨 뒀어요. 로그인하면 이어서 담을 수 있어요.`);

        const savedKeys = new Set(batch.slice(0, done).map((draft) => draft.id));
        remove(savedKeys);
        setSaved((prev) => ({ count: prev.count + done, unnamed: prev.unnamed + unnamed }));
        if (done > 0) {
            setResult((prev) => ({
                seq: (prev?.seq ?? 0) + 1,
                placements: placeAll(before, inputs.slice(0, done)),
                hasUnnamed: unnamed > 0,
                productIds: created,
            }));
        }
        savingRef.current = false;
        setIsSaving(false);
    };

    const unnamedWithoutPhoto = drafts.filter((draft) => needsName(draft, seriesName)).length;
    // 30개까지 늘려 받고도 다 담았을 때만 '더 못 담는다'. 10개에 닿은 것만으로는 막지 않는다 — 누르면 창이 늘려 준다(#482)
    const limitReached = quota.ready && !quota.loggedIn && quota.reach <= 0;
    // 이번에 기록할 수 있는 수 — 로그인하지 않았으면 늘려 받는 것까지 센다
    const savable = quota.ready ? Math.min(drafts.length, quota.reach) : drafts.length;

    return (
        <PageShell className="space-y-6">
            <PageHeader
                title="빠른 등록"
                description="사진만 찍어 두고, 이름은 나중에 적어도 돼요."
                onBack={handleBack}
            />

            <ProductLimitNotice quota={quota} wanted={drafts.length} />
            <ProductLimitDialog
                open={limitPrompt !== null}
                limit={limitPrompt ?? quota.limit}
                onClose={() => setLimitPrompt(null)}
                onContinue={() => {
                    // 30개로 늘리고, 하려던 저장을 그대로 이어서 한다. 저장하는 쪽이 한도를 그때그때 읽는다
                    extendLimit();
                    setLimitPrompt(null);
                    void handleSave();
                }}
            />

            <GoodsSplitDialog
                draft={splitting}
                // 원래 사진 한 장이 빠지고 고른 물건들이 들어간다
                maxPick={room + 1}
                onClose={() => setSplitting(null)}
                onSplit={async (source, items) => {
                    await splitDraft(source, items);
                    setSplitting(null);
                }}
            />

            {result && (
                <div ref={resultRef} className="scroll-mt-4">
                    <PullResultCard
                        key={result.seq}
                        placements={result.placements}
                        totalCount={saved.count}
                        hasUnnamed={result.hasUnnamed}
                        productIds={result.productIds}
                        canContinue={!limitReached}
                    />
                </div>
            )}

            <Section
                title="사진"
                description={
                    `사진 한 장이 물건 하나예요. 한 장에 여러 개가 있으면 나눠 담을 수 있어요. ${QUICK_MAX}장까지 담아 두고 나중에 기록해도 돼요.` +
                    // 읽기 전에는 말하지 않는다 — 화면이 처음 그려질 때 로그인한 사람에게 안내가 번쩍이지 않게
                    (quota.ready && !quota.loggedIn ? " 로그인하지 않으면 사진 한 장은 5MB까지 담을 수 있어요." : "")
                }
            >
                {/* 카메라는 찍을 때마다 한 장씩, 앨범은 여러 장을 한꺼번에 */}
                <input
                    ref={cameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleFiles}
                    className="hidden"
                />
                <input
                    ref={galleryRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleFiles}
                    className="hidden"
                />
                <div className="flex gap-3">
                    <button
                        type="button"
                        className={pickButton}
                        // 대기함을 읽기 전에는 몇 장이 남았는지 모른다
                        disabled={!stored || room <= 0}
                        onClick={() => cameraRef.current?.click()}
                    >
                        <Icon name="camera" className="text-2xl" />
                        <span className="text-[13px] font-bold">사진 찍기</span>
                    </button>
                    <button
                        type="button"
                        className={pickButton}
                        // 대기함을 읽기 전에는 몇 장이 남았는지 모른다
                        disabled={!stored || room <= 0}
                        onClick={() => galleryRef.current?.click()}
                    >
                        <Icon name="image" className="text-2xl" />
                        <span className="text-[13px] font-bold">앨범에서 고르기</span>
                    </button>
                    {/* 사진이 없거나 바코드·메모까지 적고 싶을 때의 길 — 자세한 등록으로 간다(#250) */}
                    <Link href="/product/add" className={pickButton}>
                        <Icon name="pencil" className="text-2xl" />
                        <span className="text-[13px] font-bold">자세히 적기</span>
                    </Link>
                </div>

                {photoNotice && <PhotoLimitNotice message={photoNotice} className="mt-3" />}

                {pending > 0 && (
                    <Text size="xs" tone="muted" className="mt-3" role="status">
                        사진 {pending}장을 담는 중이에요…
                    </Text>
                )}
                {unsaved && (
                    <Text size="xs" tone="danger" className="mt-3" role="alert">
                        기기에 담아 두지 못했어요. 이 화면을 벗어나기 전에 기록해 주세요.
                    </Text>
                )}

                {/* 사진을 넣으면 AI 로 채우는 길이 먼저 보이게 목록 위에 둔다(#324). 시리즈를 골랐으면 이름은 시리즈 이름으로 들어가므로 물어볼 것이 없다 */}
                {drafts.length > 0 && !hasSeries && (
                    <div className="mt-4">
                        <PhotoFillPanel
                            label="사진으로 이름 채우기"
                            busyLabel={`물어보는 중… ${asking.progress ?? ""}`}
                            busy={asking.progress !== null}
                            disabled={askableCount === 0}
                            alreadyCut={askableAllCut}
                            onAsk={() => void ask()}
                            message={asking.message}
                            loginNotice="로그인하면 AI가 사진을 보고 이름을 채워 줘요."
                        />
                    </div>
                )}

                {drafts.length > 0 && (
                    <ul className="mt-4 space-y-3">
                        {drafts.map((draft, index) => (
                            <DraftRow
                                key={draft.id}
                                draft={draft}
                                index={index}
                                hasSeries={hasSeries}
                                aiReady={aiAccess}
                                commonPrice={price}
                                warnings={warnings[draft.id]}
                                goods={goods[draft.id]}
                                // 오리는 도구가 준비된 기기에서만 — 도구를 받는 일은 아래의 '오려 보기'가 묻는다
                                onSplit={
                                    cutter === "on" && draft.keepPhoto !== false ? () => setSplitting(draft) : undefined
                                }
                                onChange={(change) => patch(draft.id, change)}
                                onRemove={() => remove(new Set([draft.id]))}
                            />
                        ))}
                    </ul>
                )}
                {/* 오리는 도구를 받은 적이 없으면 눌러야 받는다 — 모바일 데이터로 모르는 사이에 받지 않게(0010).
                    연결 종류를 모르는 기기(아이폰)는 먼저 미리 받아 둘지 한 번 묻고, 답한 뒤에는 이 줄로 돌아온다(#559) */}
                {hasUncut && cutter === "ask" && (
                    <ModelDownloadAsk
                        className="mt-4"
                        onFinished={recheckCutter}
                        fallback={<CutterRow failed={false} onStart={startCutting} />}
                    />
                )}
                {hasUncut && cutter === "failed" && <CutterRow failed onStart={startCutting} />}
            </Section>

            <Card padding="sm" className="space-y-4">
                {/* 문장으로 풀지 않고 제목이 누구에게 적용되는지 말한다(#350) */}
                <Heading level={3} as="h2" underline>
                    모든 물건에 같이 넣기
                </Heading>
                <SeriesField seriesName={seriesName} onSeriesChange={setSeriesName} suggestions={seriesSuggestions} />
                {/* 가격은 9자리까지 적으므로 칸을 더 준다 — 가장 좁은 화면에서도 다 보인다(#397) */}
                <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-3">
                    <PriceInput
                        label="1개 값"
                        placeholder="0"
                        icon={<span className="font-bold text-ink-soft">₩</span>}
                        value={price}
                        onValueChange={setPrice}
                    />
                    <Input
                        label="구매처"
                        placeholder="예: 홍대 가챠샵"
                        value={purchasePlace}
                        onChange={(event) => setPurchasePlace(event.target.value)}
                    />
                </div>
                {canOfferLast && defaults && (
                    <Button
                        variant="secondary"
                        shape="pill"
                        size="sm"
                        onClick={() => {
                            setPrice(defaults.price ? String(defaults.price) : "");
                            setPurchasePlace(defaults.purchasePlace);
                        }}
                    >
                        지난번 값 넣기
                        {defaults.price > 0 && (
                            <span className="font-sans tabular-nums"> · ₩{defaults.price.toLocaleString("ko-KR")}</span>
                        )}
                        {defaults.purchasePlace && <span> · {defaults.purchasePlace}</span>}
                    </Button>
                )}
            </Card>

            {/* 화면당 먹 채움 버튼은 하나 — 기록하기가 그 자리를 가져간다. 사진이 많아져도 늘 보이게 화면 아래에 붙이고,
                버튼이 못 눌리는 까닭과 저장하지 못한 안내도 함께 보인다(#497) */}
            <ActionBar>
                {error && (
                    <Text size="sm" tone="danger" weight="bold" role="alert">
                        {error}
                    </Text>
                )}
                {unnamedWithoutPhoto > 0 && (
                    <Text size="xs" tone="danger" role="alert">
                        사진을 남기지 않는 물건 {unnamedWithoutPhoto}개에 이름을 적어 주세요.
                    </Text>
                )}
                <Button
                    fullWidth
                    size="lg"
                    isLoading={isSaving}
                    disabled={drafts.length === 0 || unnamedWithoutPhoto > 0}
                    className="font-display text-lg"
                    onClick={handleSave}
                >
                    {limitReached
                        ? "로그인하면 더 담을 수 있어요"
                        : drafts.length > 0
                          ? `${savable}개 기록하기`
                          : "사진을 먼저 넣어 주세요"}
                </Button>
            </ActionBar>
        </PageShell>
    );
}

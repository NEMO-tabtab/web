"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

import {
    ActionBar,
    Badge,
    Button,
    Card,
    Checkbox,
    Chip,
    Heading,
    Icon,
    Input,
    PageHeader,
    PageShell,
    Section,
    Text,
    Textarea,
} from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { PriceInput } from "@/components/common/PriceInput";
import { CutoutEditor } from "@/components/cutout/CutoutEditor";
import { StickerSheet } from "@/components/cutout/StickerSheet";
import { ListingCardSheet } from "@/components/product/ListingCardSheet";
import { PhotoFillPanel } from "@/components/product/PhotoFillPanel";
import { PhotoLimitNotice } from "@/components/product/PhotoLimitNotice";
import { ProductLimitDialog } from "@/components/product/ProductLimitDialog";
import { ProductLimitNotice } from "@/components/product/ProductLimitNotice";
import { SaveNod } from "@/components/product/SaveNod";
import type { GoodsAlternativeFill } from "@/lib/ai/goodsRecognition";
import {
    PHOTO_FILL_MESSAGES,
    applyAlternative,
    filledMessage,
    fillRegistration,
    recognizePhoto,
    type AppliedFill,
} from "@/lib/ai/photoFill";
import { cutOutLater } from "@/lib/cutout/covers";
import { fillEmptyFields, lookupBarcode, shouldOfferContribution, type BarcodeContribution } from "@/lib/api/barcode";
import { API_CONFIGURED } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import type { Product, ProductCatalog, ProductImage, ProductOrigin, ProductStatus, Wish } from "@/lib/db";
import { useObjectUrl, useProducts } from "@/lib/db/hooks";
import {
    MAX_IMAGES,
    addMemoLine,
    createProduct,
    deleteProduct,
    newId,
    normalizeListing,
    updateProduct,
    type ProductInput,
} from "@/lib/db/products";
import { markWishGot } from "@/lib/db/wishes";
import { wishToProductFields } from "@/lib/wish/view";
import { compressImage } from "@/lib/image";
import type { ListingCardSource } from "@/lib/listingCardRender";
import { productListHref } from "@/lib/productSearch";
import {
    isPhotoLimitError,
    photoMaxBytesFor,
    photoScreenMessage,
    photosPerProductFor,
    screenPhotos,
} from "@/lib/quota/photoLimit";
import { extendLimit } from "@/lib/quota/limitExtension";
import { isProductLimitError } from "@/lib/quota/productLimit";
import { useProductRoom } from "@/lib/quota/useProductRoom";
import { track } from "@/lib/stats";
import { editableName, nameOrUnnamed } from "@/lib/quickAdd";
import { GACHA_LABEL, isGacha } from "@/lib/gacha";
import {
    OTHER_CATEGORY,
    categoryChips,
    isPlaceholderCategory,
    recommendedCategories,
    usedCategories,
} from "@/lib/categories";
import { mySeries, toCatalog } from "@/lib/series";
import type { Series } from "@/lib/shops/schema";
import { BarcodeScanDialog } from "@/components/barcode/BarcodeScanDialog";
import { showToast } from "@/lib/toast";

import { BarcodeShareDialog } from "./BarcodeShareDialog";
import { CategorySheet } from "./CategorySheet";
import { EMPTY_LISTING, ListingField, type ListingDraft } from "./ListingField";
import { OriginField } from "./OriginField";
import { SeriesField } from "./SeriesField";

/**
 * 제품 상태는 이모지 없이 낱말만 쓴다 — 손그림 시스템의 색은 먹 하나뿐이라
 * 컬러 이모지가 들어오면 볼터치(유일한 포인트 컬러)의 자리를 빼앗는다.
 * 나쁨 → 미개봉 순서 자체가 이미 등급을 말해준다.
 */
const STATUS_OPTIONS = [
    { value: "BAD", label: "나쁨" },
    { value: "POOR", label: "보통" },
    { value: "GOOD", label: "좋음" },
    { value: "EXCELLENT", label: "아주 좋음" },
    { value: "NEW", label: "미개봉" },
] as const satisfies readonly { value: ProductStatus; label: string }[];

/** 입력 중인 값. 숫자 칸은 입력 그대로(문자열) 두고 저장할 때 숫자로 바꾼다. */
interface FormState {
    name: string;
    price: string;
    count: string;
    isGift: boolean;
    category: string;
    status: ProductStatus;
    place: string;
    modelName: string;
    brandName: string;
    barcode: string;
    purchaseDate: string;
    purchasePlace: string;
    memo: string;
    /** 뽑은 굿즈샵·기기·단. 고르지 않았으면 null */
    origin: ProductOrigin | null;
    /** 시리즈·종류 이름(#201). 저장할 때 catalog 로 바꾼다 */
    seriesName: string;
    variantName: string;
    /** 내놓기(#362). 저장할 때 listing 으로 바꾼다 */
    listing: ListingDraft;
}

/** 화면에 올린 사진 한 장. 이미 저장된 사진이면 storedId 가 있다. */
interface PhotoDraft {
    key: string;
    blob: Blob;
    storedId?: string;
}

const EMPTY_FORM: FormState = {
    name: "",
    price: "",
    count: "1",
    isGift: false,
    category: OTHER_CATEGORY,
    status: "GOOD",
    place: "",
    modelName: "",
    brandName: "",
    barcode: "",
    purchaseDate: "",
    purchasePlace: "",
    memo: "",
    origin: null,
    seriesName: "",
    variantName: "",
    listing: EMPTY_LISTING,
};

const fromProduct = (product: Product): FormState => ({
    // 이름을 안 적고 저장한 물건(#199)은 칸을 비워 보여 준다 — 바로 적을 수 있게
    name: editableName(product.name),
    price: product.price ? String(product.price) : "",
    count: String(product.count),
    isGift: product.isGift,
    category: product.category,
    status: product.status,
    place: product.place,
    modelName: product.modelName,
    brandName: product.brandName,
    barcode: product.barcode,
    purchaseDate: product.purchaseDate,
    purchasePlace: product.purchasePlace,
    memo: product.memo,
    // 이 필드가 생기기 전에 만든 기록에는 없다
    origin: product.origin ?? null,
    seriesName: product.catalog?.seriesName ?? "",
    variantName: product.catalog?.variantName ?? "",
    listing: product.listing
        ? {
              kind: product.listing.kind,
              price: product.listing.askingPrice ? String(product.listing.askingPrice) : "",
              note: product.listing.note,
          }
        : EMPTY_LISTING,
});

/** `known` — 고치기 전의 시리즈·종류나 굿즈샵 기기에서 고른 시리즈. 이름이 그대로면 그 id 를 잇는다 */
const toInput = (
    { seriesName, variantName, listing, ...form }: FormState,
    known: ProductCatalog | null,
): ProductInput => ({
    ...form,
    price: Number(form.price) || 0,
    count: Number(form.count) || 1,
    catalog: toCatalog(seriesName, variantName, known),
    // 늘 넘긴다 — 안 내놓음으로 바꾸면 null 이라 저장된 내놓기가 지워진다
    listing: listing.kind
        ? { kind: listing.kind, askingPrice: Number(listing.price) || null, note: listing.note }
        : null,
});

/**
 * 상세 정보 칸에 무엇이든 적혀 있으면 처음부터 펼쳐 둔다.
 * 모델명은 화면에서 숨겨서(#398) 적혀 있어도 펼칠 까닭이 아니다 — 저장된 값은 그대로 두고 저장할 때 다시 넣는다.
 */
const hasDetails = (form: FormState) =>
    Boolean(form.brandName || form.place || form.barcode || form.purchaseDate || form.purchasePlace || form.memo);

/** 수량은 네 자리(9,999)까지 받는다 */
const COUNT_MAX_DIGITS = 4;
const COUNT_MAX = 10 ** COUNT_MAX_DIGITS - 1;

type ProductFormProps =
    /** `fromWish` — 찜의 "손에 넣었어요"에서 왔을 때 그 찜. 적어 둔 것을 채우고, 저장하면 이어 준다(#219) */
    | { mode: "add"; initialBarcode?: string; fromWish?: Wish }
    | { mode: "edit"; product: Product; images: ProductImage[] };

/** 칩 묶음 라벨 — Input/Textarea 의 라벨과 같은 결로 맞춘다. 필드 라벨은 한 가지 모양만 쓴다. */
const groupLabel = "mb-2 block text-[13px] font-bold text-ink";

/** 사진 한 장의 미리보기. Blob 을 URL 로 바꾸고 화면에서 빠질 때 해제한다. */
function PhotoPreview({ blob, alt }: { blob: Blob; alt: string }) {
    const url = useObjectUrl(blob);
    if (!url) return null;
    return <Image src={url} alt={alt} fill sizes="33vw" className="object-cover" />;
}

/** 바코드로 상품 정보를 찾은 결과를 한 줄로 알린다. null 이면 아무것도 보이지 않는다 */
type BarcodeNotice = { tone: "default" | "muted"; message: string } | null;

const BARCODE_NOTICES = {
    loading: { tone: "muted", message: "바코드로 상품 정보를 찾고 있어요. 기다리지 않고 바로 적어도 돼요." },
    offline: { tone: "muted", message: "오프라인이라 상품 정보를 찾지 않았어요. 직접 적어 주세요." },
    notFound: { tone: "muted", message: "이 바코드의 상품 정보를 찾지 못했어요. 직접 적어 주세요." },
    failed: { tone: "muted", message: "상품 정보를 불러오지 못했어요. 직접 적어 주세요." },
    untouched: { tone: "muted", message: "이미 적은 내용이 있어 바코드 정보로 바꾸지 않았어요." },
} as const satisfies Record<string, BarcodeNotice>;

export default function ProductForm(props: ProductFormProps) {
    const { mode } = props;
    const router = useRouter();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const nameInputRef = useRef<HTMLInputElement>(null);
    // 저장 중 표시(isSaving)는 다시 그려진 뒤에야 버튼을 막는다 — 같은 순간 두 번 눌리는 것은 ref 로 막는다
    const savingRef = useRef(false);

    const [formData, setFormData] = useState<FormState>(() =>
        props.mode === "edit"
            ? fromProduct(props.product)
            : {
                  ...EMPTY_FORM,
                  barcode: props.initialBarcode ?? "",
                  ...(props.fromWish ? wishToProductFields(props.fromWish) : {}),
              },
    );
    const [photos, setPhotos] = useState<PhotoDraft[]>(() =>
        props.mode === "edit"
            ? props.images.map((image) => ({ key: image.id, blob: image.blob, storedId: image.id }))
            : [],
    );
    const [showMoreInfo, setShowMoreInfo] = useState(() => hasDetails(formData));
    const [isSaving, setIsSaving] = useState(false);
    // 로그인하지 않으면 10개까지만 담는다(#311). 한도에 닿으면 저장 버튼은 그대로 두고, 눌렀을 때 창이 뜬다(#482):
    // 처음에는 고마움과 함께 30개로 늘려 주고, 30개를 다 담았으면 로그인을 권한다
    const quota = useProductRoom();
    /** 한도에 막혔을 때 그 한도(10 또는 30). 없으면 창을 열지 않는다 */
    const [limitHit, setLimitHit] = useState<number | null>(null);
    const formRef = useRef<HTMLFormElement>(null);
    // 로그인하지 않으면 사진은 물건 하나에 1장, 한 장은 5MB까지다(#388). 읽기 전에는 묻지 않는다 — 화면이 처음 그려질 때 안내가 번쩍이지 않게
    const photoRulesApply = quota.ready && !quota.loggedIn;
    const photosPerProduct = photosPerProductFor(!photoRulesApply, MAX_IMAGES);
    /** 사진을 고르다 규칙에 걸렸을 때의 안내. 다시 고르거나 사진을 지우면 사라진다 */
    const [photoNotice, setPhotoNotice] = useState<string | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    /** 판매 카드로 만들 물건. 누른 순간의 값을 담아 둔다 — 창이 열려 있는 동안 입력이 바뀌어도 다시 그리지 않는다(#363) */
    const [cardSource, setCardSource] = useState<ListingCardSource | null>(null);
    /** 누끼를 볼(#273)·고칠(#263) 사진. 이미 저장된 사진만 — 고친 모양은 그 자리에서 바로 저장된다 */
    const [cutoutImageId, setCutoutImageId] = useState<string | null>(null);
    const [cutoutMode, setCutoutMode] = useState<"sheet" | "edit">("sheet");
    const [barcodeNotice, setBarcodeNotice] = useState<BarcodeNotice>(null);
    /** 바코드를 찍는 창(#399)이 열려 있는가 */
    const [scanOpen, setScanOpen] = useState(false);
    const [originNotice, setOriginNotice] = useState<string | null>(null);
    /** 서버가 못 찾은 바코드. 이 바코드 그대로 저장하면 정보를 올릴지 묻는다(#128) */
    const [missedBarcode, setMissedBarcode] = useState<string | null>(null);
    /** 저장을 마치고 올릴지 묻는 중인 바코드 정보 */
    const [contribution, setContribution] = useState<BarcodeContribution | null>(null);
    // 저장한 뒤 네모가 끄덕이고 나서 할 일(#387). null 이면 덮개가 없다
    const [afterSave, setAfterSave] = useState<(() => void) | null>(null);
    /** 사진으로 칸 채우기(#279) — 물어보는 중인지와 결과 한 줄 */
    const [photoFill, setPhotoFill] = useState<{ busy: boolean; message: string | null }>({
        busy: false,
        message: null,
    });
    /** 이 화면에서 카테고리를 직접 골랐는가 — 고른 카테고리는 AI 가 바꾸지 않는다 */
    const categoryPicked = useRef(false);
    /** AI 가 알려 준 카테고리(#493) — 가장 알맞은 것이 앞이다. 'AI 추천' 줄에 보여 주고, 누르면 그것으로 바꾼다 */
    const [aiCategories, setAiCategories] = useState<string[]>([]);
    /** 카테고리 '전체 보기' 창이 열려 있는가(#501) */
    const [categorySheetOpen, setCategorySheetOpen] = useState(false);
    /** '혹시 이건가요?'에 나오는 후보(#501) — 가장 알맞은 것이 맨 앞이고, 후보가 없으면 빈 목록이다 */
    const [nameChoices, setNameChoices] = useState<GoodsAlternativeFill[]>([]);
    /** 지금 칸에 들어 있는 후보의 자리. -1 이면 AI 가 이름을 채우지 않았다 */
    const [chosenChoice, setChosenChoice] = useState(-1);
    /** AI 가 칸에 쓴 값 — 후보를 바꿀 때 앞서 쓴 것만 지우고 사용자가 적은 것은 둔다 */
    const appliedFill = useRef<AppliedFill | null>(null);
    /** 수정 화면을 열 때의 카테고리 — 다른 칩을 눌러도 선택지에서 사라지지 않게 한다 */
    const initialCategory = props.mode === "edit" ? props.product.category : "";

    // 전에 적은 시리즈 — 칩으로 골라 다시 적지 않게 한다
    const allProducts = useProducts();
    const seriesSuggestions = useMemo(() => mySeries(allProducts ?? []), [allProducts]);
    // 전에 쓴 카테고리 — AI 추천이었던 "카드" 등을 다음 등록에서도 바로 고르게 한다
    const usedCategoryNames = useMemo(() => usedCategories(allProducts ?? []), [allProducts]);
    // 이름이 그대로일 때 이을 id 의 출처. 굿즈샵 기기를 고르면 그 시리즈로 바뀐다
    const knownCatalog = useRef<ProductCatalog | null>(
        props.mode === "edit" ? (props.product.catalog ?? null) : (props.fromWish?.catalog ?? null),
    );

    // 조회 결과가 왔을 때의 입력값을 본다 — 그사이 사용자가 적은 칸은 건드리지 않기 위해서다
    const formDataRef = useRef(formData);
    formDataRef.current = formData;

    /*
     * 바코드 스캔에서 넘어왔거나 이 화면의 바코드 칸에서 방금 찍었으면, 그 번호로 서버에서 상품 정보를 찾아
     * 비어 있는 칸만 채운다. 도우미일 뿐이라 실패해도 등록을 막지 않고, 저장도 기다리게 하지 않는다.
     */
    const initialBarcode = props.mode === "add" ? props.initialBarcode : undefined;
    const [lookupCode, setLookupCode] = useState<string | undefined>(initialBarcode);
    useEffect(() => {
        if (!lookupCode || !API_CONFIGURED) return;
        if (navigator.onLine === false) {
            setBarcodeNotice(BARCODE_NOTICES.offline);
            return;
        }

        let cancelled = false;
        setBarcodeNotice(BARCODE_NOTICES.loading);

        lookupBarcode(lookupCode).then(
            (info) => {
                if (cancelled) return;
                if (!info) {
                    setBarcodeNotice(BARCODE_NOTICES.notFound);
                    setMissedBarcode(lookupCode);
                    return;
                }
                const { filled } = fillEmptyFields(formDataRef.current, info);
                setFormData((prev) => fillEmptyFields(prev, info).next);
                setBarcodeNotice(
                    filled.length > 0
                        ? {
                              tone: "default",
                              message: `바코드로 찾은 정보(${filled.join(", ")})를 채웠어요. 맞는지 확인해 주세요.`,
                          }
                        : BARCODE_NOTICES.untouched,
                );
            },
            () => {
                if (!cancelled) setBarcodeNotice(BARCODE_NOTICES.failed);
            },
        );

        return () => {
            cancelled = true;
        };
    }, [lookupCode]);

    const closeScan = useCallback(() => setScanOpen(false), []);
    /** 칸에서 찍은 번호 — 칸에 넣고, 아는 상품이면 이름·브랜드를 채운다(비어 있는 칸만) */
    const handleScanned = useCallback((code: string) => {
        setScanOpen(false);
        setFormData((prev) => ({ ...prev, barcode: code }));
        setBarcodeNotice(null);
        setLookupCode(code);
    }, []);

    const canAddMoreImages = photos.length < photosPerProduct;

    const handleImageSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files) return;

        // 로그인하지 않았으면 크기와 자리를 먼저 본다. 크기는 줄이기 전의 원본 파일로 센다
        const { accepted: filesToAdd, ...screened } = screenPhotos(Array.from(files), {
            have: photos.length,
            perProduct: photosPerProduct,
            maxBytes: photoMaxBytesFor(!photoRulesApply),
        });
        setPhotoNotice(photoRulesApply ? photoScreenMessage(screened) : null);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }

        // 휴대폰 원본 사진은 수 MB 라 줄여서 저장한다
        const blobs = await Promise.all(filesToAdd.map(compressImage));
        setPhotos((prev) => [...prev, ...blobs.map((blob) => ({ key: newId(), blob }))].slice(0, MAX_IMAGES));
    };

    /** 대표 사진(첫 장)과, 이미 오려 두었다면 그 모양 */
    const coverPhoto = photos[0];
    const coverMask =
        props.mode === "edit" && coverPhoto?.storedId
            ? props.images.find((image) => image.id === coverPhoto.storedId)?.cutout?.mask
            : undefined;

    /** 지금 입력 중인 값으로 판매 카드를 만든다(#363). 저장하기 전이어도 된다 — 카드는 그림일 뿐 기록을 바꾸지 않는다 */
    const makeListingCard = () => {
        const input = toInput(formData, knownCatalog.current);
        const listing = normalizeListing(input.listing ?? null);
        if (!listing) return;
        track("card_opened", { kind: listing.kind });
        setCardSource({
            name: formData.name,
            catalog: input.catalog ?? null,
            count: Number(formData.count) || 1,
            listing,
            photo: coverPhoto?.blob ?? null,
            mask: coverMask ?? null,
        });
    };

    /**
     * 대표 사진으로 AI 에게 물어 등록 칸을 채운다(#279). 사용자가 적은 칸은 건드리지 않고,
     * 저장은 하지 않는다 — 채운 것을 보고 "등록 완료"를 눌러야 기록이 된다.
     */
    const handlePhotoFill = async () => {
        if (!coverPhoto || photoFill.busy) return;
        setPhotoFill({ busy: true, message: null });
        const answer = await recognizePhoto(coverPhoto.blob, coverMask);
        if (answer.kind !== "found") {
            setPhotoFill({ busy: false, message: PHOTO_FILL_MESSAGES[answer.kind] });
            return;
        }

        // 비었거나 '기타'·예전 선택지(전자기기 등)처럼 처음부터 들어 있던 값이면 AI 가 알아본 종류로 바꾼다. 직접 고른 것과 전에 정한 종류는 둔다
        const keepCategory = (form: FormState) => categoryPicked.current || !isPlaceholderCategory(form.category);
        const { filled, applied } = fillRegistration(formDataRef.current, answer.fill, {
            keepCategory: keepCategory(formDataRef.current),
        });
        setFormData((prev) => fillRegistration(prev, answer.fill, { keepCategory: keepCategory(prev) }).next);
        setAiCategories(recommendedCategories(answer.fill));
        // 닮은 후보(#501) — AI 가 이름을 채웠다면 가장 알맞은 것(맨 앞)이 들어 있고, 아니면 모두 '혹시 이건가요?'로 보인다
        const choices = answer.fill.candidates ?? [];
        appliedFill.current = applied;
        setNameChoices(choices);
        setChosenChoice(applied.name && choices.length > 0 ? 0 : -1);
        nameInputRef.current?.setCustomValidity("");
        // 브랜드·메모는 접힌 상세 정보 안에 있다 — 채웠으면 펼쳐서 보여 준다
        if (filled.includes("브랜드") || filled.includes("메모")) setShowMoreInfo(true);
        setPhotoFill({ busy: false, message: filledMessage(answer.found, filled) });
    };

    const handleImageClick = () => {
        fileInputRef.current?.click();
    };

    const handleImageRemove = (key: string) => {
        setPhotos((prev) => prev.filter((photo) => photo.key !== key));
        setPhotoNotice(null);
    };

    const updateFormData = <K extends keyof FormState>(field: K, value: FormState[K]) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    /**
     * '혹시 이건가요?'에서 후보를 눌렀다(#501). 이름은 그 후보로 바꾸고, 메모·브랜드는 앞서 AI 가 쓴 것만 바꾼다.
     * 브랜드·메모는 접힌 상세 정보 안에 있다 — 바뀌었으면 펼쳐서 보여 준다.
     */
    const pickNameChoice = (index: number) => {
        const choice = nameChoices[index];
        if (!choice) return;
        const current = formDataRef.current;
        const { next, applied } = applyAlternative(current, choice, appliedFill.current);
        appliedFill.current = applied;
        setChosenChoice(index);
        setFormData(next);
        nameInputRef.current?.setCustomValidity("");
        if (next.memo !== current.memo || next.brandName !== current.brandName) setShowMoreInfo(true);
    };

    /** 카테고리 칩과 'AI 추천' 칩이 함께 쓴다. 직접 고른 것은 이 뒤로 AI 가 바꾸지 않는다 */
    const pickCategory = (category: string) => {
        categoryPicked.current = true;
        updateFormData("category", category);
    };

    /** 뽑은 곳을 고르면 그 단의 시리즈로 비어 있는 칸만 채운다 — 사용자가 적은 칸은 건드리지 않는다 */
    const handleOriginPick = (origin: ProductOrigin, series: Series | null) => {
        const current = formDataRef.current;
        const next: FormState = { ...current, origin };
        const filled: string[] = [];
        if (series && !current.name.trim()) {
            next.name = series.name;
            filled.push("이름");
        }
        if (series && !current.isGift && !current.price) {
            next.price = String(series.price);
            filled.push("구매 가격");
        }
        if (!current.purchasePlace.trim()) {
            next.purchasePlace = origin.shopName;
            filled.push("구매처");
        }
        if (series && !current.seriesName.trim()) {
            next.seriesName = series.name;
            knownCatalog.current = { seriesId: series.id, seriesName: series.name, variantId: null, variantName: null };
            filled.push("시리즈");
        }
        setFormData(next);
        nameInputRef.current?.setCustomValidity("");
        setOriginNotice(
            filled.length > 0 ? `고른 기기 정보로 빈 칸(${filled.join(", ")})을 채웠어요. 맞는지 확인해 주세요.` : null,
        );
    };

    /**
     * 저장한 뒤 통계 항목을 남긴다(#371). 이름·가격·메모 같은 기록의 내용은 넘기지 않는다 — 어디서 저장했는지,
     * 사진과 시리즈가 있는지, 내놓기를 정했거나 지웠는지뿐이다. 동의하지 않았거나 설정이 꺼져 있으면 아무 일도 없다.
     */
    const trackSaved = (input: ProductInput) => {
        track("product_saved", { source: props.mode, photo: photos.length > 0, series: Boolean(input.catalog) });
        const before = props.mode === "edit" ? (props.product.listing ?? null) : null;
        const listing = normalizeListing(input.listing ?? null);
        if (listing) {
            const changed =
                !before ||
                before.kind !== listing.kind ||
                (before.askingPrice !== null) !== (listing.askingPrice !== null);
            if (changed) track("listing_set", { kind: listing.kind, priced: listing.askingPrice !== null });
        } else if (before) {
            track("listing_cleared", {});
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (savingRef.current) return;

        // 사진이 있으면 이름은 나중에 적어도 된다(#199). 이름도 사진도 없는 기록만 막는다
        if (!formData.name.trim() && photos.length === 0) {
            nameInputRef.current?.setCustomValidity("이름을 적거나 사진을 넣어 주세요.");
            nameInputRef.current?.reportValidity();
            return;
        }

        savingRef.current = true;
        setIsSaving(true);

        try {
            const input = { ...toInput(formData, knownCatalog.current), name: nameOrUnnamed(formData.name) };

            if (props.mode === "add") {
                const id = await createProduct(
                    input,
                    photos.map((photo) => photo.blob),
                );
                trackSaved(input);
                // 찜에서 온 것이면 찜을 "손에 넣음"으로 바꾼다. 못 바꿔도(그새 지웠으면) 등록은 끝났다
                if (props.fromWish) await markWishGot(props.fromWish.id, id).catch(() => {});
                // 모델을 받은 기기면 목록으로 가는 사이에 대표 사진을 오린다(#270)
                if (photos.length > 0) cutOutLater([id]);

                // 저장은 끝났다. 서버에 없던 바코드면 목록으로 가기 전에 정보를 올릴지 묻는다
                const saved = { barcode: formData.barcode, name: formData.name, brandName: formData.brandName };
                if (navigator.onLine !== false && shouldOfferContribution(missedBarcode, saved)) {
                    setAfterSave(() => () => {
                        setAfterSave(null);
                        setContribution(saved);
                    });
                    return;
                }
            } else {
                const keptIds = new Set(photos.map((photo) => photo.storedId).filter(Boolean));
                await updateProduct(props.product.id, input, {
                    removeIds: props.images.map((image) => image.id).filter((id) => !keptIds.has(id)),
                    add: photos.filter((photo) => !photo.storedId).map((photo) => photo.blob),
                });
                trackSaved(input);
                // 대표 사진이 바뀌었으면 새 사진을 오린다. 이미 오린 사진은 그대로 둔다(#270)
                if (photos.length > 0) cutOutLater([props.product.id]);
            }

            // 수정은 보던 목록(검색어·정렬·필터)으로 돌아간다. 새로 등록한 물건은 조건에 걸려 안 보일 수 있어 전체 목록으로 간다.
            // 넘어가기 전에 네모가 한 번 끄덕여 저장됐다는 것을 보여 준다(#387)
            const next = props.mode === "edit" ? productListHref() : "/product";
            setAfterSave(() => () => router.push(next));
        } catch (error) {
            // 한도에 막혔다 — 실패 알림 대신 창이 늘려 주거나 로그인을 권한다(#482)
            if (isProductLimitError(error)) {
                setLimitHit(error.limit);
                savingRef.current = false;
                setIsSaving(false);
                return;
            }
            // 사진을 고른 뒤에 로그아웃했거나 로그인이 만료됐을 때 — 사진은 그대로 두고 이유를 알린다
            if (isPhotoLimitError(error)) {
                setPhotoNotice(photoScreenMessage({ tooLarge: 0, noRoom: 1 }));
                savingRef.current = false;
                setIsSaving(false);
                return;
            }
            console.error(`${mode === "add" ? "등록" : "수정"} 실패:`, error);
            alert(`굿즈 ${mode === "add" ? "등록" : "수정"}에 실패했습니다.`);
            savingRef.current = false;
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (props.mode !== "edit") return;
        // 먼저 목록으로 떠난다 — 지우고 나서 떠나면 이 화면이 잠깐 "찾을 수 없어요" 로 바뀐다
        router.replace(productListHref());
        try {
            await deleteProduct(props.product.id);
            // 목록으로 넘어온 뒤라 화면만 봐서는 지워졌는지 알기 어렵다 — 짧게 알린다
            showToast("지웠어요");
        } catch (error) {
            console.error("삭제 실패:", error);
            alert("굿즈 삭제에 실패했습니다.");
        }
    };

    const pageTitle = mode === "add" ? "굿즈 등록" : "굿즈 수정";
    const pageDescription =
        mode === "add" ? "소중한 물건을 등록하고 가치를 기록해보세요." : "굿즈 정보를 수정하고 최신 상태를 유지하세요.";
    const submitButtonText = mode === "add" ? "등록 완료" : "수정 완료";
    // 뽑은 곳이나 시리즈를 적으면 '가챠' 딱지가 바로 보인다 — 저장하기 전의 입력으로도 같은 판정을 한다(#400)
    const gacha = isGacha({ origin: formData.origin, catalog: toCatalog(formData.seriesName, formData.variantName) });
    // 꼭 필요한 것은 사진이나 이름 중 하나다(#199). 없으면 버튼이 눌리지 않고 무엇이 필요한지 말한다(#349)
    const canSave = formData.name.trim() !== "" || photos.length > 0;

    // 비어 있는 자리 표시 칸 — "몇 장까지 붙일 수 있는지"를 숫자 대신 자리로 보여준다
    const emptySlotCount = Math.max(0, photosPerProduct - photos.length - (canAddMoreImages ? 1 : 0));

    return (
        <PageShell className="space-y-6">
            {/* 내비가 숨는 몰입 화면이라 빠져나갈 길을 헤더가 책임진다.
                설치형 PWA(display: fullscreen)에는 주소창도 뒤로가기도 없다. */}
            <PageHeader
                title={pageTitle}
                description={pageDescription}
                backHref={productListHref()}
                action={gacha ? <Badge>{GACHA_LABEL}</Badge> : undefined}
            />

            {mode === "add" && <ProductLimitNotice quota={quota} />}
            <ProductLimitDialog
                open={limitHit !== null}
                limit={limitHit ?? quota.limit}
                onClose={() => setLimitHit(null)}
                onContinue={() => {
                    // 30개로 늘리고, 하려던 저장을 그대로 이어서 한다. 저장하는 곳이 한도를 그때그때 읽는다
                    extendLimit();
                    setLimitHit(null);
                    formRef.current?.requestSubmit();
                }}
            />

            {props.mode === "add" && props.fromWish && (
                <Text size="sm" weight="bold" role="status">
                    찜에 적어 둔 것을 채웠어요. 사진은 지금 가진 것으로 찍어 넣어 주세요.
                </Text>
            )}

            {barcodeNotice && (
                <Text size="sm" tone={barcodeNotice.tone} weight="bold" role="status">
                    {barcodeNotice.message}
                </Text>
            )}

            {/* 이미지 업로드 섹션 — 폼 바깥에 둔다. 저장은 photos 상태로 직접 넘긴다. */}
            <Section
                title="굿즈 사진"
                description={
                    photoRulesApply
                        ? `로그인하지 않으면 1장까지, 한 장은 5MB까지 담을 수 있어요. 로그인하면 최대 ${MAX_IMAGES}장까지 담을 수 있어요.`
                        : `최대 ${MAX_IMAGES}장까지 등록 가능합니다.`
                }
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleImageSelect}
                    className="hidden"
                />
                <div className="grid grid-cols-3 gap-3">
                    {canAddMoreImages && (
                        <button
                            type="button"
                            onClick={handleImageClick}
                            className={cn(
                                "sticker sticker-press rounded-nemo bg-cream text-ink",
                                "flex aspect-square flex-col items-center justify-center gap-1",
                                "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
                            )}
                        >
                            <Icon name="camera" className="text-2xl" />
                            <span className="text-[12px] font-bold">사진 추가</span>
                        </button>
                    )}
                    {photos.map((photo, index) => (
                        // .checker 는 투명 PNG 를 올렸을 때 뚫린 자리를 드러낸다
                        <div
                            key={photo.key}
                            className="sticker checker relative aspect-square overflow-hidden rounded-nemo"
                        >
                            <PhotoPreview blob={photo.blob} alt={`굿즈 사진 ${index + 1}`} />
                            {/* 인쇄 질감 — absolute 라서 부모가 relative 여야 한다 */}
                            <span aria-hidden="true" className="print-grain" />
                            <button
                                type="button"
                                onClick={() => handleImageRemove(photo.key)}
                                aria-label={`굿즈 사진 ${index + 1} 삭제`}
                                className={cn(
                                    "sticker sticker-press bg-paper text-danger",
                                    "absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full",
                                    "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
                                )}
                            >
                                <Icon name="close" className="text-sm" />
                            </button>
                            {props.mode === "edit" && photo.storedId && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCutoutMode("sheet");
                                        setCutoutImageId(photo.storedId!);
                                    }}
                                    aria-label={`굿즈 사진 ${index + 1}의 누끼`}
                                    className={cn(
                                        "sticker sticker-press bg-paper text-ink",
                                        "absolute bottom-1.5 left-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold",
                                        "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
                                    )}
                                >
                                    누끼
                                </button>
                            )}
                        </div>
                    ))}
                    {Array.from({ length: emptySlotCount }).map((_, index) => (
                        // 아직 안 채운 자리는 강조 위계 3~4단계 — 옅은 헤어라인 + sand 면
                        <div
                            key={`empty-${index}`}
                            className="flex aspect-square items-center justify-center rounded-nemo border border-line bg-sand text-stone"
                        >
                            <Icon name="image" className="text-2xl" />
                        </div>
                    ))}
                </div>
                {photoNotice && <PhotoLimitNotice message={photoNotice} className="mt-3" />}
                {coverPhoto && (
                    <div className="mt-3">
                        <PhotoFillPanel
                            label="사진으로 칸 채우기"
                            busy={photoFill.busy}
                            onAsk={() => void handlePhotoFill()}
                            message={photoFill.message}
                            alreadyCut={Boolean(coverMask)}
                        />
                    </div>
                )}
            </Section>

            <form ref={formRef} className="space-y-6" onSubmit={handleSubmit}>
                {/* 제품 정보 */}
                <Card padding="sm" className="space-y-5">
                    <Heading level={3} as="h2" underline>
                        기본 정보
                    </Heading>

                    <Input
                        ref={nameInputRef}
                        label="이름"
                        placeholder="예: 맥북 프로 16인치"
                        hint="사진이 있으면 나중에 적어도 돼요."
                        // 이름을 안 적고 저장한 물건을 열면 바로 적게 한다
                        autoFocus={mode === "edit" && formData.name === ""}
                        value={formData.name}
                        onChange={(e) => {
                            e.target.setCustomValidity("");
                            updateFormData("name", e.target.value);
                        }}
                    />

                    {nameChoices.some((_, index) => index !== chosenChoice) && (
                        <div role="group" aria-labelledby="product-name-choices-label" className="-mt-2">
                            <p id="product-name-choices-label" className="mb-2 block text-xs font-bold text-ink-soft">
                                혹시 이건가요?
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {nameChoices.map((choice, index) =>
                                    index === chosenChoice ? null : (
                                        // 값을 넣어 주는 추천 칩 — 꺼짐 색(모래)이 아니라 종이색이다
                                        <Chip key={`${index}-${choice.label}`} onClick={() => pickNameChoice(index)}>
                                            {choice.label}
                                        </Chip>
                                    ),
                                )}
                            </div>
                        </div>
                    )}

                    {/* 가격은 9자리까지 적으므로 수량(네 자리)보다 칸을 두 배로 준다 — 가장 좁은 화면에서도 다 보인다(#397) */}
                    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
                        <PriceInput
                            label="구매 가격"
                            placeholder="0"
                            icon={<span className="font-bold text-ink-soft">₩</span>}
                            value={formData.price}
                            onValueChange={(digits) => updateFormData("price", digits)}
                            disabled={formData.isGift}
                        />
                        <Input
                            label="수량"
                            placeholder="1"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={COUNT_MAX}
                            className="font-sans tabular-nums"
                            value={formData.count}
                            // 수량은 네 자리까지 — 가격 × 수량(합계)이 화면에 다 들어가게 한다(#397)
                            onChange={(e) => {
                                if (e.target.value.length <= COUNT_MAX_DIGITS) updateFormData("count", e.target.value);
                            }}
                        />
                    </div>

                    <Checkbox
                        id="is-gift"
                        boxed
                        label="선물 받은 굿즈인가요? (가격 0원 처리)"
                        checked={formData.isGift}
                        onChange={(e) => {
                            updateFormData("isGift", e.target.checked);
                            if (e.target.checked) {
                                updateFormData("price", "0");
                            }
                        }}
                    />

                    <div role="group" aria-labelledby="product-category-label">
                        <p id="product-category-label" className={groupLabel}>
                            카테고리
                        </p>
                        <div className="flex flex-wrap gap-2">
                            {/* 흔한 종류 + 지금 고른 것(예전 선택지·AI 가 정한 종류) + 기타. 나머지는 '전체 보기' 창에서 고른다(#501) */}
                            {categoryChips(formData.category, [initialCategory]).map((cat) => (
                                <Chip key={cat} selected={formData.category === cat} onClick={() => pickCategory(cat)}>
                                    {cat}
                                </Chip>
                            ))}
                            <Chip
                                aria-pressed={undefined}
                                aria-haspopup="dialog"
                                onClick={() => setCategorySheetOpen(true)}
                            >
                                전체 보기
                            </Chip>
                        </div>
                        {aiCategories.length > 0 && (
                            <div className="mt-3" role="group" aria-labelledby="product-category-ai-label">
                                <p
                                    id="product-category-ai-label"
                                    className="mb-2 block text-xs font-bold text-ink-soft"
                                >
                                    AI 추천
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {aiCategories.map((cat) => (
                                        // 값을 넣어 주는 추천 칩 — 꺼짐 색(모래)이 아니라 종이색이고, 고른 것만 먹으로 채운다
                                        <Chip
                                            key={cat}
                                            selected={formData.category === cat ? true : undefined}
                                            onClick={() => pickCategory(cat)}
                                        >
                                            {cat}
                                        </Chip>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </Card>

                <Card padding="sm" className="space-y-5">
                    <Heading level={3} as="h2" underline>
                        시리즈
                    </Heading>
                    <SeriesField
                        seriesName={formData.seriesName}
                        onSeriesChange={(value) => updateFormData("seriesName", value)}
                        variantName={formData.variantName}
                        onVariantChange={(value) => updateFormData("variantName", value)}
                        suggestions={seriesSuggestions}
                    />
                </Card>

                <OriginField
                    value={formData.origin}
                    onPick={handleOriginPick}
                    onClear={() => {
                        updateFormData("origin", null);
                        setOriginNotice(null);
                    }}
                    notice={originNotice}
                />

                <ListingField
                    value={formData.listing}
                    onChange={(next) => updateFormData("listing", next)}
                    onMakeCard={makeListingCard}
                />

                {/* 추가 정보 토글 */}
                <div className="space-y-5">
                    <div className="flex justify-center">
                        <Button
                            type="button"
                            variant="secondary"
                            shape="pill"
                            size="sm"
                            aria-expanded={showMoreInfo}
                            onClick={() => setShowMoreInfo(!showMoreInfo)}
                            rightIcon={
                                <Icon
                                    name="chevron-down"
                                    className={cn("transition-transform duration-200", showMoreInfo && "rotate-180")}
                                />
                            }
                        >
                            {showMoreInfo ? "상세 정보 접기" : "상세 정보 입력하기"}
                        </Button>
                    </div>

                    {showMoreInfo && (
                        <Card padding="sm" className="space-y-5">
                            <Input
                                label="보관 장소"
                                placeholder="예: 거실 서랍"
                                value={formData.place}
                                onChange={(e) => updateFormData("place", e.target.value)}
                            />
                            <Input
                                label="브랜드"
                                placeholder="브랜드를 입력해주세요"
                                value={formData.brandName}
                                onChange={(e) => updateFormData("brandName", e.target.value)}
                            />

                            <div role="group" aria-labelledby="product-status-label">
                                <p id="product-status-label" className={groupLabel}>
                                    굿즈 상태
                                </p>
                                {/* 선택 상태는 색이 아니라 먹 채움으로 — Chip 이 알아서 뒤집는다 */}
                                <div className="flex flex-wrap gap-2">
                                    {STATUS_OPTIONS.map((item) => (
                                        <Chip
                                            key={item.value}
                                            selected={formData.status === item.value}
                                            onClick={() => updateFormData("status", item.value)}
                                        >
                                            {item.label}
                                        </Chip>
                                    ))}
                                </div>
                            </div>

                            <Input
                                label="구매일"
                                type="date"
                                className="font-sans tabular-nums"
                                value={formData.purchaseDate}
                                onChange={(e) => updateFormData("purchaseDate", e.target.value)}
                            />
                            <Input
                                label="구매처"
                                placeholder="구매처를 입력해주세요"
                                value={formData.purchasePlace}
                                onChange={(e) => updateFormData("purchasePlace", e.target.value)}
                            />
                            {/* 오른쪽 버튼으로 이 화면에서 바로 찍는다(#399) */}
                            <Input
                                label="바코드"
                                placeholder="숫자를 넣거나 오른쪽 버튼으로 찍어요"
                                inputMode="numeric"
                                className="font-sans tabular-nums"
                                value={formData.barcode}
                                onChange={(e) => updateFormData("barcode", e.target.value)}
                                trailing={
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        shape="circle"
                                        size="md"
                                        aria-label="바코드 찍기"
                                        leftIcon={<Icon name="barcode" className="text-lg" />}
                                        onClick={() => setScanOpen(true)}
                                    />
                                }
                            />

                            <Textarea
                                id="product-memo"
                                label="메모"
                                placeholder="굿즈에 대한 상세한 정보를 기록해보세요."
                                value={formData.memo}
                                onChange={(e) => updateFormData("memo", e.target.value)}
                            />
                        </Card>
                    )}
                </div>

                {/* 삭제는 실수로 누르면 곤란해서 저장 바 밖, 바 위에 둔다 */}
                {mode === "edit" && (
                    <Button
                        type="button"
                        variant="ghost"
                        fullWidth
                        className="text-danger hover:text-danger"
                        onClick={() => setConfirmDelete(true)}
                    >
                        이 물건 삭제
                    </Button>
                )}

                {/* 화면당 먹 채움 버튼은 하나 — 제출이 그 자리를 가져간다. 길게 적어도 늘 보이게 화면 아래에 붙인다(#497) */}
                <ActionBar>
                    <Button
                        type="submit"
                        fullWidth
                        size="lg"
                        isLoading={isSaving}
                        disabled={!canSave}
                        className="font-display text-lg"
                    >
                        {canSave ? submitButtonText : "사진이나 이름을 넣어 주세요"}
                    </Button>
                </ActionBar>
            </form>

            <CategorySheet
                open={categorySheetOpen}
                onClose={() => setCategorySheetOpen(false)}
                current={formData.category}
                used={usedCategoryNames}
                onPick={pickCategory}
            />

            <Modal
                open={confirmDelete}
                onClose={() => setConfirmDelete(false)}
                title="이 물건을 삭제할까요?"
                footer={
                    <>
                        <Button variant="secondary" shape="pill" onClick={() => setConfirmDelete(false)}>
                            취소
                        </Button>
                        <Button variant="danger" shape="pill" onClick={handleDelete}>
                            삭제
                        </Button>
                    </>
                }
            >
                <p className="text-sm text-ink-soft">사진도 함께 지워지고 되돌릴 수 없어요.</p>
            </Modal>

            {afterSave && <SaveNod onDone={afterSave} />}

            {contribution && (
                <BarcodeShareDialog contribution={contribution} onFinish={() => router.push("/product")} />
            )}

            <ListingCardSheet source={cardSource} onClose={() => setCardSource(null)} />

            {/* 바코드를 찍는 창 — 열려 있는 동안만 카메라를 켠다(#399) */}
            <BarcodeScanDialog open={scanOpen} onClose={closeScan} onScanned={handleScanned} />

            {props.mode === "edit" && cutoutImageId && cutoutMode === "sheet" && (
                <StickerSheet
                    open
                    onClose={() => setCutoutImageId(null)}
                    productId={props.product.id}
                    imageId={cutoutImageId}
                    onEdit={() => setCutoutMode("edit")}
                    // 기록에 바로 쓰지 않고 이 화면의 칸에 넣는다 — "수정 완료"를 눌러야 저장한다
                    onFill={(fill) => {
                        setAiCategories(recommendedCategories(fill));
                        // 이 길은 이름·브랜드를 덮어쓴다 — 쓴 값을 적어 두어 '혹시 이건가요?'로 바꿀 수 있게 한다(#501)
                        appliedFill.current = { name: fill.name, memoLine: fill.memoLine, brandName: fill.brandName };
                        setNameChoices(fill.candidates ?? []);
                        setChosenChoice(fill.candidates?.length ? 0 : -1);
                        setFormData((prev) => ({
                            ...prev,
                            name: fill.name,
                            category: fill.category ?? prev.category,
                            brandName: fill.brandName ?? prev.brandName,
                            memo: fill.memoLine ? addMemoLine(prev.memo, fill.memoLine) : prev.memo,
                        }));
                        return true;
                    }}
                    filledNote="등록 칸에 넣었어요. 수정 완료를 눌러야 바뀌어요."
                />
            )}
            {props.mode === "edit" && cutoutImageId && cutoutMode === "edit" && (
                <CutoutEditor
                    open
                    onClose={() => setCutoutImageId(null)}
                    productId={props.product.id}
                    imageId={cutoutImageId}
                />
            )}
        </PageShell>
    );
}

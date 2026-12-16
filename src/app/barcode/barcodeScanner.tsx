"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { BarcodeCameraView } from "@/components/barcode/BarcodeCameraView";
import { Button, Card, PageHeader, PageShell, Text } from "@/components/common";
import { productEditHref } from "@/components/product/StoredProductCard";
import { lookupBarcode } from "@/lib/api/barcode";
import { API_CONFIGURED } from "@/lib/api/client";
import { useBarcodeCamera } from "@/lib/barcode/useBarcodeCamera";
import {
    hasChecksumProblem,
    isTypedCodeUsable,
    scanAction,
    type ScanAction,
    type ScanLookup,
} from "@/lib/barcode/scan";
import type { Product } from "@/lib/db";
import { findProductByBarcode } from "@/lib/db/products";

/** 손으로 넣는 번호는 입력이 이만큼 멈춘 뒤에 서버에 묻는다 — 글자마다 부르지 않게 */
const TYPING_PAUSE_MS = 600;
/** 서버 조회가 이보다 길어지면 기다리지 않고 넘어갈 버튼을 띄운다 (잠든 서버는 수십 초가 걸린다) */
const SLOW_LOOKUP_MS = 4_000;

export default function BarcodeScanner() {
    /** 바코드 번호 — 스캔하면 채워지고, 손으로 고칠 수도 있다 */
    const [code, setCode] = useState("");
    /** 지금 번호가 방금 스캔해서 얻은 것인가 (손으로 고치면 false) */
    const [scanned, setScanned] = useState(false);
    /** 이 번호로 이미 등록한 물건. undefined = 찾는 중, null = 없음 */
    const [match, setMatch] = useState<Product | null | undefined>(undefined);
    /** 이 번호의 상품 정보를 서버에서 찾는 중인지, 찾았는지 */
    const [lookup, setLookup] = useState<ScanLookup>({ status: "waiting" });

    // 카메라 켜기·읽기·끄기는 자세히 등록의 바코드 창과 같은 훅이 맡는다(#399)
    const camera = useBarcodeCamera({
        onStart: () => {
            setCode("");
            setScanned(false);
        },
        onScanned: (value) => {
            setCode(value);
            setScanned(true);
        },
    });
    const { phase, stop, start } = camera;

    const cleanCode = code.replace(/\s/g, "");
    // 스캔한 번호는 확정할 때 이미 검증 숫자까지 확인했다. 손으로 넣은 번호는 검증 숫자가 틀려도 막지 않고 경고만 한다
    const isUsable = isTypedCodeUsable(cleanCode);
    const checksumWarning = !scanned && hasChecksumProblem(cleanCode);

    // 번호가 쓸 만해지면(스캔이든 직접 입력이든) 기기에 저장된 물건에서 같은 바코드를 찾는다. 서버는 부르지 않는다
    useEffect(() => {
        setMatch(undefined);
        if (!isUsable) return;

        let cancelled = false;
        findProductByBarcode(cleanCode).then(
            (product) => !cancelled && setMatch(product ?? null),
            () => !cancelled && setMatch(null),
        );
        return () => {
            cancelled = true;
        };
    }, [cleanCode, isUsable]);

    // 번호가 정해지면 등록 화면으로 넘어가기 전에 서버에서 상품 정보를 찾아, 무엇을 찍었는지 여기서 보여 준다.
    // 결과는 lookupBarcode 가 기억해 두므로 등록 화면은 서버를 다시 부르지 않고 바로 채운다.
    useEffect(() => {
        setLookup({ status: "waiting" });
        if (!isUsable) return;
        if (!API_CONFIGURED || navigator.onLine === false) {
            setLookup({ status: "skipped" });
            return;
        }

        let cancelled = false;
        let slowTimer: ReturnType<typeof setTimeout> | undefined;

        const startTimer = setTimeout(
            () => {
                slowTimer = setTimeout(() => !cancelled && setLookup({ status: "slow" }), SLOW_LOOKUP_MS);
                lookupBarcode(cleanCode)
                    .then(
                        (info): ScanLookup =>
                            info
                                ? { status: "found", name: info.name, brandName: info.brandName }
                                : { status: "missing" },
                        (): ScanLookup => ({ status: "failed" }),
                    )
                    .then((next) => {
                        clearTimeout(slowTimer);
                        if (!cancelled) setLookup(next);
                    });
            },
            scanned ? 0 : TYPING_PAUSE_MS,
        );

        return () => {
            cancelled = true;
            clearTimeout(startTimer);
            clearTimeout(slowTimer);
        };
    }, [cleanCode, isUsable, scanned]);

    // 이미 등록한 물건이면 서버를 기다리지 않는다
    const action: ScanAction = match
        ? {
              product: { name: match.name, brandName: match.brandName || undefined },
              note: null,
              button: "등록한 물건 보기",
          }
        : scanAction(lookup);
    const isReady = isUsable && match !== undefined;

    const editCode = (value: string) => {
        // 손으로 넣기 시작했으면 카메라는 끈다 — 스캔 결과가 입력을 덮어쓰지 않게
        if (phase !== "idle") stop();
        setScanned(false);
        setCode(value);
    };

    const isBusy = phase !== "idle";

    return (
        // 한 화면에 다 들어오게 높이를 화면에 맞춘다 — 카메라를 대고 있는데 화면이 위아래로 움직이면 쓰기 어렵다.
        // 이 화면은 하단 메뉴를 숨기는 몰입 화면이라 루트 레이아웃이 메뉴 자리를 비워 두지 않는다(#497). 화면 높이를 다 쓰고,
        // 아래에 홈 표시줄 영역만 더한다. 스캔 버튼이 화면 맨 아래에 놓인다.
        <PageShell className="flex h-dvh flex-col items-center gap-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <PageHeader
                title="바코드 스캐너"
                description="굿즈 바코드를 인식해 정보를 자동으로 채웁니다."
                backHref="/product"
                className="w-full shrink-0"
            />

            {/* 카메라 뷰 — 유일하게 어두운 표면. 영상 대비를 위해 의도적으로 먹으로 채운다.
                높이는 정하지 않고 남는 공간을 쓴다. 화면이 작으면 여기가 줄어든다. */}
            <BarcodeCameraView
                className="min-h-36 w-full max-w-sm flex-1"
                videoRef={camera.videoRef}
                phase={camera.phase}
                scanned={scanned}
                problem={camera.problem}
                problemHint="아래에 바코드 숫자를 직접 넣어도 돼요."
                controls={camera.controls}
                torch={camera.torch}
                zoom={camera.zoom}
                onToggleTorch={() => void camera.toggleTorch()}
                onCycleZoom={() => void camera.cycleZoom()}
                onFocusTap={camera.focusAt}
                focusRing={camera.focusRing}
                lensNote={camera.lensNote}
            />

            {/* 바코드 번호 — 스캔하면 채워지고, 카메라로 안 읽히면 바코드 아래 숫자를 여기에 직접 넣는다.
                버튼 글자가 두 줄이 되면 카드가 조금 커지고, 그만큼 위의 카메라 뷰가 줄어든다(화면은 스크롤되지 않는다). */}
            <Card padding="md" className="w-full max-w-sm shrink-0 space-y-3 text-center">
                <label className="block">
                    <Text
                        as="span"
                        size="sm"
                        weight="bold"
                        tone={checksumWarning ? "danger" : "muted"}
                        className="block"
                    >
                        {checksumWarning
                            ? "숫자가 맞는지 한 번 더 확인해 주세요"
                            : scanned
                              ? "인식된 코드"
                              : "바코드 번호"}
                    </Text>
                    {/* 바코드 번호 칸 — 글자 사이를 넓혀(tracking-wider) 열세 자리가 읽히게 한다 */}
                    <input
                        inputMode="numeric"
                        autoComplete="off"
                        enterKeyHint="done"
                        placeholder="스캔하거나 직접 입력"
                        value={code}
                        onChange={(event) => editCode(event.target.value)}
                        className="mt-1 w-full bg-transparent text-center font-sans text-2xl font-bold tabular-nums tracking-wider text-ink placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-ink-soft"
                    />
                </label>

                {/* 상품 정보와 할 일(버튼)을 나눈다 — 이름이 길어도 버튼 글자가 꺾이지 않는다 */}
                <div className="flex min-h-11 flex-col justify-center gap-2">
                    {!isReady ? (
                        <Text size="xs" tone="muted" aria-live="polite">
                            {isUsable
                                ? "상품 정보를 찾는 중…"
                                : cleanCode === ""
                                  ? "카메라로 안 읽히면 바코드 아래 숫자를 넣어 주세요."
                                  : "숫자를 4자리 이상 넣으면 다음으로 갈 수 있어요."}
                        </Text>
                    ) : (
                        <>
                            {action.product && (
                                <div className="rounded-nemo bg-cream px-3 py-2 text-left">
                                    <Text as="span" size="xs" tone="muted" className="block">
                                        {match ? "이미 등록한 물건" : "상품 정보"}
                                    </Text>
                                    <p className="truncate text-sm font-bold text-ink">{action.product.name}</p>
                                    {action.product.brandName && (
                                        <p className="truncate text-xs text-ink-soft">{action.product.brandName}</p>
                                    )}
                                </div>
                            )}
                            {action.note && (
                                <Text size="xs" tone="muted" aria-live="polite">
                                    {action.note}
                                </Text>
                            )}
                            {action.button && (
                                // 번호가 정해지면 다음 할 일이 이 화면의 먹 채움 버튼을 가져간다
                                <Link
                                    href={
                                        match
                                            ? productEditHref(match.id)
                                            : `/product/add?barcode=${encodeURIComponent(cleanCode)}`
                                    }
                                    className="sticker sticker-press block w-full whitespace-nowrap rounded-full bg-ink px-5 py-2.5 font-display text-paper"
                                >
                                    {action.button}
                                </Link>
                            )}
                        </>
                    )}
                </div>
            </Card>

            <div className="flex w-full max-w-sm shrink-0 gap-3">
                {!isBusy ? (
                    <Button
                        size="lg"
                        shape="pill"
                        fullWidth
                        variant={isUsable ? "secondary" : "primary"}
                        onClick={() => void start()}
                    >
                        {scanned ? "다시 스캔" : "스캔 시작"}
                    </Button>
                ) : (
                    <Button size="lg" shape="pill" fullWidth variant="secondary" onClick={stop}>
                        스캔 중지
                    </Button>
                )}
            </div>
        </PageShell>
    );
}

import type { RefObject } from "react";

import { Icon } from "@/components/common";
import { cn } from "@/lib/cn";
import { SCAN_STATUS, type ScanPhase } from "@/lib/barcode/useBarcodeCamera";

/** 카메라 뷰 위 코너 장식 — 어두운 면 위라 흰 선으로 긋는다. 라운드 없이 각지게. */
const cornerBase = "absolute h-6 w-6 border-paper";

/** 카메라 뷰 위에 얹는 작은 버튼 — 어두운 면 위라 종이색으로 채운다 */
const overlayButton = "rounded-full bg-paper px-3 py-1.5 font-sans text-xs font-bold text-ink";

export interface BarcodeCameraViewProps {
    videoRef: RefObject<HTMLVideoElement>;
    phase: ScanPhase;
    /** 방금 스캔해서 번호를 얻었는가 — 쉬는 동안 상태 글자가 '인식 성공!'이 된다 */
    scanned?: boolean;
    /** 카메라를 못 쓰는 이유. 있으면 안내 사각형 대신 보인다 */
    problem: string | null;
    /** 문제가 있을 때 이유 아래에 붙이는 한 줄(번호를 직접 넣으라는 안내) */
    problemHint: string;
    controls: { canTorch: boolean; zoomLevels: number[] };
    torch: boolean;
    zoom: number;
    onToggleTorch: () => void;
    onCycleZoom: () => void;
    className?: string;
}

/**
 * 바코드 카메라 뷰 — 유일하게 어두운 표면. 영상 대비를 위해 의도적으로 먹으로 채운다.
 * 스캔 화면과 자세히 등록의 바코드 창이 같은 모양을 쓴다(#399). 크기는 부르는 쪽이 `className` 으로 정한다.
 */
export function BarcodeCameraView({
    videoRef,
    phase,
    scanned = false,
    problem,
    problemHint,
    controls,
    torch,
    zoom,
    onToggleTorch,
    onCycleZoom,
    className,
}: BarcodeCameraViewProps) {
    const isScanning = phase === "scanning";
    const isBusy = phase !== "idle";

    return (
        <div className={cn("sticker relative overflow-hidden rounded-nemo bg-ink", className)}>
            <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />

            {/* 진행 상태 — 카드를 따로 두지 않고 영상 위에 얹는다 */}
            <p
                aria-live="polite"
                className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 text-xs font-bold text-ink"
            >
                <Icon name={isBusy ? "spinner" : "barcode"} className={cn(isBusy && "animate-spin")} />
                {scanned && !isBusy ? "인식 성공!" : SCAN_STATUS[phase]}
            </p>

            {/* 가이드 프레임 — 어두운 면 위이므로 이 안쪽 선만 흰색을 쓴다 */}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                {problem ? (
                    <p role="alert" className="px-6 text-center text-sm font-bold text-paper">
                        {problem}
                        <span className="mt-1 block text-xs font-normal">{problemHint}</span>
                    </p>
                ) : (
                    <div className="relative h-[40%] w-[80%] rounded-nemo border-2 border-paper/40">
                        {isScanning && (
                            <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-paper" />
                        )}
                        <span aria-hidden="true" className={cn(cornerBase, "-left-1 -top-1 border-l-4 border-t-4")} />
                        <span aria-hidden="true" className={cn(cornerBase, "-right-1 -top-1 border-r-4 border-t-4")} />
                        <span
                            aria-hidden="true"
                            className={cn(cornerBase, "-bottom-1 -left-1 border-b-4 border-l-4")}
                        />
                        <span
                            aria-hidden="true"
                            className={cn(cornerBase, "-bottom-1 -right-1 border-b-4 border-r-4")}
                        />
                    </div>
                )}
                {isScanning && (
                    <p className="mt-3 px-4 text-center text-xs font-bold text-paper/70">
                        바코드를 사각형 안에 맞춰주세요. 흐리면 휴대폰을 조금 떼어 보세요
                    </p>
                )}
            </div>

            {isScanning && (controls.canTorch || controls.zoomLevels.length > 1) && (
                <div className="absolute inset-x-0 bottom-3 flex justify-center gap-2">
                    {controls.zoomLevels.length > 1 && (
                        <button type="button" onClick={onCycleZoom} className={overlayButton}>
                            확대 {zoom}배
                        </button>
                    )}
                    {controls.canTorch && (
                        <button type="button" onClick={onToggleTorch} aria-pressed={torch} className={overlayButton}>
                            손전등 {torch ? "끄기" : "켜기"}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

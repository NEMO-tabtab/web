import type { RefObject } from "react";

import { Icon } from "@/components/common";
import { cn } from "@/lib/cn";
import { SCAN_STATUS, type FocusRing, type ScanPhase } from "@/lib/barcode/useBarcodeCamera";

/** 카메라 뷰 위 코너 장식 — 어두운 면 위라 흰 선으로 긋는다. 라운드 없이 각지게. */
const cornerBase = "absolute h-6 w-6 border-paper";

/**
 * 카메라 뷰 위에 얹는 작은 버튼 — 어두운 면 위라 종이색으로 채운다.
 * 버튼을 담은 줄은 누르는 것을 영상으로 흘려보내므로(초점 맞추기), 버튼만 다시 누를 수 있게 한다.
 */
const overlayButton = "pointer-events-auto rounded-full bg-paper px-3 py-1.5 font-sans text-xs font-bold text-ink";

export interface BarcodeCameraViewProps {
    videoRef: RefObject<HTMLVideoElement>;
    phase: ScanPhase;
    /** 방금 스캔해서 번호를 얻었는가 — 쉬는 동안 상태 글자가 '인식 성공!'이 된다 */
    scanned?: boolean;
    /** 카메라를 못 쓰는 이유. 있으면 안내 사각형 대신 보인다 */
    problem: string | null;
    /** 문제가 있을 때 이유 아래에 붙이는 한 줄(번호를 직접 넣으라는 안내) */
    problemHint: string;
    controls: { canTorch: boolean; zoomLevels: number[]; canRefocus?: boolean };
    torch: boolean;
    zoom: number;
    onToggleTorch: () => void;
    onCycleZoom: () => void;
    /** 화면을 눌러 초점을 맞출 때 부른다. 누른 자리는 이 뷰의 왼쪽 위에서 잰 px(#507). 주지 않으면 눌러도 아무 일 없다 */
    onFocusTap?: (point: { x: number; y: number }) => void;
    /** 눌러서 초점을 맞춘 자리. 있으면 그 자리에 고리를 그린다 */
    focusRing?: FocusRing | null;
    /** 어느 렌즈가 열렸는지 적는 한 줄(개발자 메뉴를 연 기기에서만 온다, #507). 없으면 아무것도 그리지 않는다 */
    lensNote?: string | null;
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
    onFocusTap,
    focusRing,
    lensNote,
    className,
}: BarcodeCameraViewProps) {
    const isScanning = phase === "scanning";
    const isBusy = phase !== "idle";
    const canRefocus = controls.canRefocus === true;

    return (
        <div className={cn("sticker relative overflow-hidden rounded-nemo bg-ink", className)}>
            {/* 영상을 누르면 그 자리에 초점을 맞춘다. 위에 얹은 것들은 누름을 막지 않고(pointer-events-none) 버튼만 따로 눌린다 */}
            <video
                ref={videoRef}
                muted
                playsInline
                className="absolute inset-0 h-full w-full object-cover"
                onClick={(event) => {
                    if (!onFocusTap || !isScanning) return;
                    const box = event.currentTarget.getBoundingClientRect();
                    onFocusTap({ x: event.clientX - box.left, y: event.clientY - box.top });
                }}
            />

            {/* 진행 상태 — 카드를 따로 두지 않고 영상 위에 얹는다 */}
            <p
                aria-live="polite"
                className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-paper px-3 py-1 text-xs font-bold text-ink"
            >
                <Icon name={isBusy ? "spinner" : "barcode"} className={cn(isBusy && "animate-spin")} />
                {scanned && !isBusy ? "인식 성공!" : SCAN_STATUS[phase]}
            </p>

            {lensNote && (
                <p className="pointer-events-none absolute left-3 top-11 max-w-[90%] truncate rounded-full bg-paper/90 px-2.5 py-0.5 font-sans text-[10px] font-bold text-ink">
                    {lensNote}
                </p>
            )}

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
                        {canRefocus
                            ? "바코드를 사각형 안에 맞춰주세요. 흐리면 화면을 누르거나 휴대폰을 조금 떼어 보세요"
                            : "바코드를 사각형 안에 맞춰주세요. 흐리면 휴대폰을 조금 떼어 보세요"}
                    </p>
                )}
            </div>

            {/* 눌러서 초점을 맞춘 자리 — 잠깐 보였다 사라진다 */}
            {focusRing && (
                <span
                    key={focusRing.id}
                    aria-hidden="true"
                    className="focus-ring pointer-events-none absolute size-16 rounded-full border-2 border-paper"
                    style={{ left: focusRing.x, top: focusRing.y }}
                />
            )}

            {isScanning && (controls.canTorch || controls.zoomLevels.length > 1) && (
                <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center gap-2">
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

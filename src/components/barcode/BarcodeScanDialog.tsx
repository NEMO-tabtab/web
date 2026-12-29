"use client";

import { Button } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { useBarcodeCamera } from "@/lib/barcode/useBarcodeCamera";
import { BarcodeCameraView } from "./BarcodeCameraView";

export interface BarcodeScanDialogProps {
    open: boolean;
    onClose: () => void;
    /** 번호를 읽었을 때. 창을 닫는 것은 부르는 쪽이 한다 */
    onScanned: (code: string) => void;
    /** 카메라를 쓸 수 없을 때 이유 밑에 붙는 안내 — 손으로 넣는 길을 부르는 화면에 맞게 말해 준다 */
    problemHint?: string;
}

const DEFAULT_PROBLEM_HINT = "바코드 칸에 숫자를 직접 넣어도 돼요.";

/**
 * 바코드를 찍는 창 — 자세히 등록 화면의 바코드 칸(#399)과 굿즈 탭의 검색칸(#442)에서 연다. 화면을 떠나지 않아, 적고 있던 칸이 그대로 남는다.
 * 카메라는 창이 열릴 때 켜고, 닫거나 읽으면 끈다. 스캔 화면(`/barcode`)과 같은 훅·카메라 뷰를 쓴다.
 */
export function BarcodeScanDialog({ open, onClose, onScanned, problemHint }: BarcodeScanDialogProps) {
    return (
        <Modal open={open} onClose={onClose} title="바코드를 찍어 주세요">
            <ScanPanel onScanned={onScanned} problemHint={problemHint ?? DEFAULT_PROBLEM_HINT} />
        </Modal>
    );
}

/** 창이 열려 있는 동안만 그려지므로, 열 때 카메라가 켜지고 닫을 때 꺼진다 */
function ScanPanel({ onScanned, problemHint }: Pick<BarcodeScanDialogProps, "onScanned"> & { problemHint: string }) {
    const camera = useBarcodeCamera({ onScanned });

    return (
        <div className="space-y-3">
            <BarcodeCameraView
                className="aspect-[4/3] w-full"
                videoRef={camera.videoRef}
                phase={camera.phase}
                problem={camera.problem}
                problemHint={problemHint}
                controls={camera.controls}
                torch={camera.torch}
                zoom={camera.zoom}
                onToggleTorch={() => void camera.toggleTorch()}
                onCycleZoom={() => void camera.cycleZoom()}
                onFocusTap={camera.focusAt}
                focusRing={camera.focusRing}
                lensNote={camera.lensNote}
            />
            {camera.phase === "idle" && (
                <Button fullWidth shape="pill" onClick={() => void camera.start()}>
                    다시 스캔
                </Button>
            )}
        </div>
    );
}

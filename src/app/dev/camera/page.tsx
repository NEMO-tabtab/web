import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import CameraProbe from "./CameraProbe";

export const metadata: Metadata = {
    title: "카메라 정보 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 휴대폰이 웹에서 카메라의 초점·확대를 어떻게 알려 주고 따르는지 보는 화면(#507). 카메라를 열어 값을 읽기만 하고
 * 아무것도 저장하거나 보내지 않아서 숨은 입구(DevGate)로 연다.
 */
export default function CameraProbePage() {
    return (
        <DevGate>
            <CameraProbe />
        </DevGate>
    );
}

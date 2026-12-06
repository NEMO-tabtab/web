import type { Metadata } from "next";

import { DevGate } from "@/components/dev/DevGate";

import ModelsStatus from "./ModelsStatus";

export const metadata: Metadata = {
    title: "모델 받기 상태 — NEMO",
    robots: { index: false, follow: false },
};

/**
 * 기기 안에서 도는 모델을 미리 받아 두었는지 보는 화면(#340). 읽기만 하고, '지금 받기'는 우리 앱 주소의 정적 파일을
 * 기기에 받아 둘 뿐이라 숨은 입구(DevGate)로 연다.
 */
export default function ModelsPage() {
    return (
        <DevGate>
            <ModelsStatus />
        </DevGate>
    );
}

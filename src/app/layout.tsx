import type { Metadata, Viewport } from "next";
import { Gaegu } from "next/font/google";

import AppChrome from "./components/AppChrome";
import ContentFrame from "./components/ContentFrame";
import LaunchSplash from "./components/LaunchSplash";
import ModelPrefetcher from "./components/ModelPrefetcher";
import NoPinchZoom from "./components/NoPinchZoom";
import ProductUpload from "./components/ProductUpload";
import SessionRenewer from "./components/SessionRenewer";
import StoragePersist from "./components/StoragePersist";
import Toaster from "./components/Toaster";
import TintProvider from "./components/TintProvider";
import BottomNavigation from "@/components/common/BottomNavigation";
import { NavTrail } from "@/components/common/NavTrail";
import { StatsBeacon } from "@/components/stats/StatsBeacon";
import { StatsConsentPrompt } from "@/components/stats/StatsConsentPrompt";
import { LAUNCH_BOOT_SCRIPT } from "@/lib/launchSplash";
import { TINT_BOOT_SCRIPT } from "@/lib/tint/storage";
import "./globals.css";

/**
 * 앱의 글꼴은 둘이다(#464). 제목(`font-display`)은 손그림 개구(Gaegu), 그 밖의 글자(`font-sans`, 기본)는
 * 나눔스퀘어라운드다. 개구 하나로 통일해 보니(#389) 작은 글자가 읽기 어려웠다. 나눔스퀘어라운드는 앱에 담은 파일을
 * globals.css 의 @font-face 가 부르고, 여기서는 개구를 받는다.
 *
 * - 개구는 굵기 700 하나만 받는다. 보통(400)은 획이 가늘고, 한글 조각이 굵기마다 따로 있어 하나 더 받으면 그만큼 더 받는다.
 * - 개구의 한글 조각은 글자 범위(unicode-range)로 89개로 잘려 있어서 화면에 쓰인 글자의 조각만 받는다. 미리 받기(preload)를
 *   켜면 Next 가 조각 89개 모두를 모든 페이지에서 미리 받으므로 끈다 — 전에 그렇게 받아져 화면마다 글꼴을 약 1MB 받았다.
 *   받은 조각은 서비스 워커(src/app/sw.ts)가 담아 오프라인에서도 쓴다.
 * - 기기 기본 고딕은 글꼴을 받는 동안과 글꼴에 없는 글자(이모지 등)에만 보이는 마지막 대체다(tailwind.config.ts).
 */
const hand = Gaegu({
    weight: ["700"],
    variable: "--font-hand",
    display: "swap",
    preload: false,
});

export const metadata: Metadata = {
    title: "NEMO — 당신의 가치를 찾아보세요",
    description: "가지고 있는 물건을 하나하나 기록하고, 그 가치를 한눈에 확인해요.",
    manifest: "/manifest.json",
    appleWebApp: {
        capable: true,
        statusBarStyle: "default",
        title: "NEMO",
    },
};

/**
 * 확대·축소를 막는다(#556). 설치한 앱에서 두 번 누르거나 두 손가락으로 벌리면 화면이 커져 불편하다는 사용자 의견을 따랐다.
 * 두 번 눌러 확대는 globals.css 의 `touch-action: manipulation`, 아이폰의 두 손가락 확대는 NoPinchZoom 이 함께 막는다.
 * 글자를 키워 보던 사람은 기기의 글자 크기 설정이나 브라우저의 '강제 확대' 접근성 설정을 써야 한다 —
 * 그래서 글자 크기의 바닥(#98)을 지키는 일이 더 중요해진다. src/lib/noZoom.test.ts 가 이 설정을 지킨다.
 */
export const viewport: Viewport = {
    width: "device-width",
    initialScale: 1,
    maximumScale: 1,
    userScalable: false,
    themeColor: "#fbf9f5", // 종이색(paper) — src/lib/designTokens/tokens.test.ts 가 토큰과 같은지 확인한다
    // 하단 내비를 화면 끝까지 붙이려면 safe-area 값이 필요하다 (cover가 아니면 항상 0)
    viewportFit: "cover",
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    return (
        // <head> 스크립트가 React 보다 먼저 <html> 의 style·data-tint(앱 색)와 data-splash-seen(로딩 화면)을 바꾼다
        // — 그 차이는 경고하지 않게 한다
        <html lang="ko" className={`${hand.variable} antialiased`} suppressHydrationWarning>
            <head>
                {/* 지난번에 칠한 앱 색을 첫 화면부터 — 흑백이 잠깐 보였다가 색이 드는 깜빡임을 막는다 */}
                <script dangerouslySetInnerHTML={{ __html: TINT_BOOT_SCRIPT }} />
                {/* 이번에 켠 앱에서 로딩 화면을 이미 보였으면 첫 프레임부터 숨긴다 (#246) */}
                <script dangerouslySetInnerHTML={{ __html: LAUNCH_BOOT_SCRIPT }} />
            </head>
            <body className="font-sans">
                {/* 손그림 러프 라인 — SVG 변위 필터 정의 (캐릭터·아이콘이 참조) */}
                <svg aria-hidden="true" width="0" height="0" className="absolute">
                    <filter id="rough-line" x="-8%" y="-8%" width="116%" height="116%">
                        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="n" />
                        <feDisplacementMap
                            in="SourceGraphic"
                            in2="n"
                            scale="2.8"
                            xChannelSelector="R"
                            yChannelSelector="G"
                        />
                    </filter>
                    <filter id="rough-line-sm" x="-8%" y="-8%" width="116%" height="116%">
                        <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="3" result="n" />
                        <feDisplacementMap
                            in="SourceGraphic"
                            in2="n"
                            scale="1.3"
                            xChannelSelector="R"
                            yChannelSelector="G"
                        />
                    </filter>
                </svg>

                {/* 앱을 켤 때의 로딩 화면 — 서버에서 그려 두어 첫 화면부터 덮는다. 켠 뒤 처음 연 페이지에서만 보인다 */}
                <LaunchSplash />

                {/* 화면을 옮긴 적이 있는지 적어 둔다 — 등록 화면의 뒤로 가기가 쓴다(#250) */}
                <NavTrail />

                {/* 아이폰에서 두 손가락으로 벌려 화면이 커지지 않게 한다(#556) */}
                <NoPinchZoom />

                {/* 좁은 화면은 하단 탭 바, 넓은 화면은 왼쪽 세로 레일.
                    전환은 뷰포트 리사이즈라 CSS만으로 즉시 따라간다. */}
                <TintProvider>
                    <div className="mx-auto flex min-h-dvh w-full max-w-[1600px]">
                        <AppChrome>
                            <BottomNavigation />
                        </AppChrome>
                        <ContentFrame>{children}</ContentFrame>
                    </div>
                </TintProvider>
                <StoragePersist />
                {/* 오리기 모델 등을 Wi-Fi 에서 한가할 때 받아 둔다 — 처음 쓸 때 기다리지 않게(#340) */}
                <ModelPrefetcher />
                {/* 사용 통계를 보낼지 처음 한 번 묻는다. 통계 설정이 꺼져 있으면 아무것도 그리지 않는다(#370) */}
                <StatsConsentPrompt />
                {/* 동의한 사용자의 앱 열기·물건 수 구간을 하루에 한 번 남긴다(#371) */}
                <StatsBeacon />
                <ProductUpload />
                {/* 눌렀는데 화면에 변화가 없는 일(삭제 등)을 짧게 알린다 */}
                <Toaster />
                {/* 로그인이 만료됐으면 갱신 토큰으로 이어 간다(#376) */}
                <SessionRenewer />
            </body>
        </html>
    );
}

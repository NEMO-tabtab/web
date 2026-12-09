import BottomNavigation, { type RegisterLook } from "@/components/common/BottomNavigation";
import { Card, Text } from "@/components/common";
import { cn } from "@/lib/cn";
import { NAV_TABS } from "@/lib/navTabs";

import { ClassName, DocSection, ExamplePreview, PageHeader } from "../_components/DocSection";

/** 다섯 갈래 — 이 앱의 주요 메뉴는 여기서 늘어나지 않는다. 순서와 주소의 원본은 src/lib/navTabs.ts */
const TABS = NAV_TABS.map((tab) => ({ label: tab.label, to: tab.href ?? "등록 퀵 메뉴(창)를 연다" }));

/** 가운데 등록 칸의 모양 — 앱은 line 을 쓴다. 바꾸려면 BottomNavigation.tsx 의 REGISTER_LOOK 한 줄 */
const LOOKS: { look: RegisterLook; title: string; body: string }[] = [
    {
        look: "plain",
        title: "plain — 다른 칸과 같게",
        body: "+ 줄 아이콘만 다릅니다. 가장 조용하지만 가운데 칸이 눈에 띄지 않습니다.",
    },
    {
        look: "line",
        title: "line — 동그라미 안의 + (앱의 기본)",
        body: "선만으로 구별합니다. 색도 채움도 더하지 않고, 아이콘만 살짝 커집니다.",
    },
    {
        look: "fill",
        title: "fill — 먹 채운 동그라미",
        body: "채움으로 구별합니다. 가장 눈에 띄지만 모든 화면에 먹 채움이 하나 더 생깁니다.",
    },
];

/** 좁은 화면 / 넓은 화면 — 같은 컴포넌트가 CSS 만으로 두 모습이 된다 */
const MODES = [
    {
        title: "좁은 화면 — 하단 탭 바",
        cls: "fixed inset-x-0 bottom-0 z-40",
        body: "화면 최하단에 고정. 물결 경계(.wavy-edge)가 위쪽 가로선으로 그려지고, pb-safe 가 홈 인디케이터 여백을 확보한다.",
    },
    {
        title: "넓은 화면(sm~) — 세로 레일",
        cls: "sm:relative sm:w-[92px] sm:h-dvh",
        body: "흐름 안으로 들어가 왼쪽 92px 레일이 된다. 본문이 남는 가로 공간을 그대로 쓰고, 물결은 오른쪽 세로선으로 바뀐다.",
    },
];

export default function NavigationPage() {
    return (
        <div className="space-y-16">
            <PageHeader
                title="Bottom Navigation"
                description="앱의 주요 메뉴. 좁은 화면에서는 하단 탭 바, 넓은 화면에서는 왼쪽 세로 레일이 됩니다. 활성 상태는 색이 아니라 획 두께로 표시합니다."
            />

            <DocSection
                title="Preview"
                description="실제로는 fixed 로 화면에 붙습니다. preview 를 주면 흐름 안에 놓여 문서에서 볼 수 있습니다."
            >
                <ExamplePreview className="justify-center" caption="<BottomNavigation preview /> — 390px 폭 기준">
                    <div className="bg-paper w-[390px] max-w-full">
                        <BottomNavigation preview />
                    </div>
                </ExamplePreview>
                <Text size="sm" tone="muted">
                    <ClassName>preview</ClassName> 는 두 가지를 바꿉니다 — fixed 를 벗고 항상 가로 탭 바로 렌더하며,
                    활성 항목을 실제 경로 대신 <ClassName>홈</ClassName> 으로 고정합니다. 문서 라우트에서도 채워진
                    모습을 보여주기 위해서입니다.
                </Text>
                <Text size="sm" tone="muted">
                    물결 경계는 뷰포트 폭을 따르므로 640px 이상에서 이 미리보기를 보면 물결이 위가 아니라 오른쪽에
                    세로로 그려집니다 — 레일 모드의 경계선입니다.
                </Text>
            </DocSection>

            <DocSection title="두 모드" description="분기는 JS 가 아니라 CSS 라 뷰포트를 늘이면 즉시 따라옵니다.">
                <div className="grid gap-4 sm:grid-cols-2">
                    {MODES.map((mode) => (
                        <Card key={mode.title} padding="md" className="space-y-2">
                            <p className="font-display text-lg leading-snug">{mode.title}</p>
                            <ClassName>{mode.cls}</ClassName>
                            <Text size="sm" tone="muted">
                                {mode.body}
                            </Text>
                        </Card>
                    ))}
                </div>
            </DocSection>

            <DocSection
                title="갈래"
                description="다섯 개 고정, 가운데가 등록입니다. 여섯 번째가 필요해지면 메뉴가 아니라 정보 구조를 고칩니다. 지도를 넣을 때(#159) 등록을 밖으로 옮기고, 분석을 홈의 카드로 옮기며(#393) 등록을 가운데로 되돌린 것이 그 예입니다."
            >
                <Card padding="none" className="overflow-hidden">
                    <ul>
                        {TABS.map((tab, index) => (
                            <li
                                key={tab.label}
                                className={cn(
                                    "flex items-baseline justify-between gap-4 px-4 py-2.5",
                                    index > 0 && "border-line border-t",
                                )}
                            >
                                <span className="text-sm font-bold">{tab.label}</span>
                                <ClassName>{tab.to}</ClassName>
                            </li>
                        ))}
                    </ul>
                </Card>
            </DocSection>

            <DocSection
                title="등록 칸"
                description="가운데 칸은 화면으로 가지 않고 등록 퀵 메뉴(빠른 등록·자세히 등록·바코드)를 엽니다. 다른 칸과 얼마나 구별해 보일지는 셋 중에서 고릅니다."
            >
                <div className="space-y-4">
                    {LOOKS.map(({ look, title, body }) => (
                        <ExamplePreview key={look} className="justify-center" caption={`${title} — ${body}`}>
                            <div className="w-[390px] max-w-full bg-paper">
                                <BottomNavigation preview registerLook={look} />
                            </div>
                        </ExamplePreview>
                    ))}
                </div>
                <Text size="sm" tone="muted">
                    앱이 쓰는 모양은 <ClassName>BottomNavigation.tsx</ClassName> 의 <ClassName>REGISTER_LOOK</ClassName>{" "}
                    한 줄입니다. 셋 모두 다른 칸의 아이콘 자리(24px)를 늘리지 않아 하단 메뉴의 높이는 그대로입니다.
                </Text>
            </DocSection>

            <DocSection title="아이콘" description="색을 쓰지 않으므로 활성 여부는 획 두께가 말합니다.">
                <Card variant="sunken" padding="md">
                    <ul className="space-y-2.5">
                        <li>
                            <Text size="sm" tone="muted">
                                전부 stroke 기반 라인아트입니다. 활성이면 strokeWidth 가 2 → 2.6 으로 굵어지고 글자가{" "}
                                <ClassName>font-bold text-ink</ClassName>, 아니면 <ClassName>text-ink-soft</ClassName>{" "}
                                입니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                globals.css 의 <ClassName>nav[aria-label=&quot;주요 메뉴&quot;] svg</ClassName> 규칙이
                                내비 안의 모든 SVG 에 <ClassName>#rough-line-sm</ClassName> 을 걸어 줍니다 — 아이콘마다
                                filter 를 붙이지 않습니다.
                            </Text>
                        </li>
                    </ul>
                </Card>
            </DocSection>

            <DocSection title="구현 노트">
                <Card variant="sunken" padding="md">
                    <ul className="space-y-2.5">
                        <li>
                            <Text size="sm" tone="muted">
                                고정 모드는 <ClassName>z-40</ClassName> — 떠 있는 버튼(z-30) 위, 모달(z-50) 아래입니다.
                                등록 퀵 메뉴 창은 내비 밖에 그려, 내비의 쌓임 맥락과 &apos;주요 메뉴&apos; 영역에 갇히지
                                않습니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                경계는 직선 보더가 아니라 <ClassName>.wavy-edge</ClassName> 물결선입니다. 물결이 내비
                                바깥 3px 에 얹히므로 내비는 static 이 아니라 relative 여야 합니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                활성 링크에 <ClassName>aria-current=&quot;page&quot;</ClassName> 가 붙고, 내비 자체는{" "}
                                <ClassName>aria-label=&quot;주요 메뉴&quot;</ClassName> 로 이름을 가집니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                몰입 플로우(<ClassName>/product/add</ClassName> · <ClassName>/product/quick</ClassName>{" "}
                                · <ClassName>/product/edit</ClassName> · <ClassName>/barcode</ClassName>)에서는 저장
                                바·스캐너와 부딪히지 않도록 내비가 스스로 사라집니다. 등록 퀵 메뉴가 보내는 화면이 모두
                                여기에 듭니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                분석(<ClassName>/analysis</ClassName>)은 칸이 아니라 홈의 작은 카드로 들어가는 안쪽
                                화면입니다. 뒤로 가기 화살표가 있고, 어느 칸도 켜지지 않습니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                <ClassName>/design-system</ClassName> 전체는 AppChrome 이 루트 크롬을 꺼 둡니다 — 문서가
                                화면을 온전히 쓰기 위해서입니다.
                            </Text>
                        </li>
                    </ul>
                </Card>
            </DocSection>
        </div>
    );
}

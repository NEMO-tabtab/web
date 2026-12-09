import BottomNavigation from "@/components/common/BottomNavigation";
import { Card, Text } from "@/components/common";
import { cn } from "@/lib/cn";
import { NAV_TABS } from "@/lib/navTabs";

import { ClassName, DocSection, ExamplePreview, PageHeader } from "../_components/DocSection";

/** 다섯 갈래 — 이 앱의 주요 메뉴는 여기서 늘어나지 않는다. 순서와 주소의 원본은 src/lib/navTabs.ts */
const TABS = NAV_TABS.map((tab) => ({ label: tab.label, to: tab.href }));

/** 좁은 화면 / 넓은 화면 — 같은 컴포넌트가 CSS 만으로 두 모습이 된다 */
const MODES = [
    {
        title: "좁은 화면 — 띄운 둥근 바",
        cls: "fixed inset-x-3 bottom-[calc(0.5rem+env(safe-area-inset-bottom))] z-40 rounded-full border-2",
        body: "화면 가장자리에서 띄운 둥근 바. 먹선 테두리만 두고 그림자는 쓰지 않는다. 높이(테두리 포함 56px)와 아래 간격(8px)을 합한 64px 이 루트 레이아웃이 비워 둔 pb-16 안에 든다.",
    },
    {
        title: "넓은 화면(sm~) — 세로 레일",
        cls: "sm:relative sm:w-[92px] sm:h-dvh",
        body: "흐름 안으로 들어가 왼쪽 92px 레일이 된다. 본문이 남는 가로 공간을 그대로 쓰고, 둥근 테두리 대신 물결 경계(.wavy-edge)가 오른쪽 세로선으로 그려진다.",
    },
];

export default function NavigationPage() {
    return (
        <div className="space-y-16">
            <PageHeader
                title="Bottom Navigation"
                description="앱의 주요 메뉴. 좁은 화면에서는 가장자리에서 띄운 둥근 바, 넓은 화면에서는 왼쪽 세로 레일이 됩니다. 활성 상태는 획 두께와 둥근 알약으로 표시합니다."
            />

            <DocSection
                title="Preview"
                description="실제로는 fixed 로 화면에 붙습니다. preview 를 주면 흐름 안에 놓여 문서에서 볼 수 있습니다."
            >
                <ExamplePreview className="justify-center" caption="<BottomNavigation preview /> — 390px 폭 기준">
                    {/* 가운데 캐릭터가 바 위로 솟으므로 위에 자리를 둔다 */}
                    <div className="w-[390px] max-w-full bg-paper px-3 pb-2 pt-9">
                        <BottomNavigation preview />
                    </div>
                </ExamplePreview>
                <Text size="sm" tone="muted">
                    <ClassName>preview</ClassName> 는 두 가지를 바꿉니다 — fixed 를 벗고 화면 너비와 상관없이 늘 가로
                    바로 렌더하며(레일 모양을 입히지 않습니다), 활성 항목을 실제 경로 대신 <ClassName>홈</ClassName>{" "}
                    으로 고정합니다. 문서 라우트에서도 채워진 모습을 보여주기 위해서입니다.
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
                description="다섯 개 고정, 가운데가 등록입니다. 이름과 순서, 주소는 한 곳(src/lib/navTabs.ts)에 있어 이름을 바꿀 때 거기만 고칩니다. 여섯 번째가 필요해지면 메뉴가 아니라 정보 구조를 고칩니다. 지도를 넣을 때(#159) 등록을 밖으로 옮기고, 분석을 홈의 '분석 >' 링크로 옮기며(#393) 등록을 가운데로 되돌린 것이 그 예입니다."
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
                description="가운데 칸은 우리 캐릭터(네모)가 바 위로 솟은 버튼입니다. 누르면 메뉴 없이 곧바로 빠른 등록으로 갑니다."
            >
                <Card variant="sunken" padding="md">
                    <ul className="space-y-2.5">
                        <li>
                            <Text size="sm" tone="muted">
                                그림은 <ClassName>src/lib/nemo</ClassName> 의 심볼 그대로이고 색만{" "}
                                <ClassName>tone=&quot;ink&quot;</ClassName>(먹 바탕에 흰 선)로 칠합니다. 오른쪽 아래의
                                흰 + 동그라미는 &apos;새로 담는다&apos;는 뜻입니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                눌리는 영역은 칸 전체(칸 너비 × 56px 이상)이고, 이름표는 <ClassName>등록</ClassName>{" "}
                                입니다. 키보드 포커스는 솟아오른 캐릭터를 3px 먹선으로 둘러 그리며, 눌리면 1px
                                내려갑니다. 움직임 줄이기 설정이면 눌림에도 전환이 없습니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                캐릭터 규칙(U8)은 &apos;정서가 있는 순간에, 한 화면에 한 번&apos;입니다. 이 버튼은
                                시안(2026-12-09)에 따라 모든 화면에 늘 보이는 조작부에 두었으므로 U8의 예외입니다. 규칙
                                문구는 아직 고치지 않았습니다. 표정은 바뀌지 않고(기본 표정), 이름은 글자(
                                <ClassName>등록</ClassName>)가 전합니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                넓은 화면의 세로 레일에서는 솟지 않고 칸 안에 놓입니다.
                            </Text>
                        </li>
                    </ul>
                </Card>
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
                                바·스캐너와 부딪히지 않도록 내비가 스스로 사라집니다. 등록 칸이 가는 빠른 등록도 여기에
                                듭니다.
                            </Text>
                        </li>
                        <li>
                            <Text size="sm" tone="muted">
                                분석(<ClassName>/analysis</ClassName>)은 칸이 아니라 홈의 자산 카드 오른쪽 위 &apos;분석
                                &gt;&apos; 링크로 들어가는 안쪽 화면입니다. 뒤로 가기 화살표가 있고, 어느 칸도 켜지지
                                않습니다.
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

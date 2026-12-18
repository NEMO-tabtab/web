import { ActionBar, Button, Card, PageHeader as AppPageHeader, Section, Text } from "@/components/common";

import { ClassName, DocSection, ExamplePreview, PageHeader } from "../_components/DocSection";

const WIDTHS = [
    { key: "narrow", value: "max-w-3xl", use: "폼 · 상세 · 분석 — 한 줄이 길어지면 읽기 힘든 화면" },
    { key: "wide", value: "max-w-7xl", use: "홈 · 목록 그리드 — 카드가 여러 열로 깔리는 화면" },
    { key: "full", value: "제한 없음", use: "스캐너처럼 화면을 꽉 채워야 하는 화면" },
];

export default function LayoutPage() {
    return (
        <div className="space-y-16">
            <PageHeader
                title="Page Layout"
                description="모든 페이지가 같은 폭·같은 여백·같은 제목 구조를 쓰도록 강제하는 세 컴포넌트와, 긴 입력 화면의 저장 막대."
            />

            <DocSection title="PageShell" description="페이지의 main 컨테이너. 여백을 여기서 한 번에 관리한다.">
                <Card padding="none" className="overflow-hidden">
                    {WIDTHS.map((w, i) => (
                        <div
                            key={w.key}
                            className={`flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4 ${
                                i > 0 ? "border-t-2 border-ink" : ""
                            }`}
                        >
                            <span className="w-36 shrink-0">
                                <ClassName>width=&quot;{w.key}&quot;</ClassName>
                            </span>
                            <span className="w-28 shrink-0 font-sans text-[12px] text-ink-soft">{w.value}</span>
                            <Text size="sm" tone="muted">
                                {w.use}
                            </Text>
                        </div>
                    ))}
                </Card>
                <Text size="sm" tone="muted">
                    하단 메뉴가 보이는 화면에서는 루트 레이아웃이 이미 <ClassName>pb-16 sm:pb-0</ClassName> 으로 메뉴
                    자리를 확보하므로 PageShell 은 <ClassName>pb-8</ClassName> 만 더한다. 페이지마다 손으로 붙이던 pb-20
                    / pb-24 / pb-32 를 대체한다. 메뉴를 숨기는 몰입 화면(등록·수정·바코드 등)에서는 그 자리를 비우지
                    않는다.
                </Text>
            </DocSection>

            <DocSection title="PageHeader" description="제목 + 설명 + (선택) 뒤로가기 + (선택) 우측 액션.">
                <ExamplePreview className="block" caption="title · description · action">
                    <AppPageHeader
                        title="모은 굿즈 분석"
                        description="합계 금액과 종류별 비중을 봐요."
                        action={
                            <Button variant="secondary" size="sm">
                                내보내기
                            </Button>
                        }
                    />
                </ExamplePreview>
                <Text size="sm" tone="muted">
                    페이지 제목에는 낙서 밑줄(<ClassName>.scribble</ClassName>)이 늘 붙는다. 밑줄은 inline-block 이라
                    제목 요소 자체에 붙어야 글자 폭을 따라가고, 제목 아래 7px 를 차지하므로 설명은 그만큼 더 띄워 둔다.
                </Text>
                <Text size="sm" tone="muted">
                    <ClassName>onBack</ClassName> 은 함수 prop 이라 호출부가 클라이언트 컴포넌트여야 한다. 서버
                    컴포넌트에서는 <ClassName>backHref</ClassName> 를 쓴다.
                </Text>
            </DocSection>

            <DocSection title="Section" description="제목 + 설명 + 우측 액션 + 본문. 페이지 안 블록 단위.">
                <Card padding="md">
                    <Section
                        title="내 보유 목록"
                        description="최근 등록한 물건들입니다."
                        action={
                            <Button variant="ghost" size="sm">
                                전체보기
                            </Button>
                        }
                    >
                        <Card variant="sunken" padding="md">
                            <Text size="sm" tone="muted">
                                본문 슬롯
                            </Text>
                        </Card>
                    </Section>
                </Card>
                <Text size="sm" tone="muted">
                    구역 제목(h2)에는 낙서 밑줄이 기본으로 붙는다. 밑줄이 어울리지 않는 곳에서만{" "}
                    <ClassName>underline={"{false}"}</ClassName> 로 뺀다. 카드·모달·빈 화면의 작은 제목에는 붙이지
                    않는다(규칙 U9).
                </Text>
            </DocSection>

            <DocSection
                title="ActionBar"
                description="긴 입력 화면의 저장 버튼을 화면 맨 아래에 붙이는 막대. 화면당 하나."
            >
                {/* 변형(transform)이 있는 상자 안에서는 fixed 가 상자를 기준으로 하므로 실제 부품을 그대로 보여 줄 수 있다 */}
                <ExamplePreview className="block p-0" caption="화면 아래에 붙은 모습 (상자 안에서 보여 줌)">
                    <div className="relative h-72 overflow-hidden [transform:translateZ(0)]">
                        <div className="space-y-3 p-4">
                            <Text size="sm" tone="muted">
                                스크롤하는 본문
                            </Text>
                            <Card variant="sunken" padding="md">
                                <Text size="sm" tone="muted">
                                    칸이 길어져도 저장 버튼은 늘 아래에 보인다.
                                </Text>
                            </Card>
                        </div>
                        <ActionBar>
                            <Button fullWidth size="lg" className="font-display text-lg">
                                등록 완료
                            </Button>
                        </ActionBar>
                    </div>
                </ExamplePreview>
                <Text size="sm" tone="muted">
                    본문 맨 끝에 막대 높이만큼 빈칸을 두어 글이 막대 뒤에 가려지지 않는다. 막대는{" "}
                    <ClassName>fixed</ClassName> 라 내용이 화면보다 짧은 태블릿에서도 화면 바닥에 있다. 태블릿(
                    <ClassName>sm</ClassName> 이상)에서는 본문 폭 안의 위쪽이 둥근 종이 조각이 되고 버튼은 가운데로
                    모인다. 휴대폰은 화면 폭을 다 쓰고 홈 표시줄 자리를 비운다. 가로로 돌려 높이가 500px 이하이면 여백과
                    버튼을 줄이고, 키보드가 올라오면 막대는 키보드 뒤에 숨는다.
                </Text>
                <Text size="sm" tone="muted">
                    하단 메뉴가 보이는 화면에서는 쓰지 않는다(메뉴와 겹친다). 삭제처럼 되돌리기 어려운 버튼은 막대 위
                    본문에 둔다(규칙 U11).
                </Text>
            </DocSection>
        </div>
    );
}

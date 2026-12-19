import { Card, Digits, Heading, Text, textSizes, textWeights, toneClasses } from "@/components/common";
import { cn } from "@/lib/cn";
import { formatWon } from "@/lib/format";

import { ClassName, DocSection, ExamplePreview, PageHeader } from "../_components/DocSection";

const LEVELS = [1, 2, 3, 4, 5, 6] as const;

const FACES = [
    {
        name: "font-display",
        role: "제목 · 큰 버튼",
        font: "Gaegu (개구체)",
        rule: "손글씨입니다. 굵기 700에 자간을 조금 줍니다. 크게 키울수록 지저분해져서 h1 도 text-2xl 에서 멈춥니다.",
    },
    {
        name: "font-sans",
        role: "그 밖의 모든 글자",
        font: "NanumSquareRound (나눔스퀘어라운드)",
        rule: "본문 · 라벨 · 버튼 · 숫자 · 입력. 둥근 고딕이라 작은 글자도 잘 읽힙니다. 앱의 기본값이라 따로 걸지 않아도 됩니다.",
    },
];

/** 크기 단계마다 쓰는 자리(#98) */
const SIZE_ROLES: Record<keyof typeof textSizes, string> = {
    xs: "12px · 배지, 개수, 시각",
    sub: "13px · 설명, 날짜, 보조 정보",
    sm: "15px · 본문, 이름, 값, 라벨",
    base: "16px · 입력, 큰 버튼",
    lg: "18px · 강조, 금액",
    xl: "20px · 화면의 큰 숫자",
};

/** 세로로 쌓았을 때 줄이 맞는지 보는 금액 */
const STACKED = [1000, 12000, 128000, 9800, 1234567];

export default function TypographyPage() {
    return (
        <div className="space-y-16">
            <PageHeader
                title="Typography"
                description="글꼴은 둘입니다. 제목은 손글씨 개구체, 읽는 글은 나눔스퀘어라운드입니다."
            />

            <DocSection
                title="글꼴 둘"
                description="손그림 분위기는 제목이 맡고, 읽어야 하는 글은 또렷한 글꼴로 씁니다. 세 번째 글꼴은 들이지 않습니다."
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    {FACES.map((face) => (
                        <Card key={face.name} padding="md" className="space-y-2">
                            <ClassName>{face.name}</ClassName>
                            <p
                                className={cn(
                                    "text-2xl leading-snug",
                                    face.name === "font-display" ? "font-display" : "font-sans",
                                )}
                            >
                                네모에 굿즈를 기록해요
                            </p>
                            <Text size="xs" tone="muted">
                                {face.role} · {face.font}
                            </Text>
                            <Text size="sm" tone="muted">
                                {face.rule}
                            </Text>
                        </Card>
                    ))}
                </div>
            </DocSection>

            <DocSection
                title="Heading"
                description="level 1~3 은 font-display(굵게·자간)입니다. 4~6 은 데이터 블록 라벨이라 자간 없이 크기만 줄입니다."
            >
                <Card padding="lg" className="space-y-6">
                    {LEVELS.map((level) => (
                        <div key={level} className="space-y-1">
                            <p className="text-ink-soft text-xs">
                                level={level} · {level <= 3 ? "font-display" : "font-sans"}
                            </p>
                            <Heading level={level} as="p">
                                내 굿즈 59개
                            </Heading>
                        </div>
                    ))}
                </Card>
            </DocSection>

            <DocSection
                title="숫자는 줄이 맞게"
                description="본문 글꼴은 0~9의 폭이 모두 같아 그냥 써도 줄이 맞습니다. 제목 글꼴(개구체)은 폭이 제각각이라(1은 0의 70%쯤), Digits 가 제목 안의 숫자를 한 자리씩 같은 폭의 칸에 넣어 줄을 맞춥니다."
            >
                <ExamplePreview className="items-start gap-8" caption="오른쪽 끝을 맞춰 쌓았습니다 — Digits (Price·StatTile·InfoRow 가 안에서 씁니다)">
                    <div className="space-y-1">
                        <p className="text-ink-soft text-xs">본문 글꼴</p>
                        <ul className="space-y-0.5 text-right text-xl">
                            {STACKED.map((amount) => (
                                <li key={amount}>
                                    <Digits>{formatWon(amount)}</Digits>원
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="space-y-1">
                        <p className="text-ink-soft text-xs">제목 글꼴 — Digits</p>
                        <ul className="font-display space-y-0.5 text-right text-xl">
                            {STACKED.map((amount) => (
                                <li key={amount}>
                                    <Digits>{formatWon(amount)}</Digits>원
                                </li>
                            ))}
                        </ul>
                    </div>
                    <div className="space-y-1">
                        <p className="text-ink-soft text-xs">제목 글꼴 — 그대로(어긋남)</p>
                        <ul className="font-display text-ink-soft space-y-0.5 text-right text-xl">
                            {STACKED.map((amount) => (
                                <li key={amount}>{formatWon(amount)}원</li>
                            ))}
                        </ul>
                    </div>
                </ExamplePreview>
                <Card variant="sunken" padding="sm">
                    <Text size="sm" tone="muted">
                        Digits 는 금액·수치처럼 줄이 맞아야 하는 곳에만 씁니다. 문장 속 숫자(&ldquo;12개 더 있어요&rdquo;)와 입력 칸
                        안의 숫자에는 쓰지 않습니다. <ClassName>tabular-nums</ClassName> 는 두 글꼴 모두에 폭 맞춤 기능이 없어
                        걸어도 달라지지 않습니다.
                    </Text>
                </Card>
            </DocSection>

            <DocSection
                title=".scribble"
                description="페이지 제목과 구역 제목 아래 손그림 밑줄(규칙 U9). 제목 요소 자체에 붙여야 밑줄 폭이 글자를 따라갑니다. Heading 은 underline, Section 은 기본으로 붙습니다."
            >
                <ExamplePreview
                    className="flex-col items-start gap-6"
                    caption="제목에만 — 본문·라벨·버튼·작은 제목에는 붙이지 않는다"
                >
                    <h3 className="scribble font-display text-2xl">내 물건</h3>
                    <p className="text-ink-soft max-w-md text-sm">
                        본문·라벨·버튼에는 절대 붙이지 않습니다. 밑줄은 &ldquo;여기서부터 새 제목&rdquo;이라는 신호
                        하나만 담당합니다. 제목 아래 7px 를 차지하므로 바로 아래 설명은 14px 이상 띄웁니다.
                    </p>
                </ExamplePreview>
            </DocSection>

            <DocSection
                title="Text — size"
                description="정해진 단계만 씁니다(규칙 U3). 임의 크기(text-[…px])는 자동 검사가 막습니다. 12px보다 작은 글자는 없습니다."
            >
                <Card padding="lg" className="space-y-3">
                    {(Object.keys(textSizes) as Array<keyof typeof textSizes>).map((size) => (
                        <div key={size} className="flex items-baseline gap-4">
                            <span className="w-16 shrink-0">
                                <ClassName>{size}</ClassName>
                            </span>
                            <Text size={size}>가챠에서 뽑은 굿즈를 기록해요</Text>
                            <Text size="xs" tone="muted" className="ml-auto shrink-0">
                                {SIZE_ROLES[size]}
                            </Text>
                        </div>
                    ))}
                </Card>
                <Card variant="sunken" padding="sm">
                    <Text size="sm" tone="muted">
                        입력 칸의 글자는 16px(<ClassName>.field</ClassName>)입니다. 이보다 작으면 아이폰에서 칸을 누를 때
                        화면이 확대됩니다.
                    </Text>
                </Card>
            </DocSection>

            <DocSection
                title="Text — weight"
                description="본문 글꼴은 보통(400)과 굵게(700) 두 벌입니다. normal·medium 은 보통으로, semibold·bold 는 굵게 그려집니다. 제목 글꼴은 굵게 하나뿐입니다."
            >
                <Card padding="lg" className="space-y-3">
                    {(Object.keys(textWeights) as Array<keyof typeof textWeights>).map((weight) => (
                        <div key={weight} className="flex items-baseline gap-4">
                            <span className="w-20 shrink-0">
                                <ClassName>{weight}</ClassName>
                            </span>
                            <Text weight={weight}>가치 있는 물건을 기록하세요</Text>
                        </div>
                    ))}
                </Card>
            </DocSection>

            <DocSection
                title="Text — tone"
                description="원시 클래스 문자열을 넘기던 color prop 대신 tone 을 씁니다. color 는 deprecated 이지만 계속 동작합니다."
            >
                <Card padding="lg" className="space-y-2">
                    {(Object.keys(toneClasses) as Array<keyof typeof toneClasses>).map((tone) => (
                        <div
                            key={tone}
                            className={cn(
                                "rounded-nemo flex items-baseline gap-4 px-3 py-2",
                                tone === "inverse" && "bg-ink",
                            )}
                        >
                            <span className="w-20 shrink-0">
                                <code
                                    className={cn(
                                        "font-sans text-xs font-bold",
                                        tone === "inverse" ? "text-paper" : "text-ink",
                                    )}
                                >
                                    {tone}
                                </code>
                            </span>
                            <Text tone={tone}>가치 있는 물건을 기록하세요</Text>
                        </div>
                    ))}
                </Card>
                <Card variant="sunken" padding="sm">
                    <Text size="sm" tone="muted">
                        <ClassName>cheek</ClassName> 은 애착도처럼 정서적인 표시에만 아주 드물게,{" "}
                        <ClassName>danger</ClassName> 는 삭제·오류 문구에만 씁니다. 나머지 강조는 색이 아니라 굵기와
                        채움으로 만듭니다.
                    </Text>
                </Card>
            </DocSection>
        </div>
    );
}

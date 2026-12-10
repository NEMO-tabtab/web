import { Badge, Card, Divider, Text } from "@/components/common";
import { NemoFace } from "@/components/NemoFace";
import { cn } from "@/lib/cn";
import { COLOR_TOKENS } from "@/lib/designTokens/colors";
import { showRatio } from "@/lib/designTokens/contrast";
import { evaluate, type PairResult } from "@/lib/designTokens/pairs";

import { ClassName, DocSection, ExamplePreview, PageHeader } from "../_components/DocSection";
import { SwatchGrid, type SwatchItem } from "../_components/Swatch";

// 값은 colors.ts 에서 가져온다(견본에 값을 따로 적지 않는다). 클래스는 리터럴 문자열 — 조합하면 Tailwind 스캐너가 못 보고 규칙을 방출하지 않는다.
const hex = (value: string) => value.toUpperCase();

const SURFACE: readonly SwatchItem[] = [
    { name: "paper", hex: hex(COLOR_TOKENS.paper), className: "bg-paper", note: "바탕 · 카드 · 입력창" },
    { name: "cream", hex: hex(COLOR_TOKENS.cream), className: "bg-cream", note: "이미지 영역 · 옅은 면" },
    { name: "sand", hex: hex(COLOR_TOKENS.sand), className: "bg-sand", note: "꺼진 칩·탭 · 사진 없는 자리 · 비활성 칸" },
];

const LINES: readonly SwatchItem[] = [
    { name: "line", hex: hex(COLOR_TOKENS.line), className: "bg-line", note: "옅은 구분선 (헤어라인)" },
    {
        name: "stone",
        hex: hex(COLOR_TOKENS.stone),
        className: "bg-stone",
        note: "도드라진 선 · 사진 없는 자리의 아이콘",
    },
];

const INK: readonly SwatchItem[] = [
    { name: "ink", hex: hex(COLOR_TOKENS.ink), className: "bg-ink", note: "먹선 · 채움 · 본문 텍스트" },
    { name: "ink-mid", hex: hex(COLOR_TOKENS.inkMid), className: "bg-ink-mid", note: "부제목 · 날짜 같은 보조 정보" },
    { name: "ink-soft", hex: hex(COLOR_TOKENS.inkSoft), className: "bg-ink-soft", note: "보조 설명 · 캡션 · 비활성" },
];

const POINT: readonly SwatchItem[] = [
    { name: "cheek", hex: hex(COLOR_TOKENS.cheek), className: "bg-cheek", note: "볼터치 — 유일한 포인트 컬러" },
    { name: "danger", hex: hex(COLOR_TOKENS.danger), className: "bg-danger", note: "삭제 · 오류 전용" },
];

// 견본은 리터럴 클래스가 박힌 JSX 그대로 둔다 — 클래스 이름을 문자열로 조립하지 않는다.
const TEXT_TOKENS = [
    {
        cls: "text-ink",
        label: "본문과 제목 — 기본값",
        sample: <span className="text-ink">가치 있는 물건을 기록하세요</span>,
    },
    {
        cls: "text-ink-mid",
        label: "부제목 · 날짜 같은 보조 정보",
        sample: <span className="text-ink-mid">2026.12.10 등록 · 5개 중 2번째</span>,
    },
    {
        cls: "text-ink-soft",
        label: "보조 설명 · 캡션 · 비활성",
        sample: <span className="text-ink-soft">등록한 지 3일 지났어요</span>,
    },
    {
        cls: "text-danger",
        label: "삭제 · 오류 메시지",
        sample: <span className="text-danger">이미 등록된 굿즈입니다</span>,
    },
    {
        cls: "text-cheek",
        label: "정서적 표시 — 아주 드물게",
        sample: <span className="text-cheek">♥ ♥ ♥ ♥ ♥</span>,
    },
];

const Z_INDEX = [
    { value: "z-40", body: "하단 내비게이션" },
    { value: "z-30", body: "떠 있는 버튼(FAB) · 저장 바" },
    { value: "z-50", body: "모달 백드롭과 본체" },
];

/** 자동 시험(src/lib/designTokens/tokens.test.ts)과 같은 계산 */
const CONTRAST = evaluate(COLOR_TOKENS);

/** 기준을 넘으면 통과, 못 넘어도 장식선이면 장식, 아니면 미달 */
function verdict(result: PairResult) {
    if (result.pass) return { label: "통과", variant: "neutral" } as const;
    if (result.spec.decorative) return { label: "장식", variant: "warning" } as const;
    return { label: "미달", variant: "danger" } as const;
}

function ContrastRow({ result, first }: { result: PairResult; first: boolean }) {
    const { label, variant } = verdict(result);
    return (
        <div className={cn("flex items-center gap-3 px-4 py-2.5", !first && "border-t border-line")}>
            {/* 견본의 색은 토큰 값에서 계산한 데이터라 인라인으로 칠한다 */}
            <span
                aria-hidden="true"
                className="flex h-9 w-14 shrink-0 items-center justify-center rounded-nemo border border-line text-sm font-bold"
                style={{ background: result.bg, color: result.fg }}
            >
                가나 Aa
            </span>
            <span className="min-w-0 flex-1 text-[13px]">{result.spec.label}</span>
            <span className="w-24 shrink-0 text-right text-[11px] tabular-nums text-ink-soft">
                {showRatio(result.ratio)}:1 · 기준 {result.spec.need}:1
            </span>
            <Badge size="sm" variant={variant}>
                {label}
            </Badge>
        </div>
    );
}

export default function TokensPage() {
    return (
        <div className="space-y-16">
            <PageHeader
                title="Colors & Tokens"
                description="종이 · 먹 · 선에 중간색(sand · stone · ink-mid)을 더하고, 볼터치와 danger 를 더한 열 개가 팔레트 전부입니다."
            />

            <DocSection
                title="면 — paper · cream · sand"
                description="바탕과 면. 순백이 아니라 살짝 따뜻한 종이색이고, sand 는 사진이 없는 자리와 비활성 칸에 씁니다."
            >
                <SwatchGrid items={SURFACE} />
            </DocSection>

            <DocSection
                title="선 — line · stone"
                description="옅은 구분선은 장식, 도드라진 선과 아이콘에는 stone 을 씁니다."
            >
                <SwatchGrid items={LINES} />
            </DocSection>

            <DocSection
                title="먹 — ink · ink-mid · ink-soft"
                description="구조 · 텍스트 · 채움을 전부 담당하는 세 단계."
            >
                <SwatchGrid items={INK} />
            </DocSection>

            <DocSection
                title="포인트 — cheek · danger"
                description="시스템에 남은 두 유채색. cheek 은 정서적 강조, danger 는 삭제·오류 전용이며 어느 쪽도 위계를 만드는 데 쓰지 않습니다."
            >
                <SwatchGrid items={POINT} />
            </DocSection>

            <DocSection title="텍스트 색">
                <Card padding="none" className="overflow-hidden">
                    {TEXT_TOKENS.map((token, index) => (
                        <div
                            key={token.cls}
                            className={cn(
                                "flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4",
                                index > 0 && "border-line border-t",
                            )}
                        >
                            <span className="w-32 shrink-0">
                                <ClassName>{token.cls}</ClassName>
                            </span>
                            <span className="flex-1 text-sm">{token.sample}</span>
                            <span className="text-ink-soft w-56 shrink-0 text-[11px]">{token.label}</span>
                        </div>
                    ))}
                </Card>
            </DocSection>

            <DocSection
                title="글자 대비"
                description="글자와 바탕이 실제로 맞닿는 짝입니다. 본문 글자는 4.5:1, 큰 글자와 부품의 경계는 3:1 이 기준이고, 색을 고치면 자동 시험이 같은 표로 확인합니다."
            >
                <Card padding="none" className="overflow-hidden">
                    {CONTRAST.map((result, index) => (
                        <ContrastRow key={result.spec.id} result={result} first={index === 0} />
                    ))}
                </Card>
            </DocSection>

            <Divider tone="ink" />

            <DocSection
                title="모서리 — rounded-nemo"
                description="1.25rem 이 기본값이지만, .sticker 와 함께 쓰면 네 귀퉁이가 모두 다른 손그림 모서리로 바뀝니다."
            >
                <ExamplePreview className="gap-8">
                    <div className="space-y-2 text-center">
                        <div className="rounded-nemo bg-paper h-24 w-24" />
                        <p className="text-ink-soft text-[11px]">rounded-nemo</p>
                        <p className="text-ink-soft text-[11px]">1.25rem 대칭</p>
                    </div>
                    <div className="space-y-2 text-center">
                        <div className="sticker rounded-nemo bg-paper h-24 w-24" />
                        <p className="text-ink-soft text-[11px]">sticker rounded-nemo</p>
                        <p className="text-ink-soft text-[11px]">비대칭 손그림</p>
                    </div>
                    <div className="space-y-2 text-center">
                        <div className="sticker bg-paper h-24 w-24 rounded-full" />
                        <p className="text-ink-soft text-[11px]">rounded-full</p>
                        <p className="text-ink-soft text-[11px]">버튼 · 칩</p>
                    </div>
                    <div className="w-24 space-y-2 text-center">
                        {/* .field 는 width:100% 를 강제하므로 폭은 감싼 요소가 정한다 */}
                        <div className="field h-24" />
                        <p className="text-ink-soft text-[11px]">.field</p>
                        <p className="text-ink-soft text-[11px]">입력 전용 모서리</p>
                    </div>
                </ExamplePreview>
            </DocSection>

            <DocSection title=".sticker" description="2px 먹선 테두리, 평면. 그림자를 얹지 않습니다.">
                <ExamplePreview className="gap-6" caption="sticker rounded-nemo bg-paper / bg-ink text-paper">
                    <div className="sticker rounded-nemo bg-paper px-5 py-4 text-sm font-bold">먹선 아웃라인</div>
                    <div className="sticker rounded-nemo bg-ink text-paper px-5 py-4 text-sm font-bold">먹 채움</div>
                    <div className="rounded-nemo border-line bg-paper border px-5 py-4 text-sm font-bold">
                        옅은 헤어라인
                    </div>
                </ExamplePreview>
            </DocSection>

            <DocSection
                title=".sticker-press"
                description="누르면 1px 내려앉고 살짝 옅어집니다. 누를 수 있는 요소에는 예외 없이 붙입니다."
            >
                <ExamplePreview caption="직접 눌러보세요 — 들어올리지 않고 눌립니다">
                    <button
                        type="button"
                        className="sticker sticker-press bg-ink text-paper rounded-full px-4 py-1.5 text-[13px] font-bold"
                    >
                        먹 채움 알약
                    </button>
                    <button
                        type="button"
                        className="sticker sticker-press bg-paper rounded-full px-3.5 py-1.5 text-[13px] font-bold"
                    >
                        아웃라인 칩
                    </button>
                </ExamplePreview>
            </DocSection>

            <DocSection
                title=".paste-grid"
                description="그리드 컨테이너에 붙이면 자식들이 ±0.4~0.7° 로 엇갈려, 손으로 붙인 스크랩북처럼 보입니다."
            >
                <ExamplePreview className="flex-col items-stretch">
                    <div className="paste-grid grid w-full grid-cols-2 gap-3 sm:grid-cols-4">
                        {["첫째", "둘째", "셋째", "넷째"].map((label) => (
                            <div key={label} className="sticker rounded-nemo bg-paper px-3 py-5 text-center text-sm">
                                {label}
                            </div>
                        ))}
                    </div>
                </ExamplePreview>
            </DocSection>

            <DocSection
                title=".scribble"
                description="제목 아래 손그림 낙서 밑줄. inline-block 이라 제목 요소 자체에 붙여야 밑줄 폭이 글자를 따라갑니다."
            >
                <ExamplePreview className="flex-col items-start gap-6" caption="페이지 제목에만 — 한 화면에 하나">
                    <p className="scribble font-display text-2xl">내 물건</p>
                    <p className="scribble font-display text-xl">이번 달 등록</p>
                </ExamplePreview>
            </DocSection>

            <DocSection
                title=".obj-stage · .print-grain"
                description="오브제 아래 타원형 콘택트 섀도와 5% 인쇄 질감. 둘 다 부모가 relative 인 이미지 영역에 얹습니다."
            >
                <ExamplePreview className="gap-6">
                    <div className="sticker rounded-nemo bg-paper w-40 overflow-hidden">
                        <div className="obj-stage bg-cream relative flex aspect-square items-center justify-center overflow-hidden">
                            <NemoFace size={104} />
                            <span aria-hidden="true" className="print-grain" />
                        </div>
                        <div className="border-ink border-t-2 px-2.5 py-1.5">
                            <p className="truncate text-[13px] font-bold">네모 인형</p>
                            <p className="text-ink-soft font-sans text-[11px] tabular-nums">32,000원</p>
                        </div>
                    </div>
                    <Text size="sm" tone="muted" className="max-w-xs">
                        이미지 영역은 언제나 <ClassName>bg-cream</ClassName> 입니다. 사진이 없을 때도 면이 비지 않고,
                        질감이 종이 톤과 붙어 있습니다.
                    </Text>
                </ExamplePreview>
            </DocSection>

            <DocSection title=".checker" description="투명 배경을 드러내는 체커보드. 사진 업로드 미리보기에 씁니다.">
                <ExamplePreview className="gap-6">
                    <div className="checker sticker rounded-nemo flex h-32 w-32 items-center justify-center">
                        <NemoFace size={88} />
                    </div>
                    <Text size="sm" tone="muted" className="max-w-xs">
                        배경을 지운 이미지가 흰 면 위에 놓이면 잘렸는지 알 수 없습니다. 체커보드는 그 판단만을 위해
                        존재합니다.
                    </Text>
                </ExamplePreview>
            </DocSection>

            <DocSection
                title=".wavy-edge"
                description="내비 경계선. 좁은 화면에서는 위쪽 가로 물결, 640px 이상에서는 오른쪽 세로 물결로 바뀝니다."
            >
                <ExamplePreview className="flex-col items-stretch">
                    <div className="wavy-edge bg-paper text-ink-soft px-4 py-6 text-center text-[13px]">
                        직선 보더 대신 손으로 그은 물결선
                    </div>
                </ExamplePreview>
            </DocSection>

            <Divider tone="ink" />

            <DocSection title="Divider" description="그림자가 없는 시스템에서 선이 유일한 구조 장치입니다.">
                <Card padding="md" className="space-y-6">
                    <Divider tone="subtle" />
                    <Divider tone="ink" />
                    <Divider label="또는" />
                    <div className="flex h-12 items-center gap-4">
                        <Text size="sm">왼쪽</Text>
                        <Divider orientation="vertical" />
                        <Text size="sm">오른쪽</Text>
                    </div>
                </Card>
            </DocSection>

            <DocSection
                title="z-index"
                description="이름 붙인 z 토큰은 없습니다. 층이 세 개뿐이라 숫자를 그대로 씁니다."
            >
                <Card variant="sunken" padding="md">
                    <ul className="space-y-1.5">
                        {Z_INDEX.map((layer) => (
                            <li key={layer.value} className="flex items-baseline gap-3">
                                <span className="w-14 shrink-0">
                                    <ClassName>{layer.value}</ClassName>
                                </span>
                                <Text size="sm" tone="muted">
                                    {layer.body}
                                </Text>
                            </li>
                        ))}
                    </ul>
                </Card>
            </DocSection>
        </div>
    );
}

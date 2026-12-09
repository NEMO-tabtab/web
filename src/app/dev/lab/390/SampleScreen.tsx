"use client";

import { Badge, Button, Card, Chip, Icon, InfoRow, Input, Price, ProductCard, StatTile } from "@/components/common";

import { resolveColors, type Palette } from "./palettes";
import { paletteVars } from "./scopeCss";

/**
 * 같은 샘플 화면 — 카드·버튼·칩·입력·목록·금액을 한 장에 모았다.
 * 앱의 공통 부품을 그대로 쓰고, 색만 후보의 것으로 바뀐다(scopeCss.ts).
 * 가운데의 "중간색을 쓰는 자리"는 새 색(중간 면·강한 선·중간 글자)이 쓰일 곳을 보여 준다.
 * 지금 후보에는 그 색이 없어서, 그 자리에 가장 가까운 지금의 색을 대신 쓴다.
 */
export function SampleScreen({ palette }: { palette: Palette }) {
    const colors = resolveColors(palette);
    const id = (name: string) => `${palette.id}-${name}`;

    return (
        <div
            data-pal={palette.id}
            style={paletteVars(palette)}
            className="overflow-hidden rounded-nemo border border-line"
        >
            <div className="space-y-4 p-4" style={{ background: "var(--p-paper)", color: "var(--p-ink)" }}>
                <header className="space-y-1">
                    <div className="flex items-center justify-between gap-3">
                        <h3 className="font-display text-xl">내 물건</h3>
                        <Badge variant="ink" size="sm">
                            12개
                        </Badge>
                    </div>
                    <p className="text-xs text-ink-soft">오늘도 차곡차곡! 보조 설명은 이런 색이에요.</p>
                </header>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="종류">
                    <Chip selected>전체</Chip>
                    <Chip>아크릴</Chip>
                    <Chip>키링</Chip>
                    <Chip>피규어</Chip>
                </div>

                <Input
                    id={id("name")}
                    label="이름"
                    placeholder="예: 우사기 아크릴 키링"
                    hint="뽑은 그대로 적어도 돼요."
                />
                <Input id={id("price")} label="가격" defaultValue="12천원" error="숫자만 적어 주세요." />

                <div className="space-y-2.5">
                    <ProductCard
                        layout="row"
                        href="#"
                        name="우사기 아크릴 키링"
                        price={12000}
                        description="뽑은 곳 · 홍대 가챠샵"
                        badge={
                            <Badge variant="ink" size="sm">
                                가챠
                            </Badge>
                        }
                    />
                    <ProductCard
                        layout="row"
                        href="#"
                        name="치이카와 캡슐 피규어"
                        price={1234567}
                        description="5개 중 2번째"
                        fallbackIcon={<Icon name="box" />}
                        meta={
                            <Badge variant="neutral" size="sm">
                                한정
                            </Badge>
                        }
                    />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <StatTile emphasis label="총 물건" value="59개" />
                    <StatTile label="이번 달" value="+3개" />
                </div>

                <Card variant="sunken" padding="sm" className="space-y-2">
                    <InfoRow label="가장 많이 모은 종류" value="아크릴 키링" />
                    <InfoRow label="모은 금액" value={<Price value={158000} size="sm" />} />
                </Card>

                <div className="space-y-2">
                    <p className="text-xs font-bold">버튼</p>
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm">저장</Button>
                        <Button size="sm" variant="secondary">
                            취소
                        </Button>
                        <Button size="sm" variant="outline">
                            더 보기
                        </Button>
                        <Button size="sm" variant="ghost">
                            건너뛰기
                        </Button>
                        <Button size="sm" variant="danger">
                            삭제
                        </Button>
                        <Button size="sm" disabled>
                            비활성
                        </Button>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">기본</Badge>
                    <Badge variant="ink">강조</Badge>
                    <Badge variant="warning">주의</Badge>
                    <Badge variant="danger">오류</Badge>
                </div>

                {/* 새 중간색이 쓰일 자리 — 지금 후보에서는 가장 가까운 색이 대신 들어간다 */}
                <div className="space-y-2.5 pt-1">
                    <div style={{ borderTop: "2px solid var(--p-stone)" }} />
                    <p className="text-xs font-bold">중간색을 쓰는 자리</p>
                    <div className="flex items-center gap-3">
                        <span
                            aria-hidden="true"
                            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-nemo"
                            style={{ background: "var(--p-sand)", color: "var(--p-stone)" }}
                        >
                            <Icon name="box" className="text-2xl" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-bold">사진이 없는 물건</p>
                            <p className="text-xs" style={{ color: "var(--p-ink-mid)" }}>
                                2026.12.09 등록 · 중간 글자
                            </p>
                            <p className="text-xs text-ink-soft">보조 글자</p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {["한정판", "중복", "선물"].map((tag) => (
                            <span
                                key={tag}
                                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                                style={{ background: "var(--p-sand)", color: "var(--p-ink)" }}
                            >
                                {tag}
                            </span>
                        ))}
                        <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                            style={{ background: "var(--p-sand)", color: "var(--p-ink-soft)" }}
                        >
                            비활성 딱지
                        </span>
                    </div>
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                        {(
                            ["paper", "cream", "sand", "line", "stone", "inkSoft", "inkMid", "ink", "danger"] as const
                        ).map((token) => (
                            <span
                                key={token}
                                className="h-6 min-w-0 flex-1 rounded-sm"
                                style={{ background: colors[token], border: "1px solid var(--p-stone)" }}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

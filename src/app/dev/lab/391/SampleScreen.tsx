"use client";

import { Badge, Button, Card, Chip, Icon, InfoRow, Input, Price, ProductCard, StatTile } from "@/components/common";

import type { RoundMode } from "./modes";

/**
 * 같은 샘플 화면 — 카드·버튼·칩·입력·목록·금액을 한 장에 모았다.
 * 앱의 공통 부품을 그대로 쓰고, 모서리만 후보의 것으로 바뀐다(modes.ts).
 */
export function SampleScreen({ mode }: { mode: RoundMode }) {
    const id = (name: string) => `${mode}-${name}`;

    return (
        <div data-round={mode} className="overflow-hidden rounded-nemo border border-line">
            <div className="space-y-4 bg-paper p-4">
                <header className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-xl">내 물건</h3>
                    <Badge variant="ink" size="sm">
                        12개
                    </Badge>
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
                        price={9800}
                        description="5개 중 2번째"
                        meta={
                            <Badge variant="neutral" size="sm">
                                한정
                            </Badge>
                        }
                    />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <ProductCard href="#" name="하치와레 키링" price={8000} fallbackIcon={<Icon name="box" />} />
                    <ProductCard href="#" name="모모 스티커" price={3500} fallbackIcon={<Icon name="box" />} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <StatTile emphasis label="총 물건" value="59개" />
                    <StatTile label="이번 달" value="+3개" />
                </div>

                <Card variant="sunken" padding="sm" className="space-y-2">
                    <InfoRow label="가장 많이 모은 종류" value="아크릴 키링" />
                    <InfoRow label="모은 금액" value={<Price value={158000} size="sm" />} />
                </Card>

                <Card padding="sm" className="space-y-3">
                    <p className="text-sm font-bold">삭제할까요?</p>
                    <p className="text-xs text-ink-soft">삭제한 물건은 목록에서 사라져요.</p>
                    <div className="flex gap-2">
                        <Button size="sm" variant="danger">
                            삭제
                        </Button>
                        <Button size="sm" variant="secondary">
                            취소
                        </Button>
                    </div>
                </Card>

                <div className="space-y-2">
                    <p className="text-xs font-bold">버튼 모양</p>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm">저장</Button>
                        <Button size="sm" variant="secondary">
                            취소
                        </Button>
                        <Button size="sm" variant="outline">
                            더 보기
                        </Button>
                        <Button size="sm" shape="pill" variant="secondary">
                            알약 버튼
                        </Button>
                        <Button
                            size="sm"
                            shape="circle"
                            variant="secondary"
                            aria-label="추가"
                            leftIcon={<Icon name="plus" />}
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="neutral">기본</Badge>
                    <Badge variant="ink">강조</Badge>
                    <Badge variant="warning">주의</Badge>
                    <Badge variant="danger">오류</Badge>
                </div>
            </div>
        </div>
    );
}

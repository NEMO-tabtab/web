"use client";

import { Badge, Button, Card, Icon, InfoRow, Price, ProductCard, StatTile } from "@/components/common";
import BottomNavigation from "@/components/common/BottomNavigation";
import { NemoFace } from "@/components/NemoFace";
import { NemoLogo } from "@/components/NemoLogo";

/**
 * 홈 화면의 조각을 그대로 옮긴 예시 — 자산 금액, 작은 회색 글자, 설명 문장, 버튼, 하단 메뉴.
 * 글꼴은 감싼 FontScope 가 정한다. 눌러도 아무 데도 가지 않는다.
 */
export function SampleScreen() {
    return (
        <div className="pointer-events-none space-y-3 bg-paper p-3">
            <header className="flex items-center gap-2.5">
                <NemoLogo size={38} />
                <p className="font-display text-2xl leading-none">NEMO</p>
                <Badge className="bg-paper">오늘도 차곡차곡!</Badge>
            </header>

            <section className="sticker relative flex items-center gap-3 rounded-nemo bg-paper px-4 py-4">
                <span className="absolute right-2 top-1.5 inline-flex h-8 items-center gap-0.5 px-2 text-xs font-bold text-ink-soft">
                    분석
                    <Icon name="chevron-right" className="text-base" />
                </span>
                <span className="shrink-0 leading-none">
                    <NemoFace size={72} />
                </span>
                <div className="min-w-0 flex-1">
                    <p className="pr-12 font-display text-[17px] leading-snug">지금까지 기록한 내 자산</p>
                    <Price value={1284500} size="lg" className="mt-0.5" />
                    <span className="sticker mt-2 block w-fit rounded-full bg-ink px-4 py-1.5 text-[13px] font-bold text-paper">
                        + 물건 등록
                    </span>
                </div>
            </section>

            <section className="grid grid-cols-3 gap-2.5">
                <StatTile label="등록한 물건" value="59개" />
                <StatTile label="보관 장소" value="4곳" />
                <StatTile label="카테고리" value="7종" />
            </section>

            <p className="flex items-end justify-between px-1">
                <span className="font-display text-lg">최근 등록</span>
                <span className="text-[12px] font-bold text-ink-soft">전체 보기 →</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
                <ProductCard
                    href="#"
                    name="우사기 아크릴 키링"
                    price={12000}
                    description="홍대 가챠샵에서 뽑았어요"
                    meta={<Badge size="sm">책장 위 상자</Badge>}
                />
                <ProductCard
                    href="#"
                    name="치이카와 캡슐 피규어"
                    price={9800}
                    description="5종 가운데 두 번째"
                    meta={<Badge size="sm">피규어</Badge>}
                />
            </div>
            <ProductCard
                layout="row"
                href="#"
                name="하치와레 봉제 인형 (작은 것)"
                price={18500}
                description="선물 받음 · 2026년 11월 28일"
                meta={<Badge size="sm">침대 옆</Badge>}
            />

            <Card variant="sunken" padding="sm" className="space-y-1.5">
                <InfoRow label="아크릴 키링 24개" value={<Price value={111000} size="sm" />} />
                <InfoRow label="캡슐 피규어 19개" value={<Price value={189800} size="sm" />} />
                <InfoRow label="봉제 인형 16개" value={<Price value={983700} size="sm" />} />
            </Card>

            <Card padding="sm" className="space-y-2.5">
                <p className="text-sm font-bold">이 물건을 삭제할까요?</p>
                <p className="text-xs leading-relaxed text-ink-soft">
                    삭제하면 사진과 메모가 이 기기에서 함께 지워져요. 한 번 지운 기록은 되돌릴 수 없으니 한 번 더 확인해
                    주세요.
                </p>
                <div className="flex gap-2">
                    <Button size="sm" variant="danger">
                        삭제
                    </Button>
                    <Button size="sm" variant="secondary">
                        취소
                    </Button>
                    <Button size="sm">저장하기</Button>
                </div>
            </Card>

            <BottomNavigation preview />
        </div>
    );
}

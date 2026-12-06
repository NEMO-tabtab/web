import { Badge, Icon, IconTile, Price, Text } from "@/components/common";
import { cn } from "@/lib/cn";

import type { PictureMix, ShopMachine, ShopSeries } from "./sample";
import { sampleShop } from "./sample";
import { StickerFace, type SlotLook } from "./VariantTile";

/** 시리즈의 대표 — 내가 가진 종류 중 첫째. 하나도 없으면 첫 종류(캐릭터 시안) */
function coverOf(series: ShopSeries) {
    return series.variants.find((variant) => variant.owned) ?? series.variants[0];
}

const ownedCount = (series: ShopSeries) => series.variants.filter((variant) => variant.owned).length;

/** 지금 앱의 기기 목록 한 줄 흉내(MachineList). 글자뿐이다 */
function CurrentRow({ machine }: { machine: ShopMachine }) {
    const names = [...new Set(machine.tiers.map((tier) => tier.name))].join(" · ");
    return (
        <div className="sticker flex w-full items-center gap-3 rounded-nemo bg-paper px-3 py-2.5 text-left">
            <IconTile size="sm" shape="circle" aria-hidden="true">
                <span className="font-sans text-sm font-bold tabular-nums">{machine.number}</span>
            </IconTile>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold">{names}</span>
                <span className="mt-0.5 block text-[11px] tabular-nums text-ink-soft">{machine.tiers.length}단</span>
            </span>
            <Icon name="chevron-right" className="shrink-0 text-lg text-ink-soft" />
        </div>
    );
}

/** 제안 A — 같은 한 줄에 단마다 시리즈 대표 스티커를 띠로 놓는다 */
function StripRow({ machine, look }: { machine: ShopMachine; look: SlotLook }) {
    return (
        <div className="sticker flex w-full items-center gap-3 rounded-nemo bg-paper px-3 py-2.5 text-left">
            <IconTile size="sm" shape="circle" aria-hidden="true">
                <span className="font-sans text-sm font-bold tabular-nums">{machine.number}</span>
            </IconTile>
            <span className="min-w-0 flex-1">
                <span className="flex gap-1.5">
                    {machine.tiers.map((tier) => {
                        const cover = coverOf(tier);
                        return (
                            <span key={tier.id} className="w-10 shrink-0">
                                <StickerFace variant={cover} look={look} faded={!cover.owned} />
                            </span>
                        );
                    })}
                </span>
                <span className="mt-1 block truncate text-[11px] text-ink-soft">
                    {machine.tiers.map((tier) => tier.name).join(" · ")}
                </span>
            </span>
            <Icon name="chevron-right" className="shrink-0 text-lg text-ink-soft" />
        </div>
    );
}

/** 제안 B — 기기를 열면 시리즈마다 종류별 스티커가 나온다. 가진 것은 내 스티커, 아직 없는 것은 옅은 시안 */
function DetailDialog({ machine, look }: { machine: ShopMachine; look: SlotLook }) {
    return (
        <div className="sticker rounded-nemo bg-paper p-4">
            <p className="font-display text-lg">{machine.number}번 가챠 기기</p>
            <p className="text-[13px] text-ink-soft">{machine.tiers.length}단 · 위에서부터 보여 드려요</p>
            <ol className="mt-3 divide-y divide-line">
                {machine.tiers.map((tier, index) => (
                    <li key={tier.id} className="flex items-start gap-3 py-3">
                        <span className="w-9 shrink-0 pt-0.5 text-[13px] font-bold tabular-nums text-ink-soft">
                            {machine.tiers.length - index}단
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-3">
                                <p className="break-keep text-sm font-bold">{tier.name}</p>
                                <Price value={tier.price} size="sm" className="shrink-0" />
                            </div>
                            <p className="mt-0.5 font-sans text-[12px] font-bold tabular-nums text-ink-soft">
                                {tier.variants.length}종 중 {ownedCount(tier)}종
                            </p>
                            <ul className="mt-2 grid grid-cols-5 gap-1.5">
                                {tier.variants.map((variant) => (
                                    <li key={variant.key}>
                                        <StickerFace variant={variant} look={look} faded={!variant.owned} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </li>
                ))}
            </ol>
        </div>
    );
}

/**
 * 가게의 가챠 리스트(내부 지도 아래의 기기 목록과 기기 상세)에 스티커를 쓰는 방법 비교(#285).
 * 지금은 글자뿐이다. 제안 두 가지를 같은 예시 가게로 나란히 놓는다.
 */
export function ShopListPreview({ mix, look }: { mix: PictureMix; look: SlotLook }) {
    const machines = sampleShop(mix);
    return (
        <div className="space-y-6">
            <div className="space-y-2">
                <Badge variant="neutral">지금</Badge>
                <ul className="space-y-2">
                    {machines.map((machine) => (
                        <li key={machine.number}>
                            <CurrentRow machine={machine} />
                        </li>
                    ))}
                </ul>
                <Text size="xs" tone="muted">
                    기기마다 글자뿐이라 무엇이 들어 있는지 눌러 열어야 알 수 있어요.
                </Text>
            </div>

            <div className="space-y-2">
                <Badge variant="ink">제안 A · 줄에 대표 스티커</Badge>
                <ul className="space-y-2">
                    {machines.map((machine) => (
                        <li key={machine.number}>
                            <StripRow machine={machine} look={look} />
                        </li>
                    ))}
                </ul>
                <Text size="xs" tone="muted">
                    단마다 시리즈의 대표 스티커를 놓아요. 내가 가진 종류가 있으면 그것을, 없으면 옅은 캐릭터 시안을 보여
                    줘요.
                </Text>
            </div>

            <div className="space-y-2">
                <Badge variant="ink">제안 B · 열면 종류별 스티커</Badge>
                <DetailDialog machine={machines[0]} look={look} />
                <Text size="xs" tone="muted">
                    시리즈의 모든 종류가 칸으로 나와요. 가진 것은 내 스티커, 아직 없는 것은 옅은 시안이에요. ‘6종 중
                    4종’처럼 상태만 적고, 더 모으라는 문구는 붙이지 않아요.
                </Text>
            </div>

            <div className={cn("rounded-nemo border border-line bg-cream p-3")}>
                <p className="text-[13px] font-bold">검토한 결과: A와 B를 함께 쓰는 것을 추천해요</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12px] text-ink-soft">
                    <li className="break-keep">A는 목록을 훑을 때 무엇이 있는지 바로 보여 줘요.</li>
                    <li className="break-keep">B는 기기를 열었을 때 ‘내 도감이 어디까지 왔는지’까지 보여 줘요.</li>
                    <li className="break-keep">
                        기기 정면 그림에 스티커를 얹는 방법도 봤는데, 칸 위치를 맞추는 일이 크고 좁은 화면에서 스티커가
                        너무 작아져 뺐어요.
                    </li>
                </ul>
            </div>
        </div>
    );
}

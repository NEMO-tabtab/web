"use client";

import Link from "next/link";

import { Icon, IconTile, type IconName } from "@/components/common";
import { Modal } from "@/components/common/Modal";
import { cn } from "@/lib/cn";

/**
 * 물건 등록 퀵 메뉴 — 하단 메뉴 가운데 '등록' 칸을 누르면 열리는 창(#393).
 * 예전에는 화면 위에 떠 있는 바코드·등록 버튼이었다. 등록하는 길 세 가지를 한곳에 모아 보여 준다.
 * 길이 가는 화면은 모두 하단 메뉴를 숨기는 몰입 화면이다(src/lib/navTabs.ts).
 */
const WAYS = [
    {
        href: "/product/quick",
        title: "빠른 등록",
        hint: "사진만 찍어 여러 개를 한 번에 기록해요.",
        icon: "camera",
        primary: true,
    },
    {
        href: "/product/add",
        title: "자세히 등록",
        hint: "이름·가격·보관 장소까지 하나씩 적어요.",
        icon: "pencil",
        primary: false,
    },
    {
        href: "/barcode",
        title: "바코드로 등록",
        hint: "바코드를 찍어서 제품 이름을 찾아요.",
        icon: "barcode",
        primary: false,
    },
] as const satisfies readonly { href: string; title: string; hint: string; icon: IconName; primary: boolean }[];

export interface RegisterQuickMenuProps {
    open: boolean;
    onClose: () => void;
    /** 길을 골라 다른 화면으로 갈 때. 창은 닫는다 — 되돌아왔을 때 열려 있지 않게 */
    onNavigate: () => void;
}

export function RegisterQuickMenu({ open, onClose, onNavigate }: RegisterQuickMenuProps) {
    return (
        <Modal open={open} onClose={onClose} title="물건을 어떻게 등록할까요?">
            <ul className="space-y-2.5">
                {WAYS.map((way) => (
                    <li key={way.href}>
                        <Link
                            href={way.href}
                            onClick={onNavigate}
                            className={cn(
                                "sticker sticker-press flex items-center gap-3 rounded-nemo px-3.5 py-3",
                                "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink",
                                // 가장 자주 쓰는 길 하나만 먹 채움 — 이 창의 강조 1단계
                                way.primary ? "bg-ink text-paper" : "bg-paper text-ink",
                            )}
                        >
                            <IconTile tone={way.primary ? "default" : "muted"} size="md" shape="circle">
                                <Icon name={way.icon} />
                            </IconTile>
                            <span className="min-w-0 flex-1">
                                <span className="block break-keep text-sm font-bold">{way.title}</span>
                                <span
                                    className={cn(
                                        "block break-keep text-xs",
                                        way.primary ? "text-paper/80" : "text-ink-soft",
                                    )}
                                >
                                    {way.hint}
                                </span>
                            </span>
                            <Icon name="chevron-right" className={cn("text-lg", !way.primary && "text-ink-soft")} />
                        </Link>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}

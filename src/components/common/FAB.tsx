import React from "react";
import Link from "next/link";

import { cn } from "@/lib/cn";

export const fabVariants = {
    /** 강조 단계 2 — 먹선 아웃라인 */
    solid: "sticker bg-paper text-ink",
    /** 강조 단계 1 — 먹 채움 */
    ink: "sticker bg-ink text-paper",
} as const;

export type FabVariant = keyof typeof fabVariants | "gradient";

export const fabSizes = {
    md: "h-12 w-12 text-lg",
    lg: "h-14 w-14 text-xl",
} as const;

/** 글자가 붙은 알약 모양의 높이·좌우 여백. 둥근 버튼의 치수(fabSizes)와 같은 이름을 쓴다 */
export const fabLabeledSizes = {
    md: "h-10 gap-1.5 px-3.5 text-[13px]",
    lg: "h-12 gap-2 px-4 text-[13px]",
} as const;

interface FABBaseProps {
    icon: React.ReactNode;
    /**
     * 아이콘 옆에 보일 글자. 주면 둥근 버튼 대신 아이콘과 글자가 함께 있는 알약이 된다(#347).
     * 아이콘만으로는 무엇을 하는 버튼인지 알기 어려울 때 쓴다. 이름표(`aria-label`)는 글자를 포함해서 달아 둔다.
     */
    label?: string;
    /** `gradient` 는 @deprecated — `ink` 로 렌더링됩니다. */
    variant?: FabVariant;
    size?: keyof typeof fabSizes;
    className?: string;
    "aria-label"?: string;
    title?: string;
}

export type FABProps = FABBaseProps &
    (
        | ({ href: string } & Omit<React.ComponentPropsWithoutRef<typeof Link>, "href" | "className" | "children">)
        | ({ href?: undefined } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className">)
    );

// TODO(design-system): 페이지 마이그레이션 완료 후 deprecated 별칭 제거
const resolveVariant = (variant: FabVariant) => (variant === "gradient" ? "ink" : variant);

/** 떠 있는 동그란 먹선 버튼. 그림자 대신 눌림(sticker-press)으로 반응을 준다. `label`을 주면 글자가 붙은 알약이 된다. */
export function FAB({ icon, label, variant = "solid", size = "lg", href, className, ...props }: FABProps) {
    const classes = cn(
        "sticker-press inline-flex shrink-0 items-center justify-center rounded-full",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
        label ? cn(fabLabeledSizes[size], "font-bold") : fabSizes[size],
        fabVariants[resolveVariant(variant)],
        className,
    );
    const content = (
        <>
            {icon}
            {label && <span>{label}</span>}
        </>
    );

    if (href) {
        return (
            <Link
                {...(props as Omit<React.ComponentPropsWithoutRef<typeof Link>, "href">)}
                href={href}
                className={classes}
            >
                {content}
            </Link>
        );
    }

    return (
        <button type="button" className={classes} {...(props as React.ButtonHTMLAttributes<HTMLButtonElement>)}>
            {content}
        </button>
    );
}

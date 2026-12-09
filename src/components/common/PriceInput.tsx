"use client";

import React, { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { PRICE_TOO_LONG, editPrice, priceDigits, priceDisplay } from "@/lib/priceInput";

import { Input, type InputProps } from "./Input";

export interface PriceInputProps
    extends Omit<InputProps, "value" | "defaultValue" | "onChange" | "type" | "inputMode" | "maxLength"> {
    /** 저장하는 값 — 숫자만 든 글자("12000"). 비어 있으면 "" */
    value: string;
    /** 값이 바뀔 때마다 부른다. 칸에 보이는 쉼표는 빠진, 숫자만 든 글자를 준다 */
    onValueChange: (digits: string) => void;
}

/** 안내가 사라지기까지(ms) */
const NOTICE_MS = 3_000;

/**
 * 가격 입력 칸 — 쓰는 동안 3자리마다 쉼표가 저절로 들어간다(#397). 금액 입력은 모두 이 칸을 쓴다.
 *
 * 칸에 보이는 글자("12,000")와 저장하는 값("12000")이 다르다. 쉼표를 지워도, 붙여 넣어도, 가운데를 고쳐도 커서가 튀지 않고,
 * 9자리(10억 미만)를 넘기는 입력은 받지 않고 짧게 알린다. 숫자 글꼴은 금액 표시(`Price`)와 같게 `font-sans tabular-nums` 다.
 */
export const PriceInput = React.forwardRef<HTMLInputElement, PriceInputProps>(function PriceInput(
    { value, onValueChange, className, hint, ...props },
    ref,
) {
    const [notice, setNotice] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(
        () => () => {
            if (timer.current) clearTimeout(timer.current);
        },
        [],
    );

    const showNotice = (message: string | null) => {
        if (timer.current) clearTimeout(timer.current);
        setNotice(message);
        if (message) timer.current = setTimeout(() => setNotice(null), NOTICE_MS);
    };

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const input = event.target;
        const edit = editPrice(input.value, input.selectionStart ?? input.value.length, value);

        // 칸의 글자와 커서를 지금 바로 맞춘다. 값이 같아 다시 그려지지 않는 경우(숫자 아닌 글자, 9자리 초과)에도
        // 눌러 본 글자가 남지 않고, 다시 그릴 때 React 가 칸의 글자를 건드려 커서가 끝으로 튀는 일도 없다
        input.value = edit.display;
        input.setSelectionRange(edit.caret, edit.caret);

        showNotice(edit.rejected ? PRICE_TOO_LONG : null);
        if (edit.digits !== priceDigits(value)) onValueChange(edit.digits);
    };

    return (
        <div className="min-w-0">
            <Input
                ref={ref}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                // 숫자는 손글씨를 피한다 — 금액 표시(Price)와 같은 규칙
                className={cn("font-sans tabular-nums", className)}
                value={priceDisplay(value)}
                onChange={handleChange}
                hint={notice ?? hint}
                {...props}
            />
            {/* 화면 낭독기에 알린다. 눈에 보이는 안내는 칸 아래의 보조 글자다 */}
            <span role="status" className="sr-only">
                {notice}
            </span>
        </div>
    );
});

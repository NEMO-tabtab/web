import React from "react";

/**
 * 글자만 있는 내용인가. 아이콘이나 다른 부품이 섞여 있으면 아니다.
 * 칩·배지처럼 한 줄이어야 하는 부품이, 글자만 받았을 때 말줄임표로 줄일 수 있는지 가른다(#532).
 */
export function isPlainText(children: React.ReactNode): boolean {
    const parts = React.Children.toArray(children);
    return parts.length > 0 && parts.every((part) => typeof part === "string" || typeof part === "number");
}

/**
 * 한 줄에 가두는 내용. 글자만 있으면 자리가 모자랄 때 말줄임표로 줄인다 — 부품 쪽에는 `max-w-full`이 있어야 줄어든다.
 * 아이콘 등이 섞인 내용은 그대로 둔다(줄바꿈만 부품의 `whitespace-nowrap`이 막는다).
 */
export function oneLine(children: React.ReactNode): React.ReactNode {
    // 테스트(vitest)가 JSX를 읽지 않아 createElement로 쓴다
    return isPlainText(children) ? React.createElement("span", { className: "min-w-0 truncate" }, children) : children;
}

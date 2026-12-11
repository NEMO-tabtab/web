import React from "react";

import { splitDigits } from "./digitParts";

export interface DigitsProps extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
    /** 그릴 글자. 0~9 는 한 자리씩 같은 폭의 칸에 넣고, 쉼표·소수점·단위 글자는 그대로 둔다 */
    children: string | number;
}

/**
 * 숫자를 자릿수 칸에 맞춰 그린다(#389).
 *
 * 본문 글꼴(나눔스퀘어라운드)은 0~9의 폭이 모두 같아 그냥 써도 세로로 쌓은 금액의 줄이 맞는다. 제목 글꼴(개구체)은
 * 폭이 제각각이고(1은 0의 70%쯤) 폭을 맞추는 기능(`tabular-nums`)도 없어서, 제목 안에서는 숫자를 한 자리씩
 * 같은 폭의 칸(`.font-display .digit`, globals.css)에 넣는다(#464). 어느 글꼴 아래 놓여도 줄이 맞도록 금액·수량은
 * 이 부품으로 그리고, 문장 속 숫자("12개 더 있어요")에는 쓰지 않는다 — 제목 안에서는 칸이 숫자 사이를 벌린다.
 *
 * 화면 읽기 프로그램에는 칸으로 나눈 글자를 숨기고 같은 글자를 한 번에 읽어 준다 — 숫자가 한 자리씩 끊겨 읽히지 않게 한다.
 */
export function Digits({ children, ...props }: DigitsProps) {
    const text = String(children);
    const parts = splitDigits(text);

    // 숫자가 없으면 나눌 것이 없다 — 같은 글자를 두 번 두지 않는다
    if (!parts) return <span {...props}>{text}</span>;

    return (
        <span {...props}>
            <span className="sr-only">{text}</span>
            <span aria-hidden="true">
                {parts.map((part, index) =>
                    part.cell ? (
                        <span key={index} className="digit">
                            {part.text}
                        </span>
                    ) : (
                        part.text
                    ),
                )}
            </span>
        </span>
    );
}

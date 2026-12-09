import { Gaegu, Gamja_Flower, Patrick_Hand, Poor_Story } from "next/font/google";

/*
 * 시험에만 쓰는 글꼴(#389). 이 화면에서만 내려받고, 앱의 다른 화면에는 붙지 않는다.
 *
 * 앱(layout.tsx)은 Gaegu 의 영문·숫자 조각(latin)만 받는다. 그래서 숫자와 영문은 손글씨로 보이지만 한글은
 * 기기 기본 글꼴로 그려진다. 여기서는 한글 조각까지 받아("한글까지 손글씨로" 통일했을 때의 모습과 받는 양을 보려고)
 * 글자가 쓰일 때만 필요한 조각을 내려받게 한다(preload 를 끈다).
 */
export const gaeguFull = Gaegu({
    weight: ["400", "700"],
    display: "swap",
    preload: false,
    variable: "--lab-gaegu",
});

/* 아래 셋은 "숫자만 다른 손글씨" 후보다. 영문·숫자 조각만 받고, 한글은 위의 개구로 이어 그린다 */
export const gamja = Gamja_Flower({
    weight: "400",
    subsets: ["latin"],
    display: "swap",
    variable: "--lab-gamja",
});

export const poorStory = Poor_Story({
    weight: "400",
    subsets: ["latin"],
    display: "swap",
    variable: "--lab-poor",
});

export const patrickHand = Patrick_Hand({
    weight: "400",
    subsets: ["latin"],
    display: "swap",
    variable: "--lab-patrick",
});

/** 네 글꼴의 변수 클래스를 한꺼번에 — 시험 화면의 맨 바깥에 붙인다 */
export const LAB_FONT_VARIABLES = [gaeguFull, gamja, poorStory, patrickHand].map((font) => font.variable).join(" ");

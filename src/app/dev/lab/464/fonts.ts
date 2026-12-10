import { Gowun_Dodum } from "next/font/google";

/*
 * 후보 글꼴. 모두 SIL Open Font License 1.1 이라 웹에 담아 쓸 수 있다.
 * 이 파일의 글꼴은 시험 화면에서만 받는다 — 앱의 다른 화면은 지금처럼 개구만 받는다.
 * 앱에 붙일 때는 밖의 주소(네이버·jsDelivr)에서 받지 말고 앱에 담아야 오프라인에서도 쓸 수 있다.
 */

/** 고운돋움 — 빌드할 때 앱에 담긴다. 미리 받기를 끄면 화면에 쓰인 글자의 조각만 받는다 */
const gowunDodum = Gowun_Dodum({ weight: "400", display: "swap", preload: false });

/** 나눔스퀘어라운드 — 네이버가 배포하는 파일을 그대로 쓴다. 보통(R)과 굵게(B) 두 벌만 */
const NANUM_ROUND = "https://hangeul.pstatic.net/hangeul_static/webfont/NanumSquareRound";

/** Pretendard — 만든 곳이 안내하는 jsDelivr 주소. 글자 범위로 잘려 있어 쓰인 조각만 받는다 */
const PRETENDARD_CSS =
    "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css";

export const FAMILIES = {
    round: '"Lab464Round"',
    gowun: gowunDodum.style.fontFamily,
    pretendard: '"Pretendard Variable"',
} as const;

/** 시험 화면 안에서만 글꼴을 바꾸는 규칙 */
export const LAB_CSS = `
@import url("${PRETENDARD_CSS}");
@font-face {
    font-family: "Lab464Round";
    font-weight: 400;
    font-display: swap;
    src: url("${NANUM_ROUND}/NanumSquareRoundR.woff2") format("woff2");
}
@font-face {
    font-family: "Lab464Round";
    font-weight: 700;
    font-display: swap;
    src: url("${NANUM_ROUND}/NanumSquareRoundB.woff2") format("woff2");
}
/* 섞기에서 제목에 쓸 개구를 이름으로 붙잡아 둔다(아래에서 --font-hand 를 덮어쓰므로) */
.lab464 { --lab464-gaegu: var(--font-hand); }
.lab464 [data-lab-font="mix"] .font-display { font-family: var(--lab464-gaegu), sans-serif; }
/* 후보 글꼴의 숫자는 지금 자릿수 칸(0.52em)보다 넓다(0.55~0.66em). 대신 폭이 같은 숫자 모양이 있어 칸 없이 줄이 맞는다 */
.lab464 [data-lab-font]:not([data-lab-font="now"]) .digit { width: auto; font-variant-numeric: tabular-nums; }
/* 섞기의 제목 속 숫자는 개구라서 지금 칸을 그대로 쓴다 */
.lab464 [data-lab-font="mix"] .font-display .digit { width: 0.52em; }
`;

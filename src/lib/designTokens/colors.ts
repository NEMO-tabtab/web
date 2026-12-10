/*
 * 디자인 토큰의 색 값(#390). 같은 값이 세 곳에 적혀 있고 세 곳이 어긋나면 tokens.test.ts 가 실패한다(디자인 규칙 U2).
 *   - tailwind.config.ts 의 colors   → 유틸리티 이름(bg-paper, text-ink-soft …)
 *   - src/app/globals.css 의 :root   → 손그림 장치(.sticker · .field · body)가 읽는 변수
 *   - 이 파일                        → 캔버스·SVG·이미지처럼 Tailwind 클래스를 쓸 수 없는 코드
 * 색을 고칠 때는 세 곳을 같은 PR에서 같은 값으로 고친다. 캐릭터 그림의 색은 토큰이 아니다(src/lib/nemo/geometry.ts).
 *
 * 볼터치(cheek)는 앱 색(src/lib/tint)이 실행 중에 갈아 끼우는 값이라 여기에는 꺼져 있을 때의 값만 적는다.
 */

/**
 * 열 개의 색. 종이(paper)부터 먹(ink)까지 밝은 순서로 적었다.
 *   - paper  바탕·카드·입력 칸
 *   - cream  옅은 면(이미지 영역, 가라앉은 면)
 *   - sand   중간 면 — 꺼진 칩, 사진 없는 자리, 비활성 칸
 *   - line   옅은 구분선(장식)
 *   - stone  강한 선 — 도드라진 구분선, 사진 없는 자리의 아이콘
 *   - inkSoft 보조 글자
 *   - inkMid  중간 글자 — 부제목, 날짜 같은 보조 정보
 *   - ink    먹선·채움 버튼·본문 글자
 *   - cheek  볼터치 — 정서적 강조에만
 *   - danger 삭제·오류에만
 */
export const COLOR_TOKENS = {
    paper: "#fbf9f5",
    cream: "#f2eee6",
    sand: "#e5dfd3",
    line: "#dcd6ca",
    stone: "#8f887b",
    inkSoft: "#67625b",
    inkMid: "#4a453e",
    ink: "#2a2723",
    cheek: "#f0c1b2",
    danger: "#b9443d",
} as const;

export type ColorToken = keyof typeof COLOR_TOKENS;

export const COLOR_TOKEN_NAMES = Object.keys(COLOR_TOKENS) as ColorToken[];

/** Tailwind 와 CSS 변수에서 부르는 이름 — `bg-ink-soft`, `--color-ink-soft` */
export const cssName = (token: ColorToken): string => token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

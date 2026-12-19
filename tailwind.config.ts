import type { Config } from "tailwindcss";

/* 네모(NEMO) 브랜드 토큰 — 손그림 흑백 라인아트.
 *
 * 값의 출처는 두 군데다:
 *   - 이 파일       → 유틸리티 이름을 만든다 (bg-paper, text-ink-soft, rounded-nemo …)
 *   - globals.css 의 :root → raw CSS 규칙(.sticker · .field · body)이 참조할 변수
 * v4 의 @theme 는 이 둘을 한 번에 했지만 v3 에는 그런 장치가 없다.
 * 색을 고칠 때는 반드시 양쪽을 같이 고칠 것. 단, cheek 은 globals.css 의 변수만 원본이다(아래 주석).
 * 캔버스·SVG 처럼 클래스를 못 쓰는 코드는 src/lib/designTokens/colors.ts 의 값을 쓴다 — 세 곳이 같아야 하고,
 * 어긋나면 src/lib/designTokens/tokens.test.ts 가 실패한다. */
const config: Config = {
    content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
    theme: {
        extend: {
            colors: {
                /** 바탕·카드·입력 칸 — 살짝 따뜻한 종이색 */
                paper: "#fbf9f5",
                /** 패널 — 이미지 영역·옅은 면 */
                cream: "#f2eee6",
                /** 중간 면 — 꺼진 칩·사진 없는 자리·비활성 칸 */
                sand: "#e5dfd3",
                ink: {
                    /** 먹선·채움 버튼 */
                    DEFAULT: "#2a2723",
                    /** 중간 글자 — 부제목·날짜 같은 보조 정보 */
                    mid: "#4a453e",
                    /** 보조 텍스트 */
                    soft: "#67625b",
                },
                /** 옅은 구분선 */
                line: "#dcd6ca",
                /** 강한 선 — 도드라진 구분선·사진 없는 자리의 아이콘 */
                stone: "#8f887b",
                /** 볼터치 — 유일한 포인트 컬러. 기본 #f0c1b2.
                 * 앱 색(src/lib/tint)이 실행 중에 캐릭터 색으로 갈아 끼우므로 값은 globals.css 의 변수 한 곳에만 둔다.
                 * 채널만 담은 변수라 `bg-cheek/60` 같은 투명도도 그대로 붙는다. */
                cheek: "rgb(var(--color-cheek) / <alpha-value>)",
                /** 삭제·오류 */
                danger: "#b9443d",
            },
            fontFamily: {
                /** 손그림 개구체 — 제목. 굵기와 자간은 globals.css 의 `.font-display` 가 맞춘다 */
                display: ["var(--font-hand)", '"Apple SD Gothic Neo"', '"Malgun Gothic"', "sans-serif"],
                /** 나눔스퀘어라운드 — 그 밖의 모든 글자(#464). 파일은 public/fonts, 규칙은 globals.css 의 @font-face */
                sans: ['"NanumSquareRound"', '"Apple SD Gothic Neo"', '"Malgun Gothic"', "sans-serif"],
            },
            /* 글자 크기 단계(#98, 디자인 규칙 U3). 임의 크기(`text-[13px]`)는 쓰지 않는다 — src/lib/designTokens/typeScale.test.ts 가 막는다.
             * 12px보다 작은 글자는 없다. 입력 칸의 글자는 16px(`.field`) — 아이폰에서 칸을 누를 때 화면이 확대되지 않는 크기다.
             * 그 위 단계(base 16 · lg 18 · xl 20 · 2xl 24 …)는 Tailwind 기본값을 그대로 쓴다. */
            fontSize: {
                /** 표시 — 배지, 개수, 시각, 하단 메뉴의 이름 */
                xs: ["12px", { lineHeight: "16px" }],
                /** 보조 — 설명, 날짜, 보조 정보 */
                sub: ["13px", { lineHeight: "18px" }],
                /** 본문 — 이름, 값, 라벨, 칩, 탭 */
                sm: ["15px", { lineHeight: "22px" }],
            },
            borderRadius: {
                /** 손으로 그린 사각형. 비대칭 모서리는 globals.css 의 `.sticker.rounded-nemo` 가 덮어쓴다. */
                nemo: "1.25rem",
            },
            /* v3 기본 outline 폭은 0·1·2·4·8 뿐이라 `outline-3` 이 없다.
             * 시스템 포커스 링은 3px 이고(globals.css 의 `.field:focus-visible` 과 같은 값)
             * Button · Chip · ProductForm 이 이미 그 이름을 쓰므로 토큰으로 추가한다. */
            outlineWidth: {
                3: "3px",
            },
        },
    },
    plugins: [],
};

export default config;

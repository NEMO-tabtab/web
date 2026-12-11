# 디자인 시스템

원칙 번호는 [principles.md](principles.md)를 봅니다. 이 문서는 **규칙**만 담습니다. 값과 부품의 실제 모습은 아래 두 곳이 원본이고, 여기에 다시 적지 않습니다.

- 토큰 값: `tailwind.config.ts` (주석에 쓰임이 적혀 있음)
- 부품과 사용 예: 앱 안의 `/design-system` 화면 (`src/app/design-system/`)

## 시각 언어 한 줄

손그림 흑백 라인아트. 살짝 따뜻한 종이색 바탕에 먹선, 포인트는 볼터치 색 하나. 강조는 색이 아니라 채움과 선으로 만든다.

## 지금 있는 토큰

| 종류 | 이름 | 비고 |
|---|---|---|
| 색 10개 | `paper`, `cream`, `sand`, `line`, `stone`, `ink`, `ink-mid`, `ink-soft`, `cheek`, `danger` | `sand`(중간 면)는 꺼진 칩·탭, 사진 없는 자리, 비활성 칸(값을 넣어 주는 추천 칩·태그·링크 칩은 `paper`). `stone`(강한 선)은 항목 사이를 분명히 나눠야 하는 선과 사진 없는 자리의 아이콘(장식선은 `line`). `ink-mid`(중간 글자)는 부제목·날짜에. `cheek`는 정서적 강조에만, `danger`는 삭제·오류에만. `cheek`은 아래 "앱 색"이 바꿀 수 있다 |
| 글꼴 2개 | `font-sans`(기본)는 나눔스퀘어라운드, `font-display`(제목 1~3단계·큰 버튼)는 개구(Gaegu) | 제목 글꼴은 굵게 하나, 본문 글꼴은 보통·굵게 둘이다. 세로로 쌓이는 숫자는 `Digits`(U10) |
| 모서리 2개 | `rounded-nemo`, `rounded-full` | 쓰인 곳 28 : 32, 그 밖의 값은 1곳 |
| 포커스 링 | `outline-3` (3px) | |
| 손그림 장치 | `.sticker`, `.field`, `.scribble`, `.wavy-edge`, `.paste-grid` | `src/app/globals.css` |
| 아이콘 | `Icon` (`@/components/common`), 카테고리는 `categoryIcon()` | 먹선 2px·손그림 필터. 목록은 `/design-system/icons` |
| 캐릭터 | `Nemo`·`NemoSymbol` (`@/components/nemo/Nemo`), 예전 이름 `NemoFace`·`NemoLogo` | 그림의 원본은 `src/lib/nemo`. 표정 목록은 `/design-system/character/expressions` |

## 규칙

**U1. 색·모서리·글꼴은 토큰만 쓴다**
- 규칙: 화면 코드에 색 코드(`#…`), Tailwind 기본 색(`gray-200` 등), `rounded-[…]`를 쓰지 않는다. 캐릭터 그림의 색은 예외다 — `src/lib/nemo/geometry.ts`의 `COLORS` 한 곳에 리터럴로 둔다.
- 이유: P5.
- 강도: 권장 / 확인: 리뷰
- 예시: 남은 예외는 `border-gray-200` 1곳과 `src/components/analysis/Charts.tsx`의 색 상수(토큰 값의 사본)다.

**U2. 색 값을 고칠 때는 세 곳을 함께 고친다**
- 규칙: `tailwind.config.ts`의 `colors`, `src/app/globals.css`의 `:root`, 클래스를 쓸 수 없는 코드(캔버스·SVG)가 가져다 쓰는 `src/lib/designTokens/colors.ts`를 같은 PR에서 같은 값으로 고친다. 글자와 바탕의 색은 대비 4.5:1(큰 글자·부품 경계는 3:1)을 넘는 짝으로만 쓰고, 새 짝이 생기면 `src/lib/designTokens/pairs.ts`에 한 줄을 더한다.
- 이유: P5. 한쪽만 고치면 유틸리티와 손그림 장치의 색이 조용히 갈린다(두 파일의 주석 참고). 대비는 눈으로 가늠하면 보조 글자가 조용히 흐려진다(#390).
- 강도: 권장 / 확인: 자동(`src/lib/designTokens/tokens.test.ts`가 세 곳이 같은지, 주소창 색·앱 설치 정보의 바탕 색이 `paper`와 같은지, 모든 글자·바탕 짝이 기준을 넘는지, 옛 색 값이 화면 코드에 남지 않았는지 확인한다)

**U3. 글자 크기는 정해진 단계만 쓴다**
- 규칙: Tailwind 기본 단계(`text-xs` ~ `text-3xl`)와 지금 널리 쓰이는 `text-[11px]`, `text-[13px]`만 쓴다. `text-[12px]`은 `text-xs`로 쓰고, 그 밖의 임의 크기는 새로 넣지 않는다.
- 이유: P5.
- 강도: 권장 / 확인: 리뷰
- 전제: `text-[11px]`(29곳)과 `text-[13px]`(22곳)은 사실상 토큰인데 이름이 없다. 토큰으로 올리면(후속 이슈) 이 규칙을 "토큰만"으로 줄인다.
- 예시: 정리할 값 — `text-[12px]` 7곳, `[11.5px]` 3곳, `[10.5px]`·`[13.5px]`·`[10px]`·`[17px]` 각 1곳.

**U4. 공통 부품을 먼저 쓴다**
- 규칙: 버튼·입력·카드·모달·탭은 `@/components/common`의 부품을 쓰고, 맞는 부품이 없으면 화면에 따로 만들기 전에 공통 부품에 변형을 더한다. 아이콘은 `Icon`을 쓴다 — 새 코드에서 컬러 이모지와 아이콘 폰트(`xi-*`)를 쓰지 않고, 없는 아이콘은 `Icon`에 같은 결로 더한다(#175). `Modal`, `Tabs`, `BottomNavigation`, `ScrollRow`는 `@/components/common/Modal`처럼 직접 경로로 가져온다.
- 이유: P5. 직접 경로의 까닭은 `src/components/common/index.ts`의 주석에 있다.
- 강도: 권장 / 확인: 리뷰
- 예시: 화면 코드의 날 `<button>`·`<input>`은 2개 파일에만 남아 있다(`ProductForm.tsx`, `src/app/(user)/user-info/myPage.tsx`). 예전 필터 `Filter.tsx`는 #85에서 지웠다. 검색 칸의 지우기 버튼은 화면에 따로 만들지 않고 `Input`에 `trailing` 자리를 더해 넣었다(#85).

**U5. 데이터를 읽는 화면은 세 가지 상태를 모두 그린다**
- 규칙: 읽는 중에는 `Skeleton`, 비었으면 `EmptyState`, 실패하면 `ErrorState`를 보여 준다. 로딩 자리는 실제 내용과 같은 크기로 잡는다.
- 이유: P5, P4. 오프라인과 빈 기기가 흔한 상황이다.
- 강도: 권장 / 확인: 리뷰
- 예시: `src/app/product/loading.tsx`, `src/app/product/error.tsx`.

**U6. 입력에는 이름표를, 누르는 것에는 포커스 링을**
- 규칙: 모든 입력은 `label`을 갖고, 오류 문구는 `aria-describedby`로 입력과 잇는다. 포커스 링(`outline-3`)을 지우지 않는다. 아이콘만 있는 버튼에는 `aria-label`을 단다.
- 이유: P5.
- 강도: 권장 / 확인: 리뷰
- 예시: `src/app/login/page.tsx`의 `Input`.

**U7. 문구는 해요체로, 무엇을 하면 되는지까지**
- 규칙: 화면 문구는 "~해요 / ~해 주세요"로 쓰고, 실패 문구에는 다음에 할 행동을 붙인다. 사용자를 탓하지 않는다.
- 이유: P5.
- 강도: 권장 / 확인: 리뷰
- 예시: 따를 것 — "굿즈 목록을 불러오지 못했어요 / 잠시 후 다시 시도해주세요."(`src/app/product/error.tsx`). 지금은 해요체 65곳, "~습니다" 20곳이 섞여 있다.

**U8. 캐릭터는 정해진 그림으로, 정서가 있는 순간에만**
- 규칙: 네모와 캡슐 친구는 캐릭터 부품의 정해진 표정·자세로만 그린다. 화면에 캐릭터 SVG를 따로 그리지 않고, 없는 그림은 원본(`src/lib/nemo`)에 더한다. 캐릭터는 한 화면에 한 번, 비었을 때·기쁠 때·기다릴 때·가볍게 실패했을 때만 세우고, 삭제 확인·권한 요청·개인정보 안내에는 세우지 않는다. 상황은 캐릭터가 아니라 옆의 문장이 전한다.
- 이유: P5. 까닭은 [decisions/0008-character.md](decisions/0008-character.md)의 "쓰는 자리".
- 강도: 권장 / 확인: 리뷰
- 전제: 표정·자세를 고르는 부품과 원본은 #224부터 생긴다. 그 전에는 `NemoFace`·`NemoLogo`를 그대로 쓴다.
- 예시: 따를 것 — `EmptyState`가 네모를 세우고 제목이 상황을 말한다. 고칠 것 — 물건이 하나도 없으면 홈에 네모가 두 번 나온다(`src/app/(home)/page.tsx`의 인사 카드와 빈 목록).

**U9. 제목 밑줄은 페이지 제목과 구역 제목에, 같은 간격으로**
- 규칙: 낙서 밑줄(`.scribble`)은 페이지 제목(`h1`)과 구역 제목(`h2`)에 붙인다. 페이지 제목은 `PageHeader`가, 구역 제목은 `Section`이 기본으로 붙이고, 카드 안의 구역 제목은 `Heading`에 `underline`을 넘긴다. 붙이지 않는 것: 로고(홈의 NEMO), 카드·모달·빈 화면·오류 안내의 제목, 숫자·이름처럼 본문 안에서 굵게 쓰는 글자, 작은 제목(`h3` 이하). 밑줄은 제목 아래 7px을 차지하므로 바로 아래 설명은 14px(`mt-3.5`) 이상 띄운다. 밑줄을 화면에서 따로 그리거나 `titleClassName="scribble"`로 넘기지 않는다.
- 이유: P5. 제목이 같은 기준으로 보이고, 밑줄이 설명 글자에 붙어 답답해 보이지 않게 한다(#441).
- 강도: 권장 / 확인: 리뷰
- 예시: `src/components/common/Section.tsx`, `src/components/common/PageShell.tsx`. 밑줄 모양을 바꾸는 곳은 `globals.css`의 `.scribble` 한 곳이다.

**U10. 제목은 개구체, 읽는 글은 나눔스퀘어라운드. 쌓이는 숫자는 `Digits`로**
- 규칙: 제목(`font-display`: 화면·구역·창 제목, 큰 버튼)은 손글씨 개구체로, 그 밖의 글자(본문·라벨·작은 버튼·하단 메뉴·숫자·입력)는 나눔스퀘어라운드로 그린다. 세 번째 글꼴은 들이지 않는다. 개구체는 굵기 700 하나만 받고, 나눔스퀘어라운드는 보통(400)·굵게(700) 둘이다. 금액·수치처럼 세로로 쌓여 줄이 맞아야 하는 숫자는 `Price`·`StatTile`·`InfoRow`나 `Digits`로 그린다 — 본문 글꼴은 숫자 폭이 같아 그냥도 맞고, 제목 안에서는 `Digits`가 자릿수 칸을 만든다. 문장 속 숫자("12개 더 있어요")와 입력 칸 안의 숫자에는 쓰지 않는다.
- 이유: P5. 개구체 하나로 통일해 보니(#389) 작은 글자와 옅은 회색 글자가 휴대폰에서 읽기 어려웠다(#464, 2026-12-11 사용자 결정). 손그림 분위기는 제목에 남긴다. 개구체의 0~9는 폭이 0.41~0.57em로 제각각이라 제목 안의 숫자는 칸이 없으면 자릿수가 어긋난다.
- 강도: 권장 / 확인: 리뷰(글꼴 파일과 라이선스는 자동 `fonts.test.ts`)
- 예시: `src/components/common/Digits.tsx`가 칸을 만들고(`.font-display .digit`, `globals.css`), `Price`가 쓴다. 개구체는 `src/app/layout.tsx`에서 받고, 나눔스퀘어라운드는 앱에 담은 `public/fonts/nanum-square-round/`(SIL OFL, 라이선스 파일을 함께 둔다)를 `globals.css`의 `@font-face`가 부른다.

## 앱 색 (#153)

등록한 물건 사진의 색으로 앱 일부를 물들입니다. 계산은 `src/lib/tint/`, 칠하는 곳은 `src/app/globals.css`의 "앱 색" 변수입니다.

- 바뀌는 것은 세 가지뿐입니다: `cheek` 색(네모·동글의 볼터치, 가챠 기계 손잡이처럼 `cheek`으로 칠한 곳), 제목 낙서 밑줄, 하단 메뉴의 현재 칸 알약(꺼져 있으면 옅은 회색, 칠해지면 볼터치 색).
- 화면 바탕은 바꾸지 않습니다(#451). 바탕은 늘 `paper`이고, '물감 번짐'도 바탕 귀퉁이에는 번지지 않고 양 볼과 제목 밑줄 띠에만 씁니다. 주소창 위쪽 색(`theme-color`)도 바탕과 같은 색으로 고정입니다. 예전에 바탕을 칠하던 때 기기에 남은 값은 읽지 않고 지웁니다.
- 캐릭터 그림은 화면에서만 물듭니다. 내려받는 그림(`src/lib/nemo/exportSvg.ts`)은 원래 볼 색 그대로입니다.
- 먹선·글자·채움 버튼·포커스 링·`danger`는 바꾸지 않습니다. 강조는 여전히 채움과 선으로 만듭니다.
- 꺼져 있으면 변수의 기본값이 지금 화면과 똑같아야 합니다. 새 곳을 물들일 때도 기본값을 지금 색으로 둡니다.
- `cheek`의 값은 `globals.css`의 `--color-cheek` 한 곳에만 있습니다(U2의 예외 — `tailwind.config.ts`는 그 변수를 읽기만 함). `src/lib/designTokens/colors.ts`의 `cheek`은 꺼져 있을 때의 값이고 시험과 대비 계산에만 씁니다.

## 정하지 못한 것

- **종이색의 진하기**: 2026-12-10에 사용자가 색 시험 화면(#390)의 제안을 "좋다"고 했지만 A(살짝)와 B(분명히) 가운데 어느 쪽인지는 정하지 않았습니다. 지금은 A입니다. B로 바꾸려면 세 곳(`tailwind.config.ts`, `globals.css`의 `:root`, `src/lib/designTokens/colors.ts`)과 `layout.tsx`의 `themeColor`, `public/manifest.json`의 두 색을 아래 값으로 바꿉니다. 자동 시험(`tokens.test.ts`)이 글자 대비 4.5:1과 세 곳의 일치를 확인합니다. B의 값: `paper #f6f2ea` · `cream #ebe6db` · `sand #dcd5c6` · `line #d2cbbd` · `stone #877f70` · `ink-soft #5e5951` · `ink-mid #45413a` · `ink #34302b` · `danger #b03f39`(`cheek`는 그대로).

- **앱 색의 기본 방식**: 지금은 처음부터 켜져 있고 "제일 많은 색"입니다. 마이 > 앱 색의 다섯 방식 중 무엇을 남길지는 써 보고 정합니다(#153).

- **"제품"과 "물건"**: 2026-12-09에 사용자가 화면의 "제품"을 **"굿즈"**로 바꾸기로 정했습니다(#440). "물건"은 그대로 쓰고, 코드 이름은 `product`입니다. "물건"도 "굿즈"로 맞출지는 아직 정하지 못했습니다.

## 나중에

- 다크 모드, 큰 글자 설정 대응, 색 대비 자동 검사.

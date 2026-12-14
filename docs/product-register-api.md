# 상품 등록 API (`POST /api/product`)

2026-12-01 기준. 기준 명세는 서버의 [Swagger](https://nemo-api.onrender.com/swagger-ui/index.html)이고, 여기에는 웹에서 맞춰야 하는 것을 적습니다.

## 바뀐 것

multipart 필드 이름만 바뀌었습니다. URL, 메서드, multipart 형식은 그대로입니다. 상품 수정(`PUT /api/product`)은 바뀌지 않았습니다.

| | 전 | 후 |
|---|---|---|
| 상품 정보 | `dto` | `products[i].dto` |
| 사진 | `files` | `products[i].files` |
| 한 번에 | 상품 1개 | 1개 이상 |
| 성공 응답의 `data` | 없음 | 등록한 상품 수 |

`i`는 0부터 세는 상품 번호입니다. 같은 `i`의 `dto`와 `files`가 한 상품입니다. 상품이 하나여도 `products[0].`을 붙입니다. 옛 이름으로 보내면 400 "등록할 상품이 없습니다."가 옵니다.

## 보내는 칸 (2026-12-15)

서버가 상품 칸을 넓혀서(공개 명세의 `ProductWrite`) 올리기([#281](https://github.com/NEMO-tabtab/web/issues/281))가 아래 칸을 보냅니다. 만드는 곳은 `src/lib/sync/productUpload.ts`의 `toProductDto`입니다([#491](https://github.com/NEMO-tabtab/web/issues/491)).

| 앱의 칸 | 서버 칸 | 비고 |
|---|---|---|
| 이름 | `productNm` | 앱은 100글자까지만 보냅니다 |
| 메모 | `content` | |
| 바코드 | `barcode` | 50글자까지 |
| 보관 장소 | `place` | 255글자까지 |
| 구매 가격 | `purchPrice` | 선물이면 0 |
| 수량 | `purchQty` | |
| 시리즈 | `series` | 255글자까지 |
| 종류 | `type` | 255글자까지 |
| 브랜드 | `brand` | 255글자까지 |
| 상태 | `statusCd` | 나쁨 `0001`, 보통 `0002`, 좋음 `0003`, 아주 좋음 `0004`, 미개봉 `0005` |
| 구매일 | `purchDate` | `YYYY-MM-DD`. 실제로 없는 날이면 빈 값 |
| 구매처 | `purchPlace` | 255글자까지 |

- 길이는 글자 수(이모지는 한 글자)로 세어 넘으면 자릅니다. 한 건이 서버에 받아들여지지 않으면 묶음 전체가 취소되기 때문입니다.
- 상태는 이름이 아니라 뜻으로 맞춥니다. 앱의 `BAD·POOR·GOOD·EXCELLENT·NEW`가 서버 코드 `0001`~`0005`에 차례로 대응합니다. 공개 명세에는 이 코드표가 없어 백엔드에서 받은 값을 씁니다. 명세에 적어 달라고 요청하면 좋습니다.
- 보내지 않는 것: 카테고리(서버의 카테고리는 회원 번호와 함께 만드는 목록이라 맞추는 방법을 아직 정하지 않았습니다), 뽑은 곳, 내놓기. 공개 명세의 `productPrice`·`productCnt`·`status`·`brandNm`·`prchDate` 같은 칸은 '미사용'으로 표시된 옛 칸이라 쓰지 않습니다.
- 올리는 때는 로그인할 때, 앱을 열 때, 굿즈를 저장하고 3초 뒤입니다([0012](decisions/0012-upload-on-login.md)).

## 보내는 방법

`src/lib/api/productForm.ts`의 `buildProductForm`을 씁니다.

```ts
const form = buildProductForm([
    { product: { userIdx, productNm: "의자" }, images: [blob1, blob2] },
    { product: { userIdx, productNm: "책상" } },
]);
await apiFetch({ method: "POST", path: "/api/product", form, timeoutMs: 180_000 }, z.number());
```

- `dto`는 **문자열**로 붙입니다. `jsonPart()`(Blob)로 보내면 400이 납니다(2026-12-01 운영에서 확인). 상품 수정과 회원 가입은 지금처럼 `jsonPart()`를 씁니다.
- `Content-Type` 헤더는 직접 넣지 않습니다.
- 필수 칸은 `userIdx`와 `productNm`입니다. 2026-12-14부터 로그인 토큰(`Authorization: Bearer …`)이 필요하고, 일반 회원은 자기 `userIdx`로만 등록할 수 있습니다(앱은 이미 토큰을 보냅니다).

## 규칙과 제한

- 하나라도 실패하면 전체가 취소됩니다. 일부만 등록되지 않습니다.
- 파일당 10MB, 요청 전체 50MB.
- **파트는 50개까지**입니다. `dto` 하나와 사진 한 장이 각각 파트 하나입니다. 사진 3장인 상품은 4파트라 한 요청에 12개까지입니다. 51개부터는 500이 납니다. 공지에는 없고 2026-12-01에 운영에서 확인한 값입니다.
- 400은 입력 문제이고 `message`에 이유가 옵니다. 500은 서버 쪽 실패이며 전체가 취소됩니다.

## 함께 바뀐 것

| 파일 | 내용 |
|---|---|
| `src/lib/api/productForm.ts` | 요청 본문과 제한 검사 |
| `src/app/dev/api-test/` | 상품 칸을 여러 개 만들어 단일·다중 등록을 시험 |
| `src/lib/api/mock.ts` | `POST /api/product` 추가. 상품 이름 `거절`·`장애`·`끊김`으로 실패를 고름 |
| `src/lib/api/productForm.test.ts` | 필드 이름, 문자열 `dto`, 제한, 모의 응답 |

앱 화면은 지금 이 API를 부르지 않아서 사용자 화면에는 바뀌는 것이 없습니다.

## 활용할 곳

| 대상 | 쓰는 방법 | 먼저 풀어야 할 것 |
|---|---|---|
| 로그인 뒤 기록 올리기 ([#281](https://github.com/NEMO-tabtab/web/issues/281)) | 기기의 기록을 묶어 올립니다 | 응답에 `productIdx`가 없어 올린 기록과 서버 기록을 잇지 못합니다. 이후의 수정·삭제를 반영할 수 없고, 응답을 못 받고 다시 보내면 두 번 등록될 수 있습니다 |
| 동기화 전체 ([#97](https://github.com/NEMO-tabtab/web/issues/97)) | 새 기록을 올리는 부분 | #97에 적은 선행 조건 |
| 백업을 가져온 뒤 | 많은 기록을 나눠 올립니다 | 전체 취소 방식이라 작은 묶음으로 나눕니다 |
| 빠른 등록, 뽑은 종류 한꺼번에 등록 ([#168](https://github.com/NEMO-tabtab/web/issues/168)) | 여러 개를 한 요청으로 | 기기 저장이 먼저이므로(R6) 화면이 직접 부르지 않고 올리기 계층을 거칩니다 |

사진은 저장할 때 `compressImage`(긴 변 2560px, 품질 0.9)를 거치고 상품당 3장까지라 보통 10MB보다 훨씬 작습니다. 압축에 실패하면 원본이 그대로 저장되므로 올리기 전에 크기를 확인해야 합니다.

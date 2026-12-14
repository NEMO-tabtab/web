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
- 필수 칸은 `userIdx`와 `productNm`입니다.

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

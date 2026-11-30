/*
 * 로그인 뒤 기기의 상품 기록을 계정에 올리는 기능의 스위치(결정 기록 0012).
 * **기본은 꺼져 있다.** 꺼져 있으면 화면도 동작도 이 기능이 없을 때와 같다.
 * 켜기 전에 0012 의 "켜기 전에 필요한 것"을 확인한다.
 */
export const PRODUCT_UPLOAD_ENABLED = process.env.NEXT_PUBLIC_PRODUCT_UPLOAD === "true";

import { readSession } from "@/lib/auth/session";

import { productLimitFor } from "./productLimit";

/**
 * 지금 이 기기에서 담을 수 있는 물건 수의 한도 — 로그인 상태를 그때그때 읽는다.
 * 앱 쪽 확인일 뿐이다(서버가 따로 막지는 않는다). 기기 저장소를 직접 만지는 사람까지 막으려는 것이 아니다.
 */
export const currentProductLimit = (): number => productLimitFor(readSession() !== null);

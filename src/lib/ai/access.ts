/**
 * AI 는 로그인한 사람만 쓴다(#324, 결정 기록 0011). 이 기기에 로그인 정보(토큰)가 있고 아직 만료되지 않았는가.
 *
 * 앱 쪽 확인일 뿐이다 — 서버 함수는 로그인 정보를 확인하지 않는다. 앱 밖에서 직접 부르면 막지 못한다.
 * 서버에서도 확인하는 일은 AI 를 백엔드로 옮길 때 함께 정한다. 로그인 정보는 서버 함수로 보내지 않는다.
 */

import { readSession } from "@/lib/auth/session";

export function hasAiAccess(): boolean {
    return readSession() !== null;
}

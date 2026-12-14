import { readSession } from "@/lib/auth/session";

import { isLimitExtended } from "./limitExtension";
import { ANONYMOUS_PHOTOS_PER_PRODUCT } from "./photoLimit";
import { productLimitFor } from "./productLimit";

/**
 * 지금 이 기기에서 담을 수 있는 물건 수의 한도 — 로그인 상태와 한도를 늘려 받았는지를 그때그때 읽는다.
 * 앱 쪽 확인일 뿐이다(서버가 따로 막지는 않는다). 기기 저장소를 직접 만지는 사람까지 막으려는 것이 아니다.
 */
export const currentProductLimit = (): number => productLimitFor(readSession() !== null, isLimitExtended());

/**
 * 로그인하지 않았을 때만 있는, 물건 하나에 담을 수 있는 사진 수의 한도(#388). 로그인했으면 undefined —
 * 그때는 `MAX_IMAGES` 가 지킨다. 로그인 상태를 그때그때 읽는다.
 */
export const currentAnonymousPhotoCap = (): number | undefined =>
    readSession() === null ? ANONYMOUS_PHOTOS_PER_PRODUCT : undefined;

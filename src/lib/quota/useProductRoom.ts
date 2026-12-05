"use client";

import { useLiveQuery } from "dexie-react-hooks";

import { useSession } from "@/lib/auth/useSession";
import { countProducts } from "@/lib/db/products";

import { productLimitFor, productRoom } from "./productLimit";

export interface ProductRoom {
    /** 담아 둔 물건 수를 읽었는지. false 인 동안은 안내를 띄우지 않는다 */
    ready: boolean;
    loggedIn: boolean;
    /** 한도. 로그인했으면 Infinity */
    limit: number;
    /** 담아 둔 물건 수(지운 것 제외). 읽기 전에는 0 */
    count: number;
    /** 더 담을 수 있는 수. 로그인했으면 Infinity */
    room: number;
}

/**
 * 지금 더 담을 수 있는 물건 수(#311). 담을 때마다, 로그인·로그아웃할 때마다 저절로 바뀐다.
 * 화면은 이것으로 안내를 띄우고 버튼을 막는다 — 실제로 막는 곳은 `createProduct` 이다.
 */
export function useProductRoom(): ProductRoom {
    const loggedIn = useSession() !== null;
    const count = useLiveQuery(countProducts, []);
    const limit = productLimitFor(loggedIn);
    return {
        ready: count !== undefined,
        loggedIn,
        limit,
        count: count ?? 0,
        room: productRoom(count ?? 0, limit),
    };
}

/*
 * 로그인하지 않았을 때 기기에 담을 수 있는 물건의 수(#311, 결정 기록 0001).
 * 로그인하면 제한이 없다. 이미 넘게 담은 기기에서도 기록을 지우거나 가리지 않고, 새로 담는 것만 막는다.
 * 백업 가져오기는 제한하지 않는다 — 되살리는 길이 막히면 안 된다.
 */

/** 로그인하지 않았을 때 담을 수 있는 물건 수. 지운 물건은 세지 않는다 */
export const ANONYMOUS_PRODUCT_LIMIT = 10;

/** 한도. 로그인했으면 끝이 없다 */
export const productLimitFor = (loggedIn: boolean): number => (loggedIn ? Infinity : ANONYMOUS_PRODUCT_LIMIT);

/** 더 담을 수 있는 수. 이미 넘었으면 0 — 음수가 되지 않는다 */
export const productRoom = (count: number, limit: number): number => Math.max(0, limit - count);

/** 한도 때문에 새로 담지 못했다. 화면은 이 오류를 알아보고 로그인 안내를 보여 준다 */
export class ProductLimitError extends Error {
    constructor(readonly limit: number) {
        super(`로그인하지 않으면 물건을 ${limit}개까지 담을 수 있어요.`);
        this.name = "ProductLimitError";
    }
}

export const isProductLimitError = (error: unknown): error is ProductLimitError => error instanceof ProductLimitError;

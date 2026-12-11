import { describe, expect, it } from "vitest";

import { isBadLink, normalizeLink } from "./link";

describe("찜의 참고 링크", () => {
    it("http·https 주소는 그대로 쓴다", () => {
        expect(normalizeLink(" https://example.com/item/1?a=2 ")).toBe("https://example.com/item/1?a=2");
        expect(normalizeLink("http://example.com/a.jpg")).toBe("http://example.com/a.jpg");
    });

    it("앞을 빼고 적은 주소에는 https 를 붙인다", () => {
        expect(normalizeLink("www.example.com/item/1")).toBe("https://www.example.com/item/1");
        expect(normalizeLink("smartstore.naver.com")).toBe("https://smartstore.naver.com/");
    });

    it("공유한 글에서 주소만 꺼낸다", () => {
        expect(normalizeLink("이거 귀엽다 https://example.com/p/9 보러 와")).toBe("https://example.com/p/9");
    });

    it("눌렀을 때 열면 안 되는 것과 주소가 아닌 글은 버린다", () => {
        expect(normalizeLink("javascript:alert(1)")).toBe("");
        expect(normalizeLink("data:text/html,hi")).toBe("");
        expect(normalizeLink("가챠오션 홍대점")).toBe("");
        expect(normalizeLink("")).toBe("");
    });

    it("적은 것이 있는데 주소가 아니면 알려 준다. 비워 두는 것은 괜찮다", () => {
        expect(isBadLink("홍대")).toBe(true);
        expect(isBadLink("   ")).toBe(false);
        expect(isBadLink("example.com")).toBe(false);
    });
});

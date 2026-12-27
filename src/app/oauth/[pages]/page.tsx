"use client";

import { Suspense, useEffect, useRef } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { saveSession } from "@/lib/auth/session";

const API = process.env.NEXT_PUBLIC_API_URL;

function OAuthCallback() {
    const { pages } = useParams<{ pages: string }>();
    const searchParams = useSearchParams();
    const router = useRouter();

    // 인증 코드 중복 요청 방지
    const called = useRef(false);

    useEffect(() => {
        if (called.current) return;
        called.current = true;

        const code = searchParams.get("code");
        const error = searchParams.get("error");

        if ((pages !== "kakao" && pages !== "google") || error || !code) {
            alert("소셜 로그인이 취소되었거나 실패했습니다.");
            router.replace("/login");
            return;
        }

        const handleCallback = async () => {
            try {
                const res = await fetch(`${API}/api/user/${pages}/callback?code=${encodeURIComponent(code)}`, {
                    method: "GET",
                    cache: "no-store",
                });

                const data = await res.json();

                if (!res.ok || !data.success || !data.data?.token) {
                    throw new Error(data.message || "소셜 로그인 실패");
                }

                // 로그인 정보 세션 저장
                if (!saveSession(data.data)) {
                    throw new Error("로그인 정보 저장에 실패했습니다.");
                }

                // 기존 저장 방식 정리
                localStorage.removeItem("token");
                localStorage.removeItem("user");

                // 메인 페이지 이동
                router.replace("/");
            } catch (error) {
                console.error("OAuth Callback 실패:", error);

                alert(error instanceof Error ? error.message : "로그인 처리 중 오류가 발생했습니다.");

                router.replace("/login");
            }
        };

        handleCallback();
    }, [pages, searchParams, router]);

    return (
        <main className="bg-brand-3 flex min-h-screen flex-col items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-black" />

            <p className="mt-4 font-medium text-gray-600">로그인 처리 중입니다.</p>
        </main>
    );
}

export default function OAuthCallbackPage() {
    return (
        <Suspense fallback={<p>로그인 처리 중...</p>}>
            <OAuthCallback />
        </Suspense>
    );
}

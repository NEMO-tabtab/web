
"use client";

import { Suspense, useEffect, useRef } from "react";
import {
    useParams,
    useRouter,
    useSearchParams,
} from "next/navigation";

const API = process.env.NEXT_PUBLIC_API_URL;

function OAuthCallback() {
    const { provider } = useParams<{ provider: string }>();
    const searchParams = useSearchParams();
    const router = useRouter();

    // 인증 코드 중복 요청 방지
    const called = useRef(false);

    useEffect(() => {
        if (called.current) return;
        called.current = true;

        const code = searchParams.get("code");
        const error = searchParams.get("error");

        // 잘못된 접근 또는 로그인 취소
        if (
            (provider !== "kakao" && provider !== "google") ||
            error ||
            !code
        ) {
            alert("소셜 로그인이 취소되었거나 실패했습니다.");
            router.replace("/login");
            return;
        }

        const handleCallback = async () => {
            try {
                // 백엔드 콜백 API 호출
                const res = await fetch(
                    `${API}/api/user/${provider}/callback?code=${encodeURIComponent(code)}`,
                    {
                        method: "GET",
                        cache: "no-store",
                    }
                );

                const data = await res.json();

                if (!res.ok || !data.success || !data.data?.token) {
                    throw new Error(
                        data.message || "소셜 로그인 실패"
                    );
                }

                // 일반 로그인과 동일하게 토큰 저장
                localStorage.setItem("token", data.data.token);

                // 이전 회원 정보 제거
                localStorage.removeItem("user");

                // 백엔드에서 회원 정보를 제공하는 경우 저장
                if (data.data.user) {
                    localStorage.setItem(
                        "user",
                        JSON.stringify(data.data.user)
                    );
                }

                // 메인 화면 이동
                router.replace("/");

            } catch (error) {
                console.error("OAuth Callback 실패:", error);

                alert(
                    error instanceof Error
                        ? error.message
                        : "로그인 처리 중 오류가 발생했습니다."
                );

                router.replace("/login");
            }
        };

        handleCallback();

    }, [provider, searchParams, router]);

    return (
        <main className="bg-brand-3 flex min-h-screen flex-col items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-black" />

            <p className="mt-4 font-medium text-gray-600">
                로그인 처리 중입니다.
            </p>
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

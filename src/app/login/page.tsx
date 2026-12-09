"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { NemoLogo } from "@/components/NemoLogo";
import { Button, Card, Heading, Input, Text } from "@/components/common";
import { ServerWakeNotice } from "@/components/common/ServerWakeNotice";
import { login } from "@/lib/api/auth";
import { API_MOCK_ENABLED } from "@/lib/api/client";
import { describeApiError } from "@/lib/api/errors";
import { useServerWake } from "@/lib/api/useServerWake";
import { saveSession } from "@/lib/auth/session";

const WRONG_CREDENTIALS = "아이디 또는 비밀번호가 맞지 않아요.";

export default function Login() {
    const router = useRouter();
    // 화면을 열 때 서버를 깨워 두고, 보낼 때 아직 깨는 중이면 깨어날 때까지 기다린다(#307)
    const wake = useServerWake();

    const [loginId, setLoginId] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(null);
    /** 같은 입력을 그대로 다시 보내 볼 만한 실패인가 — 서버 문제일 때만 '다시 시도'를 보인다 */
    const [canRetry, setCanRetry] = useState(false);
    /** 사용자가 서버를 기다리다 그만뒀다 */
    const [stopped, setStopped] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleLogin = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (isSubmitting) return;

        if (!loginId.trim() || !password) {
            setError("아이디와 비밀번호를 입력해 주세요.");
            setCanRetry(false);
            return;
        }

        setError(null);
        setCanRetry(false);
        setStopped(false);
        setIsSubmitting(true);

        try {
            // 잠든 서버에 바로 보내면 60초에 포기하고 만다. 깨어난 뒤에 보낸다
            const woke = await wake.waitUntilAwake();
            if (woke.status === "stopped") {
                setStopped(true);
                return;
            }
            if (woke.status === "failed") {
                setError(woke.notice.message);
                setCanRetry(woke.notice.retryable);
                return;
            }

            const data = await login(loginId.trim(), password);
            // 저장하지 못해도(사생활 보호 모드 등) 로그인은 된 것이다 — 다음에 다시 로그인하면 된다
            saveSession(data);
            router.replace("/");
        } catch (err) {
            // 서버가 꺼진 것과 비밀번호가 틀린 것을 다른 문구로 알린다
            const notice = describeApiError(err, {
                400: WRONG_CREDENTIALS,
                401: WRONG_CREDENTIALS,
                envelope: WRONG_CREDENTIALS,
            });
            setError(notice.message);
            setCanRetry(notice.retryable);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <main className="flex min-h-[70vh] flex-col items-center justify-center px-4 py-12">
            <Card padding="md" className="w-full max-w-sm space-y-6">
                {/* 표지 — 심볼 로고 아래 낙서 밑줄 제목. .scribble 은 제목 요소 자체에 붙어야 밑줄 폭이 글자를 따라간다 */}
                <div className="flex flex-col items-center gap-3">
                    <NemoLogo size={72} />
                    <Heading level={1} className="scribble">
                        로그인
                    </Heading>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                    <Input
                        id="login-id"
                        label="아이디"
                        placeholder="아이디를 입력하세요"
                        value={loginId}
                        onChange={(e) => setLoginId(e.target.value)}
                        autoComplete="username"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? "login-error" : undefined}
                    />

                    <Input
                        id="login-password"
                        type="password"
                        label="비밀번호"
                        placeholder="비밀번호를 입력하세요"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        aria-invalid={error ? true : undefined}
                        aria-describedby={error ? "login-error" : undefined}
                    />

                    {/* 로그인 실패는 특정 칸이 아니라 폼 전체의 문제라 한 번만 알린다.
                        danger 는 오류·삭제 전용 색이라 이런 자리에만 쓴다. */}
                    {error && (
                        <p id="login-error" role="alert" className="text-[13px] font-bold text-danger">
                            {error}
                        </p>
                    )}

                    {/* 서버 문제로 실패했을 때만 — 입력은 지우지 않았으니 같은 내용으로 다시 보낸다 */}
                    {error && canRetry && !isSubmitting && (
                        <Button type="button" variant="outline" size="sm" onClick={() => void handleLogin()}>
                            다시 시도
                        </Button>
                    )}

                    {stopped && !isSubmitting && (
                        <Text size="xs" tone="muted" role="status" className="break-keep">
                            기다리기를 멈췄어요. 서버는 계속 깨어나는 중이에요. 잠시 뒤 로그인을 다시 눌러 주세요.
                        </Text>
                    )}

                    <ServerWakeNotice since={wake.waitingSince} onCancel={wake.cancel} />

                    <Button type="submit" size="lg" fullWidth isLoading={isSubmitting}>
                        {isSubmitting ? "들어가는 중…" : "로그인"}
                    </Button>

                    {API_MOCK_ENABLED && (
                        <Text size="xs" tone="muted">
                            모의 서버 모드예요. 실제 서버를 부르지 않아요.
                        </Text>
                    )}
                </form>

                {/* 회원가입은 보조 동작 — 먹 채움 버튼과 겨루지 않게 텍스트 링크로 둔다 */}
                <p className="text-center text-[13px] text-ink-soft">
                    아직 계정이 없나요?{" "}
                    <Link href="/signup" className="font-bold text-ink underline underline-offset-4">
                        회원가입
                    </Link>
                </p>
            </Card>

            <Text size="sm" tone="muted" className="mt-6">
                NEMO — 당신의 가치를 찾아보세요
            </Text>
        </main>
    );
}

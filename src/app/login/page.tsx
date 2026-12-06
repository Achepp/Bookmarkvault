"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, HardDrive, Loader2 } from "lucide-react";
import { GoogleDriveGlyph, VaultLogo } from "@/components/brand/vault-icons";
import { useVault } from "@/lib/data/vault-store";

type AuthMode = "signin" | "signup";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    mode,
    loading,
    supabaseConfigured,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    enterLocalPreview,
  } = useVault();

  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(searchParams.get("error"));
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const nextPath = searchParams.get("next") || "/";
  const safeNextPath = nextPath.startsWith("/") ? nextPath : "/";

  useEffect(() => {
    if (!loading && mode !== "unauthenticated") {
      router.replace(safeNextPath);
    }
  }, [loading, mode, safeNextPath, router]);

  function switchAuthMode(nextMode: AuthMode) {
    setAuthMode(nextMode);
    setError(null);
    setNotice(null);
  }

  async function handleEmailSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Email and password are required.");
      return;
    }
    if (authMode === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (authMode === "signin") {
        await signInWithEmail(trimmedEmail, password);
        router.replace(safeNextPath);
      } else {
        const result = await signUpWithEmail({
          email: trimmedEmail,
          password,
          fullName,
          nextPath: safeNextPath,
        });
        if (result.needsEmailConfirmation) {
          setNotice(
            "Account created! Please check your email inbox to confirm your address before signing in."
          );
          setAuthMode("signin");
          setPassword("");
        } else {
          router.replace("/onboarding");
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : authMode === "signin"
            ? "Could not sign in with email."
            : "Could not create account."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await signInWithGoogle(safeNextPath);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Google sign-in.");
      setSubmitting(false);
    }
  }

  async function handleLocalPreview() {
    setSubmitting(true);
    await enterLocalPreview();
    router.replace(safeNextPath);
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#F4F7FC] px-4 py-10 dark:bg-[#0B1120]">
      <div className="w-full max-w-md space-y-6">
        <div className="rounded-[24px] border border-[#DCE4F0] bg-white p-6 shadow-sm sm:p-8 dark:border-[#253352] dark:bg-[#131C2E]">
          <div className="flex items-center gap-3">
            <VaultLogo size={44} />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                Bookmark Vault
              </h1>
              <p className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                Personal Link, Image &amp; File Manager
              </p>
            </div>
          </div>

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="mt-5 grid grid-cols-2 gap-1 rounded-2xl bg-[#EEF3FA] p-1 dark:bg-[#0B1120]"
          >
            {(
              [
                { id: "signin", label: "Sign In" },
                { id: "signup", label: "Create Account" },
              ] as const
            ).map((item) => {
              const active = authMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => switchAuthMode(item.id)}
                  className={`min-h-[40px] rounded-xl text-xs font-bold transition ${
                    active
                      ? "bg-white text-[#1D5FD6] shadow-sm dark:bg-[#131C2E] dark:text-[#60A5FA]"
                      : "text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {notice && (
            <p
              role="status"
              className="mt-4 rounded-xl bg-[#DCFCE7] px-3.5 py-2.5 text-xs font-semibold text-[#15803D] dark:bg-[#14532D]/40 dark:text-[#86EFAC]"
            >
              {notice}
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-semibold text-[#DC2626] dark:bg-[#7F1D1D]/40 dark:text-[#FCA5A5]"
            >
              {error}
            </p>
          )}

          <form onSubmit={handleEmailSubmit} className="mt-4 space-y-3.5">
            {authMode === "signup" && (
              <div>
                <label
                  htmlFor="login-name"
                  className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
                >
                  Full Name
                </label>
                <input
                  id="login-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Optional"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={submitting || !supabaseConfigured}
                  className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D5FD6] focus:outline-none disabled:opacity-50 dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting || !supabaseConfigured}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-white px-3.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D5FD6] focus:outline-none disabled:opacity-50 dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#475569] dark:text-[#94A3B8]"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                  required
                  minLength={6}
                  placeholder={authMode === "signin" ? "Enter your password" : "Minimum 6 characters"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting || !supabaseConfigured}
                  className="min-h-[44px] w-full rounded-xl border border-[#DCE4F0] bg-white pl-3.5 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#1D5FD6] focus:outline-none disabled:opacity-50 dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-lg text-[#475569] hover:text-[#0F172A] dark:text-[#94A3B8] dark:hover:text-[#F8FAFC]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !supabaseConfigured}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D5FD6] px-4 text-sm font-bold text-white transition hover:bg-[#174EB5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{authMode === "signin" ? "Sign In" : "Create Account"}</span>
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#DCE4F0] dark:bg-[#253352]" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
              or
            </span>
            <div className="h-px flex-1 bg-[#DCE4F0] dark:bg-[#253352]" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting || !supabaseConfigured}
              onClick={handleGoogleLogin}
              className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-xl border border-[#DCE4F0] bg-white px-4 text-sm font-bold text-[#0F172A] transition hover:bg-[#EEF3FA] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
            >
              <GoogleDriveGlyph size={18} />
              <span>Continue with Google</span>
            </button>

            {!supabaseConfigured && (
              <p className="text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                Supabase keys are not configured in `.env.local` yet.
              </p>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={handleLocalPreview}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-[#DCE4F0] bg-white px-4 text-sm font-bold text-[#0F172A] transition hover:bg-[#EEF3FA] dark:border-[#253352] dark:bg-[#0B1120] dark:text-[#F8FAFC] dark:hover:bg-[#1B2740]"
            >
              <HardDrive className="h-4 w-4 text-[#5B4AD1]" />
              <span>Open Local Preview Mode</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-[#475569] dark:text-[#94A3B8]">
          By continuing, you agree to the{" "}
          <Link href="/terms" className="font-semibold text-[#1D5FD6] hover:underline">
            Terms
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-semibold text-[#1D5FD6] hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F4F7FC] dark:bg-[#0B1120]" />}>
      <LoginContent />
    </Suspense>
  );
}

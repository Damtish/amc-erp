"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { BrandLockup } from "@/components/ui/brand-lockup";
import { LabeledField } from "@/components/ui/labeled-field";

export function StaffLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSigningIn, setIsSigningIn] = useState(false);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    if (errorMessage) {
      errorRef.current?.focus();
    }
  }, [errorMessage]);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!username.trim() || !password.trim()) {
      setIsSigningIn(false);
      setErrorMessage("Enter your username and password.");
      return;
    }

    // TODO: Real authentication and route protection must be implemented before production.
    setErrorMessage("");
    setIsSigningIn(true);
    router.push("/dashboard");
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#07111d] text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(217,164,65,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(59,130,246,0.12),transparent_28%),linear-gradient(180deg,#091222_0%,#06101a_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-20 top-16 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-[-5rem] h-80 w-80 rounded-full bg-sky-500/10 blur-3xl"
      />

      <main className="relative mx-auto flex min-h-[100svh] w-full max-w-6xl flex-col justify-center px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-6">
        <div className="grid items-center gap-6 lg:grid-cols-[1.02fr_0.98fr] lg:gap-10">
          <section className="order-1">
            <BrandLockup />
          </section>

          <section className="order-2">
            <div className="mx-auto w-full max-w-[30rem] rounded-[1.75rem] border border-white/10 bg-slate-950/75 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-6 lg:p-7">
              <div className="mb-6">
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-amber-300/90">
                  Staff access
                </p>
                <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                  Sign in to AMC ERP
                </h1>
                <p className="mt-3 text-sm leading-6 text-slate-300">
                  Use your staff username and password to enter the college management system.
                </p>
              </div>

              <form className="space-y-5" onSubmit={handleSubmit} noValidate>
                {errorMessage ? (
                  <div
                    ref={errorRef}
                    role="alert"
                    aria-live="assertive"
                    tabIndex={-1}
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 outline-none focus-visible:ring-2 focus-visible:ring-rose-300/80"
                  >
                    {errorMessage}
                  </div>
                ) : null}

                <LabeledField
                  id="username"
                  label="Username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter your staff username"
                  spellCheck={false}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                />

                <div className="space-y-2">
                  <label htmlFor="password" className="text-sm font-medium text-slate-200">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="block w-full rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 pr-28 text-sm text-white outline-none transition placeholder:text-slate-500 focus-visible:border-amber-300/70 focus-visible:ring-2 focus-visible:ring-amber-300/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      className="absolute inset-y-0 right-2 my-2 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold text-slate-50 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      <span aria-hidden="true">
                        {showPassword ? (
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4 text-amber-200"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 3l18 18" />
                            <path d="M10.58 10.59A2 2 0 0 0 12 15a2 2 0 0 0 1.41-.59" />
                            <path d="M9.88 5.09A10.94 10.94 0 0 1 12 5c5 0 9 4 9 7a9.87 9.87 0 0 1-2.6 4.19" />
                            <path d="M6.61 6.61A10.78 10.78 0 0 0 3 12c0 3 4 7 9 7a10.65 10.65 0 0 0 4.29-.88" />
                          </svg>
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            className="h-4 w-4 text-amber-200"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        )}
                      </span>
                      <span className="hidden sm:inline">
                        {showPassword ? "Hide" : "Show"}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <label className="inline-flex items-center gap-3 text-sm text-slate-200">
                    <input
                      type="checkbox"
                      name="rememberMe"
                      className="h-4 w-4 rounded border-white/20 bg-slate-950 text-amber-400 accent-amber-400 focus-visible:ring-2 focus-visible:ring-amber-300/40"
                    />
                    Remember me
                  </label>

                  <a
                    href="#"
                    onClick={(event) => event.preventDefault()}
                    className="text-sm font-medium text-amber-300 transition hover:text-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
                  >
                    Forgot password?
                  </a>
                </div>

                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="inline-flex w-full items-center justify-center rounded-2xl bg-amber-400 px-4 py-3.5 text-sm font-semibold text-slate-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:bg-amber-200 disabled:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                >
                  {isSigningIn ? "Signing in..." : "Sign In"}
                </button>
              </form>
            </div>
          </section>
        </div>

        <footer className="mt-4 text-center text-xs text-slate-400 lg:text-left">
          <p>© {currentYear} Africa Medical College. All rights reserved.</p>
        </footer>
      </main>
    </div>
  );
}

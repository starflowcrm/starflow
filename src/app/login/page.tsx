"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Notice } from "@/components/ui/states";
import { authApi, getAuthData, setAuthData, SIGNED_OUT_KEY } from "@/lib/api";
import { landingFor } from "@/lib/shown";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Sent here because the sign-in ran out (lib/api.ts): say so, once
  const [signedOut, setSignedOut] = useState(false);
  useEffect(() => {
    try {
      if (!sessionStorage.getItem(SIGNED_OUT_KEY)) return;
      sessionStorage.removeItem(SIGNED_OUT_KEY);
      setSignedOut(true);
    } catch { /* no storage here */ }
  }, []);

  // Already signed in: skip the form
  useEffect(() => { const auth = getAuthData(); if (auth?.token) router.replace(landingFor(auth.role)); }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await authApi.login({ email, password });
      setAuthData(data);
      router.push(landingFor(data.role));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" description="Sign in to your Starflow inbox.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {signedOut && !error && <Notice tone="info">You were signed out because your login is no longer valid. Sign in again to carry on. A message you were typing in the inbox is kept.</Notice>}
        {error && <Notice>{error}</Notice>}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="-my-2.5 inline-flex min-h-10 items-center text-sm font-medium text-brand underline-offset-2 hover:underline">Forgot password?</Link>
          </div>
          <PasswordInput id="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 text-center text-muted-foreground">
        New to Starflow?{" "}
        <Link href="/signup" className="font-semibold text-brand underline-offset-2 hover:underline">Create an account</Link>
      </p>
    </AuthLayout>
  );
}

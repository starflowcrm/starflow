"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthLayout } from "@/components/AuthLayout";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Notice } from "@/components/ui/states";
import { errorMessage, recoveryApi } from "@/lib/api";

function Reset() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await recoveryApi.reset(token, password);
      setDone(true);
    } catch (err) {
      setError(errorMessage(err, "Could not reset the password"));
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="space-y-4">
        <Notice tone="success">Your password is changed. Every device was signed out.</Notice>
        <Link href="/login" className={buttonVariants({ size: "lg", className: "w-full" })}>Sign in</Link>
      </div>
    );
  }
  if (!token) return <Notice>This link is missing its code. Open the full link you were given, or <Link href="/forgot-password" className="font-semibold underline">ask for a new one</Link>.</Notice>;

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && <Notice>{error} <Link href="/forgot-password" className="font-semibold underline">Get a new link</Link></Notice>}
      <div className="space-y-1.5">
        <Label htmlFor="password">New password</Label>
        <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={loading}>{loading ? "Saving..." : "Set new password"}</Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthLayout title="Choose a new password" description="At least 8 characters.">
      <Suspense><Reset /></Suspense>
    </AuthLayout>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/states";
import { errorMessage, recoveryApi } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<"sent" | "handover" | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const r = await recoveryApi.forgot(email);
      setResult(r.mail === true ? "sent" : "handover");
    } catch (err) {
      setError(errorMessage(err, "Could not start the reset"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Reset your password" description="Works for agency, creator and chatter logins.">
      {result ? (
        <Notice tone="success">
          {result === "sent"
            ? "If that email has a Starflow login, a reset link is on its way. It works for one hour."
            : "If that email has a Starflow login, a reset link was created. Email sending is not set up yet, so our support team will pass the link to you. It works for one hour."}
        </Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {error && <Notice>{error}</Notice>}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>{loading ? "Working..." : "Send reset link"}</Button>
        </form>
      )}
      <p className="mt-6 text-center text-muted-foreground">
        <Link href="/login" className="font-semibold text-brand underline-offset-2 hover:underline">Back to sign in</Link>
      </p>
    </AuthLayout>
  );
}

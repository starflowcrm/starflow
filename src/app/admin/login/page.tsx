"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogoMark } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Notice } from "@/components/ui/states";
import { adminAuthApi, setAdminToken } from "@/lib/adminApi";

export default function AdminLoginPage() {
  const router = useRouter();
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await adminAuthApi.login(secret);
      setAdminToken(data.token);
      router.push("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-app items-center justify-center px-5">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-5">
        <div>
          <LogoMark className="mb-5 h-10 w-10" />
          <h1 className="text-2xl font-semibold">Starflow admin</h1>
        </div>
        {error && <Notice>{error}</Notice>}
        <div className="space-y-1.5">
          <Label htmlFor="admin-secret">Admin secret</Label>
          <PasswordInput id="admin-secret" autoComplete="current-password" value={secret} onChange={(e) => setSecret(e.target.value)} autoFocus />
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={loading || !secret}>
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </main>
  );
}

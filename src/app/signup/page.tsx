"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AuthLayout } from "@/components/AuthLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { Notice } from "@/components/ui/states";
import { authApi, setAuthData } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [kind, setKind] = useState("agency");
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const data = await authApi.signup({ name, email, password, kind, accept_terms: accepted });
      setAuthData(data);
      router.push("/welcome");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signup failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create your account" description="For agencies and solo creators. No card needed to sign up.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Notice>{error}</Notice>}
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">How will you use Starflow?</legend>
          {[["agency", "Agency", "A team with chatters"], ["solo", "Solo creator", "Just me"]].map(([value, label, hint]) => (
            <label key={value} className={`cursor-pointer rounded-lg border p-3 ${kind === value ? "border-brand bg-accent" : "bg-card"}`}>
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
              <span className="block font-medium">{label}</span>
              <span className="block text-sm text-muted-foreground">{hint}</span>
            </label>
          ))}
        </fieldset>
        <div className="space-y-1.5">
          <Label htmlFor="name">{kind === "solo" ? "Your creator name" : "Agency name"}</Label>
          <Input id="name" autoComplete="organization" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <PasswordInput id="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        <label className="flex items-start gap-3 text-sm text-muted-foreground">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} required className="mt-0.5 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" />
          <span>
            I agree to the <Link href="/legal/terms" target="_blank" className="font-medium text-foreground underline">Terms</Link>,{" "}
            <Link href="/legal/privacy" target="_blank" className="font-medium text-foreground underline">Privacy Policy</Link> and{" "}
            <Link href="/legal/acceptable-use" target="_blank" className="font-medium text-foreground underline">Acceptable Use Policy</Link>.
          </span>
        </label>
        <Button type="submit" size="lg" className="w-full" disabled={loading}>
          {loading ? "Creating account..." : "Create account"}
        </Button>
      </form>
      <p className="mt-6 text-center text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand underline-offset-2 hover:underline">Sign in</Link>
      </p>
    </AuthLayout>
  );
}

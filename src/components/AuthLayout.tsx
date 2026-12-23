import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/Logo";

export function AuthLayout({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-app lg:grid-cols-2">
      <main className="flex flex-col px-5 pb-safe pt-safe">
        <Link href="/" className="mt-4 flex min-h-11 items-center self-start rounded-lg"><Logo /></Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mb-7 mt-1.5 text-muted-foreground">{description}</p>
          {children}
        </div>
      </main>
      <div className="relative hidden bg-indigo lg:block">
        <Image src="/art/auth-panel.webp" alt="" fill priority unoptimized sizes="50vw" className="object-cover" />
      </div>
    </div>
  );
}

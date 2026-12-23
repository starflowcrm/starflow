import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/states";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Offline", robots: { index: false } };

export default function OfflinePage() {
  return (
    <main className="flex min-h-app items-center justify-center">
      <EmptyState
        art="offline"
        title="You are offline"
        action={<a href="/inbox" className={buttonVariants()}>Try again</a>}
      >
        Starflow needs a connection to load your chats. Check your internet and try again.
      </EmptyState>
    </main>
  );
}

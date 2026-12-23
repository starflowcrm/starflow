import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, Check, ChevronDown, Images, Lock, MessageCircle, ShieldCheck, Star, Users, X, type LucideIcon,
} from "lucide-react";
import { LandingNav } from "@/components/landing/LandingNav";
import { StarField } from "@/components/landing/StarField";
import { Logo, LogoMark } from "@/components/Logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const features: { icon: LucideIcon; title: string; desc: string }[] = [
  { icon: MessageCircle, title: "One inbox for every account", desc: "Messages from all your Telegram accounts land in one place. Filter by account when you want to focus." },
  { icon: Images, title: "A vault for your media", desc: "Upload a photo or video once, sort it into folders, and send it from any chat on that account." },
  { icon: Lock, title: "Locked photos and videos", desc: "Set a price in Stars. The fan sees a blurred preview and pays in the chat to unlock it." },
  { icon: Star, title: "Stars go to your own bot", desc: "Payments run through a Telegram bot you own, so the Stars land in your bot's wallet." },
  { icon: Users, title: "Logins for your team", desc: "Give each chatter their own login instead of passing a phone around." },
  { icon: ShieldCheck, title: "Access by account", desc: "Chatters only see the accounts you assign to them. You see everything." },
];

const steps = [
  { title: "Create your account", desc: "Sign up with an email. No card needed." },
  { title: "Connect Telegram", desc: "Scan a QR code with the account you want to answer from. Add more accounts any time." },
  { title: "Set up your bot", desc: "Make a bot in BotFather and paste its token into the account's settings. Each account can have its own bot, and the setup guide walks you through it." },
  { title: "Add your team, if you have one", desc: "Create a login for each chatter and pick the accounts they can open. Working alone? Skip this." },
  { title: "Start selling", desc: "Fill your vault and send locked media straight from the inbox." },
];

const withStarflow = [
  "One inbox for all accounts",
  "A separate login for each person",
  "Upload media once, reuse it in any chat",
  "Telegram Stars payments built in",
  "Access limited to assigned accounts",
  "Search and filters across every chat",
  "Revenue, sales and reply times per account and per chatter",
  "See who handles which conversation",
  "Cancel any time from the billing page",
];

const withoutStarflow = [
  "Shared phones and shared passwords",
  "Switching between Telegram accounts all day",
  "Uploading the same video for every fan",
  "Prices and unlocks agreed by hand",
  "Everyone can open everything",
];

const faqs = [
  { q: "What is Starflow?", a: "A CRM for selling on Telegram. You manage your Telegram accounts, answer fans and sell locked photos and videos from one place." },
  { q: "Who is it for?", a: "Agencies whose chatters answer for several creators, and solo creators who run their own account. Both get the same tools on the same plan." },
  { q: "How does paid media work?", a: "You send a locked photo or video from the inbox with a price in Telegram Stars. The fan sees a blurred preview and pays inside Telegram to unlock it." },
  { q: "Do I need a Telegram bot?", a: "Yes, each Telegram account needs a bot, and you can use the same bot on several accounts. You create it in BotFather, paste its token into Starflow and attach it to your Telegram account as a Business Bot. The setup guide shows each step and takes about ten minutes." },
  { q: "How many accounts can I add?", a: "As many as you need. The first one is included in the plan and each extra account is $EXTRA a month." },
  { q: "What can my chatters see?", a: "Only the conversations of the accounts you assign to them. The owner's login sees everything." },
  { q: "Can I cancel?", a: "Yes, any time, from the billing page. You keep access until the end of the month you paid for." },
];

const muted = "text-muted-foreground";
const panel = "rounded-2xl border border-indigo-line bg-indigo-card";

function Heading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="sf-reveal mx-auto mb-10 max-w-2xl text-center md:mb-14">
      <h2 className="text-balance text-3xl font-semibold md:text-4xl">{title}</h2>
      {children && <p className={cn("mt-4 text-pretty text-base md:text-lg", muted)}>{children}</p>}
    </div>
  );
}

function CheckList({ items, className }: { items: string[]; className?: string }) {
  return (
    <ul className={cn("space-y-3", className)}>
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-olive-light" />
          {item}
        </li>
      ))}
    </ul>
  );
}

function Audience({ art, title, items, flip, children }: { art: string; title: string; items: string[]; flip?: boolean; children: React.ReactNode }) {
  return (
    <div className="sf-reveal grid items-center gap-8 md:grid-cols-2 md:gap-14">
      <Image src={`/art/${art}.webp`} alt="" width={1200} height={800} unoptimized className={cn("h-auto w-full rounded-2xl", flip && "md:order-last")} />
      <div>
        <h2 className="text-balance text-3xl font-semibold">{title}</h2>
        <p className={cn("mt-4 text-pretty text-base", muted)}>{children}</p>
        <CheckList items={items} className="mt-6 text-base" />
      </div>
    </div>
  );
}

/** A still picture of the inbox, drawn with the product's own colours. */
function InboxPreview() {
  const chats = [
    { name: "Jake M.", text: "yes, send it", unread: true },
    { name: "Tyler B.", text: "how much for the set?", unread: true },
    { name: "Alex K.", text: "good morning" },
    { name: "Noah R.", text: "thank you!" },
  ];
  return (
    <div aria-hidden="true" className="relative mx-auto mt-14 max-w-5xl select-none md:mt-20">
      <div className="overflow-hidden rounded-2xl border border-indigo-line bg-indigo-raised shadow-float">
        <div className="flex items-center gap-2 border-b border-indigo-line px-4 py-3">
          {[0, 1, 2].map((i) => <span key={i} className="h-2.5 w-2.5 rounded-full bg-salvia/30" />)}
          <span className={cn("mx-3 flex-1 rounded-md bg-paper/5 py-1 text-center text-xs", muted)}>starflowcrm.io/inbox</span>
        </div>
        <div className="flex h-[23rem] text-left md:h-80">
          <div className="hidden w-64 shrink-0 border-r border-indigo-line p-2 md:block">
            {chats.map(({ name, text, unread }, i) => (
              <div key={name} className={cn("flex items-center gap-3 rounded-lg p-2.5", i === 0 && "bg-paper/5")}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-salvia font-semibold text-indigo">{name[0]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{name}</span>
                  <span className={cn("block truncate text-xs", muted)}>{text}</span>
                </span>
                {unread && <span className="h-2 w-2 rounded-full bg-apricot" />}
              </div>
            ))}
          </div>
          <div className="flex flex-1 flex-col gap-2.5 bg-indigo-deep p-4">
            <p className="max-w-[75%] self-start rounded-2xl rounded-bl-md bg-indigo-card px-3.5 py-2">hey, what do you have in your vault?</p>
            <p className="max-w-[75%] self-end rounded-2xl rounded-br-md bg-bubble px-3.5 py-2 text-bubble-foreground">Something new from today. Want to see it?</p>
            <p className="max-w-[75%] self-start rounded-2xl rounded-bl-md bg-indigo-card px-3.5 py-2">yes, send it</p>
            <div className="flex items-center gap-3 self-end rounded-2xl rounded-br-md border border-olive/40 bg-indigo-card px-3.5 py-2.5">
              <Lock className="h-4 w-4 text-olive-light" />
              <span>
                <span className="block font-medium">Locked video</span>
                <span className={cn("block text-xs", muted)}>150 Stars to unlock</span>
              </span>
            </div>
            <div className={cn("mt-auto rounded-xl border border-indigo-line px-3.5 py-2.5", muted)}>Type a message</div>
          </div>
        </div>
      </div>
    </div>
  );
}

type Prices = { base_price: number; extra_account_price: number; included_accounts: number; commission_rate: number };
const fallbackPrices: Prices = { base_price: 29.99, extra_account_price: 4.99, included_accounts: 1, commission_rate: 0.05 };

// Prices come from the backend so the landing page can never disagree with billing.
async function loadPrices(): Promise<Prices> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/billing/prices`, { next: { revalidate: 3600 } });
    if (!res.ok) return fallbackPrices;
    const data = await res.json();
    return typeof data.base_price === "number" && typeof data.extra_account_price === "number" && typeof data.commission_rate === "number"
      ? { ...fallbackPrices, ...data } : fallbackPrices;
  } catch {
    return fallbackPrices;
  }
}

const money = (n: number) => `$${n.toFixed(2)}`;
const percent = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;

export default async function Home() {
  const prices = await loadPrices();
  const total = (accounts: number) => money(prices.base_price + Math.max(0, accounts - prices.included_accounts) * prices.extra_account_price);
  return (
    <div className="sf-landing dark relative min-h-app overflow-x-clip bg-indigo-deep text-foreground">
      <StarField />
      <LandingNav />

      <main className="relative">
        <section className="relative overflow-hidden px-5 pb-16 pt-32 md:px-6 md:pb-24 md:pt-40">
          <div aria-hidden="true" className="sf-hero-art" />
          <div className="relative mx-auto max-w-4xl text-center">
            <h1 className="text-balance text-[2.75rem] font-medium leading-[1.08] md:text-6xl lg:text-7xl">
              The ultimate <span className="sf-shimmer">Telegram CRM</span>
            </h1>
            <p className={cn("mx-auto mt-6 max-w-xl text-pretty text-lg md:text-xl", muted)}>
              Answer fans and sell locked media from one inbox, whether you run an agency or your own account.
            </p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "max-sm:w-full")}>Create your account<ArrowRight /></Link>
              <Link href="/login" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "max-sm:w-full")}>Sign in</Link>
            </div>
            <p className={cn("mt-5", muted)}>Free to sign up, no card needed. Plans start at {money(prices.base_price)} a month.</p>
          </div>
          <InboxPreview />
        </section>

        <section id="features" className="scroll-mt-16 px-5 py-20 md:px-6 md:py-28">
          <div className="mx-auto max-w-6xl">
            <Heading title="Everything you need to sell in chat">
              No more juggling phones and tabs. Every conversation, every account and all your media in one place.
            </Heading>
            <div className="sf-reveal grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, desc }) => (
                <div key={title} className={cn(panel, "sf-lift p-6")}>
                  <Icon className="h-6 w-6 text-apricot" />
                  <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                  <p className={cn("mt-1.5", muted)}>{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-indigo-raised px-5 py-20 md:px-6 md:py-28">
          <div className="mx-auto max-w-6xl space-y-20 md:space-y-28">
            <Audience
              art="land-agency"
              title="Running an agency?"
              items={["Every creator's account in one inbox", "A login for each chatter", "You choose which accounts each chatter opens"]}
            >
              Your chatters work from the browser with their own login. Nobody needs the creator&apos;s phone or password.
            </Audience>
            <Audience
              flip
              art="land-solo"
              title="On your own?"
              items={["Works on your phone and your laptop", "Your best photos and videos ready to send", "Get paid in Stars without leaving the chat"]}
            >
              You get the same inbox and vault without the team setup. Connect your account and start answering.
            </Audience>
          </div>
        </section>

        <section id="how-it-works" className="scroll-mt-16 px-5 py-20 md:px-6 md:py-28">
          <div className="mx-auto max-w-3xl">
            <Heading title="Up and running in 5 steps" />
            <ol>
              {steps.map((step, i) => (
                <li key={step.title} className="sf-reveal relative flex gap-5 pb-9 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-5 top-10 w-px bg-indigo-line" />}
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-apricot/40 bg-indigo-card font-semibold text-apricot-light">{i + 1}</span>
                  <div className="pt-1.5">
                    <h3 className="text-lg font-semibold">{step.title}</h3>
                    <p className={cn("mt-1 text-base", muted)}>{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="bg-indigo-raised px-5 py-20 md:px-6 md:py-28">
          <div className="mx-auto max-w-5xl">
            <Heading title="Starflow or doing it by hand" />
            <div className="sf-reveal grid gap-4 md:grid-cols-2">
              <div className={cn(panel, "p-6 md:p-8")}>
                <div className="mb-6 flex items-center gap-2.5 text-lg font-semibold"><LogoMark className="h-6 w-6" />With Starflow</div>
                <CheckList items={withStarflow} className="text-base" />
              </div>
              <div className="rounded-2xl border border-indigo-line p-6 md:p-8">
                <div className={cn("mb-6 text-lg font-semibold", muted)}>By hand</div>
                <ul className={cn("space-y-3 text-base", muted)}>
                  {withoutStarflow.map((item) => (
                    <li key={item} className="flex items-start gap-2.5"><X className="mt-1 h-4 w-4 shrink-0" />{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section id="pricing" className="scroll-mt-16 px-5 py-20 md:px-6 md:py-28">
          <div className="mx-auto max-w-5xl">
            <Heading title="Simple pricing">One plan for everyone. Add accounts as you grow.</Heading>
            <div className="sf-reveal grid gap-4 md:grid-cols-3">
              <div className={cn(panel, "flex flex-col border-apricot/50 p-6")}>
                <h3 className="font-sans text-base font-medium">Monthly plan</h3>
                <p className="mt-2"><span className="font-display text-4xl font-semibold">{money(prices.base_price)}</span> <span className={muted}>a month</span></p>
                <p className={cn("mb-5 mt-1", muted)}>Includes 1 Telegram account</p>
                <CheckList items={["Inbox and vault", "Logins for your team", "Monthly fee is added to your credit balance"]} className="mb-6" />
                <Link href="/signup" className={cn(buttonVariants(), "mt-auto w-full")}>Get started</Link>
              </div>
              <div className={cn(panel, "p-6")}>
                <h3 className="font-sans text-base font-medium">Extra accounts</h3>
                <p className="mt-2"><span className="font-display text-4xl font-semibold">{money(prices.extra_account_price)}</span> <span className={muted}>each a month</span></p>
                <p className={cn("mb-5 mt-1", muted)}>For every account after the first</p>
                <dl className="space-y-2.5">
                  {[1, 5, 10, 25].map((n) => [n === 1 ? "1 account" : `${n} accounts`, total(n)]).map(([label, price]) => (
                    <div key={label} className="flex justify-between"><dt className={muted}>{label}</dt><dd className="tabular-nums">{price}/mo</dd></div>
                  ))}
                </dl>
              </div>
              <div className={cn(panel, "p-6")}>
                <h3 className="font-sans text-base font-medium">Sales commission</h3>
                <p className="mt-2"><span className="font-display text-4xl font-semibold">{percent(prices.commission_rate)}</span> <span className={muted}>of paid media</span></p>
                <p className={cn("mb-5 mt-1", muted)}>Taken from your credit balance</p>
                <CheckList items={["Stars go directly to your bot", "Taken automatically on each sale", "Top up when your balance runs low"]} />
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="scroll-mt-16 bg-indigo-raised px-5 py-20 md:px-6 md:py-28">
          <div className="mx-auto max-w-3xl">
            <Heading title="Common questions" />
            <div className="divide-y divide-indigo-line border-y border-indigo-line">
              {faqs.map(({ q, a }) => ({ q, a: a.replace("$EXTRA", money(prices.extra_account_price)) })).map(({ q, a }) => (
                <details key={q} className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded py-4 text-base font-medium [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform group-open:rotate-180", muted)} />
                  </summary>
                  <p className={cn("pb-5 pr-8 text-base", muted)}>{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="px-5 py-24 text-center md:py-32">
          <LogoMark className="mx-auto h-12 w-12" />
          <h2 className="mx-auto mt-6 max-w-xl text-balance text-3xl font-semibold md:text-4xl">Put your Telegram chats in one place</h2>
          <Link href="/signup" className={cn(buttonVariants({ size: "lg" }), "mt-8")}>Create your account<ArrowRight /></Link>
        </section>
      </main>

      <footer className="relative border-t border-indigo-line px-5 py-10 pb-safe md:px-6">
        <div className={cn("mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4", muted)}>
          <Logo className="text-foreground" />
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6">
            {[["#features", "Features"], ["#pricing", "Pricing"], ["/docs", "Help"], ["/legal/terms", "Terms"], ["/legal/privacy", "Privacy"], ["/legal/refunds", "Refunds"], ["/legal/acceptable-use", "Acceptable use"], ["/login", "Sign in"], ["/signup", "Sign up"]].map(([href, label]) => (
              <Link key={href} href={href} className="flex min-h-11 items-center hover:text-foreground">{label}</Link>
            ))}
          </nav>
          <p className="w-full pb-6 text-xs">© 2026 Starflow. Starflow is not affiliated with Telegram.</p>
        </div>
      </footer>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Bot Setup Guide — Starflow",
  description:
    "How to create a Telegram bot, add its token to Starflow, and connect it as a Business Bot so you can send locked media for Stars.",
};

const card =
  "bg-white/70 dark:bg-white/5 backdrop-blur-xl border border-white/30 dark:border-white/10 rounded-xl shadow-lg dark:shadow-none";

function Step({
  n,
  title,
  time,
  children,
}: {
  n: number;
  title: string;
  time: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${card} p-6`}>
      <div className="flex items-start gap-4">
        <div className="shrink-0 w-8 h-8 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-semibold flex items-center justify-center shadow-md">
          {n}
        </div>
        <div className="flex-1 min-w-0 space-y-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {title}
            </h2>
            <span className="text-xs text-slate-400 dark:text-white/40">{time}</span>
          </div>
          {children}
        </div>
      </div>
    </section>
  );
}

function Note({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn";
  title: string;
  children: React.ReactNode;
}) {
  const tones = {
    info: "bg-blue-100/70 dark:bg-blue-400/10 border-blue-200 dark:border-blue-400/20 text-blue-900 dark:text-blue-200",
    warn: "bg-amber-100/70 dark:bg-amber-400/10 border-amber-200 dark:border-amber-400/20 text-amber-900 dark:text-amber-200",
  };
  return (
    <div className={`text-sm rounded-lg border px-3 py-2.5 space-y-1 ${tones[tone]}`}>
      <p className="font-semibold">{title}</p>
      <div className="opacity-90 space-y-1.5">{children}</div>
    </div>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-white/10 text-slate-800 dark:text-white/90 text-[0.85em] font-mono break-all">
      {children}
    </code>
  );
}

const body = "text-sm text-slate-600 dark:text-white/60 leading-relaxed";
const list = `${body} list-disc pl-5 space-y-1.5`;

export default function BotSetupGuidePage() {
  return (
    <div className="min-h-screen">
      <div className="bg-white/70 dark:bg-white/5 backdrop-blur-xl border-b border-slate-200/70 dark:border-white/10 px-6 py-4 shadow-sm dark:shadow-none">
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <Link
            href="/accounts"
            className="text-slate-400 dark:text-white/50 hover:text-slate-600 dark:hover:text-white text-sm transition-colors"
          >
            &larr; Accounts
          </Link>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            Bot Setup Guide
          </h1>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-8 space-y-5">
        <section className={`${card} p-6 space-y-3`}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            What this bot is for
          </h2>
          <p className={body}>
            Starflow sends <strong className="font-semibold text-slate-700 dark:text-white/80">locked media</strong> through
            your own Telegram bot. A locked photo or video arrives blurred, and the fan pays in
            Telegram Stars to unlock it. The Stars land in your bot&apos;s wallet.
          </p>
          <p className={body}>
            Telegram will not let a bot send paid media into your personal chats unless that bot
            is attached to your account as a <strong className="font-semibold text-slate-700 dark:text-white/80">Business Bot</strong>.
            That is the part people miss. Pasting a token into Starflow is only half of it. The
            other half happens inside the Telegram app, in step 3.
          </p>
          <p className={body}>Whole thing takes about ten minutes.</p>
        </section>

        <section className={`${card} p-6 space-y-3`}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Before you start
          </h2>
          <ul className={list}>
            <li>
              The Telegram app on your phone or desktop, signed in as the account whose chats you
              want to sell into.
            </li>
            <li>
              <strong className="font-semibold text-slate-700 dark:text-white/80">
                No Telegram Premium required.
              </strong>{" "}
              Connecting a chatbot is free on every account. Most other Telegram Business features
              are Premium-only, but this one is not.
            </li>
            <li>A Starflow login with the agency role, which is what lets you reach Settings.</li>
          </ul>
          <Note tone="warn" title="One bot covers your whole workspace">
            <p>
              You set the token on an individual account&apos;s Settings page, but it saves against
              your agency, not that one account. Every account and every chatter in your workspace
              shares this one bot. Setting it twice on two accounts does not create two bots, the
              second save just overwrites the first.
            </p>
          </Note>
        </section>

        <Step n={1} title="Create the bot in BotFather" time="about 2 minutes">
          <ol className={`${body} list-decimal pl-5 space-y-1.5`}>
            <li>
              Open Telegram and search for <Code>@BotFather</Code>. Use the one with the blue
              verified check.
            </li>
            <li>
              Send <Code>/newbot</Code>.
            </li>
            <li>
              Give it a display name. Fans see this, so use the creator&apos;s name rather than
              something internal.
            </li>
            <li>
              Give it a username. It has to be unique across all of Telegram and it has to end in{" "}
              <Code>bot</Code>, for example <Code>skylarvipbot</Code>.
            </li>
            <li>
              BotFather replies with a token that looks like{" "}
              <Code>8123456789:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx</Code>. Copy the whole thing,
              including the digits before the colon.
            </li>
          </ol>
          <Note tone="warn" title="Treat the token like a password">
            <p>
              Anyone holding it can send messages as your bot and can drain the Stars wallet. Do
              not paste it into group chats or screenshots. If it leaks, send{" "}
              <Code>/revoke</Code> to BotFather, then put the fresh token into Starflow. Revoking
              kills the old token immediately, so locked media stops working until you update it.
            </p>
          </Note>
        </Step>

        <Step n={2} title="Add the token to Starflow" time="about 1 minute">
          <ol className={`${body} list-decimal pl-5 space-y-1.5`}>
            <li>
              Go to <strong className="font-semibold text-slate-700 dark:text-white/80">Accounts</strong>,
              pick any account, then open{" "}
              <strong className="font-semibold text-slate-700 dark:text-white/80">Settings</strong>.
            </li>
            <li>
              Find the <strong className="font-semibold text-slate-700 dark:text-white/80">Bot for Locked Media</strong>{" "}
              panel.
            </li>
            <li>
              Paste the token into <strong className="font-semibold text-slate-700 dark:text-white/80">Bot Token</strong>.
            </li>
            <li>
              Leave{" "}
              <strong className="font-semibold text-slate-700 dark:text-white/80">Business Connection ID</strong>{" "}
              empty. It fills itself in during step 3. Typing something in there by hand is the
              most common way people break this.
            </li>
            <li>
              Click <strong className="font-semibold text-slate-700 dark:text-white/80">Save Bot Settings</strong>.
            </li>
          </ol>
          <Note tone="warn" title="Saved does not mean working yet">
            <p>
              Starflow stores the token without testing it, so a typo still shows a green
              confirmation. The real proof comes at the end of step 4, when the Business
              Connection ID appears on its own. Until that field is populated, assume it is not
              connected.
            </p>
          </Note>
        </Step>

        <Step n={3} title="Attach the bot to your Telegram account" time="about 3 minutes">
          <p className={body}>
            This part happens inside the Telegram app, not in Starflow. Do it on the account whose
            chats you are selling into.
          </p>
          <ol className={`${body} list-decimal pl-5 space-y-1.5`}>
            <li>
              Open Telegram and go to{" "}
              <strong className="font-semibold text-slate-700 dark:text-white/80">
                Settings, then Telegram Business, then Chatbots
              </strong>
              .
            </li>
            <li>
              Type your bot&apos;s username, the one you picked in step 1, and select it.
            </li>
            <li>
              Choose which chats it covers. <Code>All Chats</Code> is what you normally want. You
              can exclude specific people if you need to.
            </li>
            <li>
              Turn on the permission that lets the bot{" "}
              <strong className="font-semibold text-slate-700 dark:text-white/80">reply to and manage messages</strong>.
              Without it Telegram refuses to send the paid media and your chatters will see an
              error when they try.
            </li>
            <li>Save.</li>
          </ol>
          <Note tone="info" title="No Telegram Business menu?">
            <p>
              Almost always an outdated app. Update Telegram to the current version, fully close it
              and reopen, then look again. You do not need Premium for this screen, so do not buy a
              subscription trying to make it appear.
            </p>
          </Note>
        </Step>

        <Step n={4} title="Confirm it actually connected" time="about 1 minute">
          <p className={body}>
            The moment you save in step 3, your bot messages you{" "}
            <strong className="font-semibold text-slate-700 dark:text-white/80">
              Business Bot connected
            </strong>{" "}
            along with your connection ID. Starflow writes that ID down automatically.
          </p>
          <p className={body}>
            Go back to the Settings page and reload it. The Business Connection ID field should now
            be filled in. That is the only reliable sign the whole chain is live, so check it
            rather than trusting the green save banner.
          </p>
          <Note tone="info" title="Bot never messaged you?">
            <p>
              Telegram blocks bots from opening a conversation first. If you have never messaged
              this bot, open its chat, press <Code>Start</Code>, then toggle the chatbot off and
              back on in Telegram Business, then Chatbots.
            </p>
            <p>
              The missing message alone is harmless. The connection can be fine even when the DM
              fails. Judge it by whether the Business Connection ID filled in, not by the DM.
            </p>
          </Note>
        </Step>

        <section className={`${card} p-6 space-y-3`}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Sending your first locked media
          </h2>
          <p className={body}>
            Open a conversation in the Inbox, attach the photo or video, set a Star price, and
            send. The fan sees a blurred preview and unlocks it by paying.
          </p>
          <ul className={list}>
            <li>Photos and videos only. Voice notes, documents and GIFs are not supported.</li>
            <li>Price has to be between 1 and 10,000 Stars.</li>
            <li>Send one to your own second account first and confirm the blur and the unlock.</li>
          </ul>
        </section>

        <section className={`${card} p-6 space-y-3`}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Getting paid out
          </h2>
          <p className={body}>
            Stars accumulate in the bot&apos;s wallet, not in your personal Telegram balance. To
            cash out, message BotFather, choose your bot, and open the monetization section, which
            walks you through withdrawal via Fragment.
          </p>
          <ul className={list}>
            <li>Telegram holds each Star for 21 days after it is earned before it can be withdrawn.</li>
            <li>You need a balance of at least 1,000 Stars to start a withdrawal.</li>
            <li>Payouts settle in TON through Fragment, so you need a TON wallet connected there.</li>
            <li>
              Because of the 21 day hold, your withdrawable balance is normally lower than your
              total balance. That gap is expected, not a bug.
            </li>
          </ul>
        </section>

        <section className={`${card} p-6 space-y-4`}>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            When something is wrong
          </h2>

          <div className="space-y-3">
            <div>
              <p className="text-sm font-semibold text-slate-700 dark:text-white/80">
                Business Connection ID never fills in
              </p>
              <p className={body}>
                Most likely the token has a typo, so re-copy it from BotFather and save again.
                Otherwise the bot was never added under Telegram Business, then Chatbots, or it got
                switched off there. Starflow retries quietly in the background, so give it a minute
                after saving before you judge it.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-700 dark:text-white/80">
                Bot token not configured. Set it in Accounts settings.
              </p>
              <p className={body}>
                Your workspace has no token stored at all. Redo step 2. Worth knowing that clearing
                the field on any account clears it for everyone.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-700 dark:text-white/80">
                Telegram API error when sending locked media
              </p>
              <p className={body}>
                This is Telegram talking, not Starflow, and the text after the colon is its reason.
                Usually the bot is missing the reply and manage permission from step 3, or the
                price is outside the 1 to 10,000 range.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-700 dark:text-white/80">
                Everything looks right but it still will not connect
              </p>
              <p className={body}>
                Check that this token is not in use anywhere else. A bot token only works in one
                system at a time, so an old automation or a leftover webhook elsewhere will quietly
                fight Starflow for the connection and neither side wins. Use a fresh bot for
                Starflow and the conflict disappears.
              </p>
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-700 dark:text-white/80">
                It worked before and suddenly stopped
              </p>
              <p className={body}>
                Usually the token was revoked or regenerated in BotFather, or the chatbot got
                switched off under Telegram Business. Check those two, in that order.
              </p>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap gap-3 pb-4">
          <Link
            href="/accounts"
            className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 transition-colors shadow-md"
          >
            Go to Accounts
          </Link>
          <Link
            href="/inbox"
            className="inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-white/60 hover:text-slate-900 dark:hover:text-white border border-slate-200/70 dark:border-white/10 bg-white/50 dark:bg-white/5 transition-colors"
          >
            Open Inbox
          </Link>
        </div>
      </div>
    </div>
  );
}

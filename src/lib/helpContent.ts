export interface HelpPage {
  slug: string;
  title: string;
  description: string;
  sections: { heading: string; body: string[]; steps?: string[] }[];
}

export const HELP_PAGES: HelpPage[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    description: "From a new login to your first paid unlock.",
    sections: [
      {
        heading: "The short version",
        body: ["Starflow puts your Telegram chats in one inbox, lets a team answer them, and sells locked photos and videos for Telegram Stars. Setup takes about fifteen minutes."],
        steps: [
          "Connect a Telegram account (Accounts, then Connect account).",
          "Set up the bot that delivers locked media (see the Bot setup guide).",
          "Upload your first photo or video to the vault and give it a price.",
          "Agencies: add your chatters and pick which accounts each one may answer.",
          "Activate your plan on the Billing page.",
        ],
      },
      {
        heading: "Solo creators",
        body: [
          "If you work alone you can skip the chatters step. Pick Solo creator when you sign up, or change it later in Settings. The Get started page then shows the shorter list.",
          "Starflow installs on your phone like an app: open it in your phone browser and use Add to Home Screen.",
        ],
      },
      {
        heading: "Where to find your progress",
        body: ["The Get started page (under More on phones) ticks each step off as you finish it."],
      },
    ],
  },
  {
    slug: "connecting-accounts",
    title: "Connecting Telegram accounts",
    description: "QR code, phone number, and when to use a proxy.",
    sections: [
      {
        heading: "With a QR code",
        body: ["Best when the Telegram app is on a different device from the one showing Starflow."],
        steps: [
          "In Starflow open Accounts and choose Connect account, then QR code.",
          "On the phone open Telegram, Settings, Devices, Link Desktop Device.",
          "Point the camera at the code. Codes expire quickly; Starflow shows a fresh one when that happens.",
          "If the account has two-step verification, type that password when Starflow asks.",
        ],
      },
      {
        heading: "With a phone number",
        body: ["Best when you only have one phone. On phones Starflow offers this way first."],
        steps: [
          "Choose Phone number and type the number with its country code.",
          "Telegram sends a login code inside the Telegram app (not by SMS in most cases). Type it into Starflow.",
          "If the account has two-step verification, type that password too.",
        ],
      },
      {
        heading: "Proxies",
        body: [
          "Each account can use its own proxy, set on the account's page. A proxy makes Telegram see that account from a steady location of its own, which matters when one team runs many accounts.",
          "One or two accounts usually work fine without a proxy. If you use one, keep the same proxy for the same account.",
        ],
      },
      {
        heading: "If an account shows as disconnected",
        body: ["Telegram ended the session, often because someone pressed Terminate in Telegram's Devices list. Connect the account again the same way; your chats and vault stay in place."],
      },
    ],
  },
  {
    slug: "vault",
    title: "Vault and locked media",
    description: "Store photos and videos once, sell them many times.",
    sections: [
      {
        heading: "What the vault is",
        body: ["Each Telegram account has its own vault of photos and videos. You upload a file once, give it a name and a default price in Stars, and sort it into folders."],
      },
      {
        heading: "Sending locked media",
        body: ["In a conversation choose the locked media button, pick an item from the vault, check the price and send. The fan sees a blurred preview and pays in Telegram Stars to open it."],
        steps: [
          "Locked media is delivered by your bot, so the bot must be set up first (see Bot setup).",
          "You can change the price for one send without changing the default.",
          "When the fan pays, the sale shows in the conversation and in Analytics.",
        ],
      },
      {
        heading: "Asking for a tip",
        body: ["A tip request asks the fan for Stars with no photo or video attached. In a conversation choose Request a tip (the hand with coins, next to the locked media button), set the amount from 1 to 10,000 Stars, add a note if you like and send."],
        steps: [
          "The fan gets a normal message from the account with a pay link. Tapping it opens the Stars payment in Telegram.",
          "In the chat it shows as Tip request with the amount, and changes to Paid when the fan pays.",
          "To keep one at the top of the chat, tick Pin this tip request when you send it, or tap Pin at the top of the chat on any tip request. It is pinned for you and the fan, with no notification, and Starflow shows it in a bar above the chat. One per chat: pinning another takes the old one down.",
          "While a tip request is pinned the fan can pay it again and again, and each payment counts as its own tip. Unpin it to stop that. A tip request that is not pinned can be paid once.",
          "Tips are paid through the account's bot, so the bot must be set up first (see Bot setup). The Stars land in the bot's balance.",
          "The fan can see the bot's name when they pay, so give the bot a name and picture that suit the creator. To change them, message @BotFather and send /setname or /setuserpic.",
          "Analytics shows tips on their own line next to locked media, for each account and each chatter. The chatter who sent the request gets the credit.",
        ],
      },
      {
        heading: "Tip look: choosing how a tip request looks",
        body: ["A tip look is a ready-made design for the tip request: the picture, the wording, the line the fan taps and the emoji. Open Settings, then Tip look, to see every look the way the fan sees it."],
        steps: [
          "Default for the whole agency: the look every creator account uses, and the one new accounts start on.",
          "Per creator account: give one creator a different look. Leave it on Follow the agency default to inherit.",
          "The Request a tip sheet opens on the default of that account. A chatter can pick another look for one send, unless the owner turns on Lock the look for chatters.",
          "Make my own: start from any look, change the wording, the default amount, the menu amounts, and upload your own card or thank-you picture (JPG or PNG). Save it for every account or for one creator only.",
          "Each look says what it needs. For example the Unlock box needs the bot connected and allowed to reply, and the fan must have written in the last 24 hours. The Invoice card needs inline mode on for the bot.",
          "If an account cannot send the chosen look, Starflow sends the Clean line instead and tells you why in plain words. The fan still gets a working tip request.",
          "A pinned tip request uses the same look. Analytics will show which look was used for each tip.",
        ],
      },
      {
        heading: "Good to know",
        body: [
          "Files in the vault are stored on Starflow's server. Keep your own originals as well; the vault is a working copy, not your only backup.",
          "Chatters can use the vault of the accounts they are assigned to.",
        ],
      },
    ],
  },
  {
    slug: "chatters",
    title: "Chatters and permissions",
    description: "Give each team member their own login and their own accounts.",
    sections: [
      {
        heading: "Adding a chatter",
        body: ["Only the agency login can add chatters."],
        steps: [
          "Open Chatters and choose Add chatter.",
          "Give a name, an email and a first password, and pass those on to the person.",
          "Tick the Telegram accounts this chatter may answer.",
        ],
      },
      {
        heading: "What a chatter can and cannot do",
        body: [
          "A chatter sees the inbox and vault of their assigned accounts only. They can reply, send media and send locked media.",
          "A chatter cannot see billing, cannot add or remove accounts, and cannot see other chatters.",
          "A chatter can change their own password in Settings.",
        ],
      },
      {
        heading: "When someone leaves",
        body: ["Switch the chatter off or remove them on the Chatters page. They are signed out at once. The agency's activity log in Settings keeps a record of who was added, changed and removed."],
      },
      {
        heading: "Seeing who does what",
        body: ["Analytics shows each chatter's messages, active hours, sales and typical reply time, grouped by the accounts they work on."],
      },
      {
        heading: "Working a chat together",
        body: [
          "Team notes: the notebook button at the top of a chat opens private notes. Each note shows who wrote it and when. Tap a teammate's name under the note to mention them; they get a notice in their inbox. Fans never see notes.",
          "Hand over: in the same place you can give the chat to a teammate with a note about where things stand. A chatter can hand over a chat that is theirs or nobody's; the owner can hand over any chat.",
          "Someone else is typing: if a teammate types in the chat you have open, a warning shows above the message box so the fan does not get two answers.",
          "Snooze: in the three dots menu on a chat, pick a time. The chat leaves your list and comes back on top when the time is up. It is only a reminder for you. It never sends anything.",
          "Unread is per person: opening a chat clears the unread badge for you only. Your teammates keep theirs until they open it.",
          "Online and typing: a green dot means Telegram says the fan is online right now, and the chat header shows when the fan is typing. Starflow only shows what Telegram already tells your account, and fans who hide their status never show as online. Starflow never shows the fan that you are typing.",
          "Fan details: the fan panel has your agency's own fields, starting with Birthday. The owner can add more, and filters can use them.",
          "On a phone: swipe a chat left to archive it and right to mark it unread. The plus button next to the message box has locked media, tip request, scripts and files.",
        ],
      },
    ],
  },
  {
    slug: "billing",
    title: "Billing and credits",
    description: "The monthly plan, the credit balance and how to cancel.",
    sections: [
      {
        heading: "The monthly plan",
        body: ["The plan covers Starflow and one Telegram account, with a smaller monthly amount for each extra account. The Billing page always shows the current prices and your own monthly total."],
      },
      {
        heading: "Credits and commission",
        body: [
          "Starflow takes a small commission on each paid unlock. It is taken from your credit balance, not from your card, so you top the balance up in advance.",
          "The Billing page lists every top-up and every commission line, and warns you when the balance runs low.",
        ],
      },
      {
        heading: "Changing your card, invoices and cancelling",
        body: [
          "Manage payment opens the secure Stripe page where you update your card and download invoices.",
          "You can cancel at any time on the Billing page. The plan keeps working until the end of the period you already paid for.",
        ],
      },
    ],
  },
  {
    slug: "faq",
    title: "Frequently asked questions",
    description: "Short answers to the things people ask first.",
    sections: [
      { heading: "Do fans see that I use Starflow?", body: ["No. Messages arrive from your own Telegram account exactly as if you typed them in Telegram."] },
      { heading: "Can I still use the Telegram app?", body: ["Yes. Starflow is an extra session, like Telegram Desktop. Messages you send from the Telegram app show up in Starflow too."] },
      { heading: "What are Telegram Stars?", body: ["Telegram's own way for fans to pay inside the app. Fans buy Stars in Telegram and spend them to open your locked media. Telegram pays Stars out to the bot owner under its own rules."] },
      { heading: "Why do I need a bot?", body: ["Telegram only lets bots sell paid media. Your bot works in the background of your chats; fans keep talking to your account.", "Fans can see the bot's name when they pay with Stars, and its picture and @username can show next to it. Give the bot a name and profile picture that suit the creator, for example the creator's name, not a test name or your agency's name. To change them, message @BotFather and send /setname or /setuserpic."] },
      { heading: "Does it work on my phone?", body: ["Yes. Open Starflow in your phone browser and add it to your home screen. You can turn on notifications for new messages."] },
      { heading: "Can I get my data out?", body: ["Yes. Settings has a Download my data button, and you can ask for your account to be deleted there too."] },
    ],
  },
  {
    slug: "troubleshooting",
    title: "Troubleshooting",
    description: "What to check when something does not work.",
    sections: [
      { heading: "New messages do not appear", body: ["Look at the connection dot in the inbox. If it says Offline, check your internet and wait a few seconds; it reconnects on its own. If one account is silent, open Accounts and check that it still shows as connected."] },
      { heading: "The login code never arrives", body: ["Telegram sends the code as a message inside the Telegram app from the official Telegram chat. Check there first. If you asked for several codes in a row, wait a few minutes before trying again."] },
      { heading: "Locked media will not send", body: ["Check the three things in the Bot setup guide: the bot token is saved, the bot is connected to the account as a Business bot, and the bot is allowed to reply to messages."] },
      { heading: "A file will not upload to the vault", body: ["Very large videos can time out on a weak connection. Try on Wi-Fi, or trim the video. Photos and videos are the supported types."] },
      { heading: "I forgot my password", body: ["Use Forgot password on the sign-in page. Chatters can use it as well."] },
      { heading: "I am signed out again and again", body: ["Someone changed the password or pressed Log out everywhere. Sign in again; if you did not expect it, change your password in Settings."] },
    ],
  },
];

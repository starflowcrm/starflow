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
        heading: "Home",
        body: [
          "The owner lands on Home after signing in, and the logo brings you back to it. It shows what you earned today, in the last 7 days and in the last 30 days, each against the period before. The numbers follow the same rules as Analytics (Earned, refunds out), so the two pages always agree.",
          "Under the money is every account in one list: connected or not, unread chats, and what it earned. Accounts that are down and accounts with unread chats come first. Tap an account to open the inbox on it. Needs attention lists chats waiting for an answer, accounts that are not connected and bots with a problem, each with a link to where it is fixed.",
          "Chatters do not have Home. They land on the inbox and never see agency money.",
        ],
      },
      {
        heading: "The inbox with several accounts",
        body: [
          "With more than one account the inbox opens on All accounts: every chat you may see in one list, and each row says which account it came in on (via the account's name). Views, sort, search and Select work the same there. A reply always leaves from the chat's own account.",
          "To work one account, pick it at the top of the list. From 6 accounts on that is a picker you can search, with unread accounts first and accounts that are not connected marked. All accounts is the first line of the picker. Starflow remembers your choice until you close the tab.",
          "Under your own messages one grey tick means sent and not read yet, and two blue ticks mean the fan has read it. Hover over a tick, or tap it, to see that in words.",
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
        body: ["In a conversation choose the locked media button. Step 1 is the vault of that chat's account: pick an item with one tap. Step 2 shows what you picked with its price and a caption box; check it and send. The fan sees a blurred preview and pays in Telegram Stars to open it."],
        steps: [
          "Folders are listed the way they are on the vault page, with subfolders under their parent. Opening a folder also shows what is in its subfolders. On a phone the folders are behind the Folder button.",
          "Search looks in every folder and says which folder each hit is in. You can show only photos or only videos, and sort by newest, oldest, name or price.",
          "An item says \"Sent to this fan\" or \"Bought by this fan\" when this fan already got it in this chat. It is only a note: you can still send it again.",
          "The eye on an item opens a bigger look before you choose. A video plays there when Starflow's server has its copy; otherwise you see the small preview.",
          "Upload new, at the top, sends a file from your device instead. One item goes out per send.",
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
          "Open Chatters & Teams and choose Add chatter.",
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
        heading: "Teams",
        body: [
          "Under Chatters & Teams, on the Teams & pay tab, the owner groups chatters into teams. A chatter is on one team at a time.",
          "A team can be given accounts. Every member can then open those accounts, on top of any account given to them by hand on the Chatters tab. Taking a chatter off the team takes back only what the team gave.",
          "The team name is also the Team filter in Analytics.",
        ],
      },
      {
        heading: "Commission",
        body: [
          "A sale counts for the chatter who sent the message the fan paid for. Refunded sales are left out. Sales with no sender, such as menus, games and channel income, earn no commission. Stars are turned into dollars at the same rate as everywhere else in Starflow.",
          "A chatter can have their own rate. A team can have a rate too, and is paid in one of two ways. Each on their own sales: every member earns the rate on what they sold, using their own rate if they have one and the team's if not. One shared pot: the team's sales are added up, the team rate makes one pot, and the pot is split equally among the members who are turned on.",
          "The Teams & pay tab of Chatters & Teams shows what every chatter is owed for a week, a month or any dates. It uses the rates as they are set now and keeps no history of rates, so set a rate before you look at the period it is for. Starflow shows the figure; paying it is done outside Starflow.",
          "Each chatter has a My pay page with their own sales, their commission and how it was worked out. A chatter never sees another chatter's sales. On a shared pot team they see the team total, since their share comes from it.",
        ],
      },
      {
        heading: "When someone leaves",
        body: ["Switch the chatter off or remove them under Chatters & Teams, on the Chatters tab. They are signed out at once. The agency's activity log in Settings keeps a record of who was added, changed and removed."],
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
          "On a computer: Alt + Up or Down opens the chat above or below, Ctrl + K (Cmd + K on a Mac) jumps to search, and Esc in the search box clears it.",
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
        heading: "Credits and the Starflow fee",
        body: [
          "Starflow takes a small fee on each paid unlock, the Starflow fee. It is taken from your credit balance, not from your card, so you top the balance up in advance. Commission, on the other hand, always means what you pay your chatters.",
          "The Billing page lists every top-up and every Starflow fee, and warns you when the balance runs low.",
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
    slug: "scripts",
    title: "Scripts",
    description: "Premade messages, step by step sequences, A/B tests and answers to common questions.",
    sections: [
      {
        heading: "What a script is",
        body: [
          "A script is a message you wrote ahead of time. Your old saved replies are now scripts and their / shortcuts still work. You find them all under Scripts & Games in the menu, on the Scripts tab (on a phone: More, then Scripts & Games).",
          "A script never sends itself. Picking one only fills the message box for the fan you have open. You read it, change it if you like, and press send. Starflow does not schedule messages and does not send to many fans at once.",
        ],
      },
      {
        heading: "Using a script in a chat",
        body: ["Starflow fills in the fan's details before you see the message, so what is in the box is what the fan gets."],
        steps: [
          "Type / in the message box, or tap the lightning button, and search by shortcut, words or folder.",
          "Tap the script. Its words land in the message box with the fan's name and the other details filled in.",
          "Look above the box: Starflow warns you if this fan already got this script or already bought the item that goes with it.",
          "Change what you like and press send.",
        ],
      },
      {
        heading: "Details and wordings",
        body: [
          "Write {fan_name}, {nickname}, {creator_name}, {greeting} or {last_purchase} where the detail should go. For a fan field you made, write {field:Birthday}. Add a fallback after a bar for when the detail is empty: {nickname|you}.",
          "Write several wordings in one go with {Hey|Hi|Hello}. Starflow picks one each time, so your messages do not all read the same.",
          "A script can go with locked media from the vault or a tip request, with a fixed amount in Stars or one you set when you send. Starflow shows a button above the box that opens locked media or the tip request with the item, the amount and your words already filled in. You check it and send.",
          "A script can also go with a free photo or video from the vault. A button above the box sends it together with the words in the box, to this one fan, when you tap it.",
          "To keep a good answer you already sent: hold the message on a phone, or point at it on a computer, and pick Save as FAQ answer. Type what the fan asked and save. People who may edit scripts see this.",
          "To see a script with this fan's details filled in before you use it, tap the eye next to it in the Scripts list (Scripts & Games, Scripts tab). Nothing is sent from the preview.",
          "On a computer, a sequence with more than one step shows a map at the top of the builder: one box per step, with the paths side by side. Click a box to jump to that step.",
          "To change the order of scripts on a phone, use the small up and down arrows on each row. On a computer, drag the row.",
        ],
      },
      {
        heading: "Sequences and paths",
        body: [
          "A sequence is a list of steps for one fan, such as hello, tease, offer, thank you. Start it from the scripts list in a chat. Starflow remembers where each fan is and shows it above the message box: Step 2 of 4 and what comes next.",
          "Tap Load next step to put the next message in the box. You send it yourself. You can pause, skip a step, restart or stop the sequence for that fan at any time.",
          "A step can split into paths: paid, did not pay, said yes, said no, asked the price, went quiet. After that step Starflow asks which way the fan went. It knows whether the fan paid and suggests that path; the others you pick with one tap.",
          "A step can carry a note for the chatter, such as wait for a reply first. The fan never sees notes.",
        ],
      },
      {
        heading: "A/B tests",
        body: [
          "Give a step two or more versions and Starflow takes turns between them. For each version it counts how often it was sent, how often the fan replied, how often the fan unlocked, and the Stars earned per send.",
          "When one version is clearly better, open the script and tap Declare winner. The other versions are retired and the winner is used from then on. Test again puts a version back in.",
        ],
      },
      {
        heading: "FAQ answers",
        body: [
          "An FAQ answer is a script tied to a question, such as Do you do calls? When a fan's newest message asks it, Starflow shows your answer above the message box. Tap Use to put it in the box, or Not now. It is never sent for you.",
          "Common questions (under Scripts & Games, on the Scripts tab) looks through the last 90 days of your own chats, groups the questions fans ask most, and shows the answers your team gave most. Tap Save as FAQ answer to keep one. This is done by matching words on Starflow's own server. Fan messages are not sent to any outside service.",
        ],
      },
      {
        heading: "Creators, team and history",
        body: [
          "A script is for every creator in the agency or for one creator only. Chatters see the agency-wide scripts plus those of the creators they work on. Copy to a creator makes a copy for another creator.",
          "Creator voice holds notes on how each creator writes: tone, emojis, things she never says. Chatters see them above the message box under Her voice.",
          "The owner can always edit scripts. Under Who can edit the owner ticks the chatters who may also write and change them. Everyone else can use scripts and mark their own favorites.",
          "Every save keeps the earlier version. Open a script, tap History and Restore to go back.",
          "The library starts empty: every script in it is one your agency wrote or imported.",
          "Import takes pasted messages or a CSV file. Export downloads the whole library as a CSV file.",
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
  {
    slug: "how-fans-pay",
    title: "How fans can pay you on Telegram",
    description: "Private chat, channel, group: what you can sell, where the Stars land, who can withdraw.",
    sections: [
      {
        heading: "The one thing to know",
        body: [
          "Telegram keeps a separate Stars balance for each bot, each channel and each creator account. Where a fan pays decides which balance the Stars land in. They never move between balances on their own.",
          "The Channels page in Starflow shows every balance in three groups (Accounts, Bots, Channels), each with its own subtotal, and what each bot has earned and withdrawn.",
        ],
      },
      {
        heading: "In a private chat",
        body: [
          "Locked photos and videos, tip requests and invoices are sent by your bot through the creator's business connection. The fan pays Stars and Telegram delivers. The Stars land in the bot's balance.",
          "Paid messages: a creator account can charge Stars for each message a stranger sends. That is a Telegram setting on the account itself (Privacy, Messages). Telegram keeps 15% and the rest lands in the creator account's own balance. Starflow shows that balance but does not change the setting.",
          "Needs: a bot, the bot connected to the creator account (see Bot setup), and Telegram Business on the account.",
        ],
      },
      {
        heading: "In a channel",
        body: [
          "Paid posts: photos or videos posted blurred with a price, from 1 to 25,000 Stars. The fan taps, pays, and Telegram shows the media. Stars land in the channel's balance. This works whether the creator account posts it (Starflow's Paid post button) or a bot that is an admin posts it.",
          "Paid subscriptions: an invite link that charges 1 to 10,000 Stars every 30 days. Telegram renews it and removes fans who stop paying. Stars land in the channel's balance. Only 30 days is offered, and the price of a link cannot be changed later.",
          "Star reactions: fans can put Stars on any post as a paid reaction. Stars land in the channel's balance. The channel owner switches this on or off in the channel's Reactions settings.",
          "An invoice or tip request sent into a channel by a bot is the exception: those Stars go to the bot's balance, not the channel's.",
          "Needs: the creator account must own the channel or be an admin who may post. Telegram only shows a channel's income to its owner.",
        ],
      },
      {
        heading: "In a group",
        body: [
          "Groups have no Stars balance of their own for sales. Telegram's own paid posts and paid subscription links are for channels only.",
          "In a group you sell through the bot: locked media, tip requests and invoices the bot posts there all pay into the bot's balance.",
          "A group can charge Stars for each message people send (a group setting in Telegram). Starflow shows it when it is on and does not change it.",
        ],
      },
      {
        heading: "Who can withdraw, and when",
        body: [
          "Only the owner of the bot or channel can withdraw, inside Telegram (the balance screen of the bot or channel). Starflow never withdraws and cannot move Stars.",
          "Telegram needs at least 1,000 Stars in a balance before it allows a withdrawal, and it holds new Stars for a while first. Starflow shows both numbers for a channel: the balance and how much of it is ready to withdraw.",
          "Stars on the creator account's own balance can be spent on Telegram or turned into rewards there, under Telegram's own rules.",
        ],
      },
      {
        heading: "How Starflow records it",
        body: [
          "Every sale in Starflow says where it was paid (private chat, channel or group) and which balance got the Stars (bot, channel or account).",
          "Bot sales are recorded the moment the fan pays. Channel income (paid posts, subscriptions, Star reactions) is recorded when you press Record new payments as sales on the channel's page, and only from the day you added the channel. Starflow takes no commission on those channel payments.",
        ],
      },
    ],
  },
  {
    slug: "channels",
    title: "Channels and groups",
    description: "Add a channel, see what it earns, post to it, and sell subscriptions.",
    sections: [
      {
        heading: "The Bots page",
        body: [
          "Each bot keeps its own Stars balance in Telegram, apart from channels and creator accounts. The Bots page shows, for every bot your agency uses: the Stars it holds now, what it has earned, what was withdrawn, what was refunded, which accounts take payments through it, and its latest payments.",
          "The numbers are read from Telegram when you open the page and kept for a minute. Read again asks Telegram afresh. Withdrawing is done in Telegram by the owner of the bot.",
        ],
      },
      {
        heading: "Adding one",
        body: ["Starflow only manages channels and groups you add yourself, and only ones the creator account owns or is an admin of. It reads their numbers and the 20 newest posts when you open the page. It never imports the message history."],
        steps: [
          "Open Channels (under More on phones) and press Add.",
          "Pick the creator account. Starflow lists the channels and groups it owns or admins.",
          "Press Add next to the one you want. Remove from Starflow takes it off again and changes nothing on Telegram.",
        ],
      },
      {
        heading: "What the page shows",
        body: [
          "Members, growth since the day you added it, average views per post, reactions, Star reactions, paid posts sold, subscription income and the channel's Stars balance.",
          "Growth starts counting the day you add the channel: Starflow notes the member count once a day you open it. Income numbers come from the last 100 payments Telegram lists, and Telegram only shows them to the channel's owner.",
        ],
      },
      {
        heading: "Posting",
        body: [
          "Write a post, add photos or videos from the vault, make it a paid post with a price in Stars, or post a poll. You can pin, edit and delete posts from the list.",
          "A post goes out once, right away, after you confirm. Starflow does not schedule posts and does not send anything to many chats at once.",
          "Vault items can be used when they were uploaded through the same creator account that owns the channel. Telegram's own paid posts work in channels only.",
        ],
      },
      {
        heading: "Subscriptions and members",
        body: [
          "Create a paid subscription link, share it, see who subscribed through it, and switch a link off. Switching a link off stops new joins. People who already pay stay until their 30 days end.",
          "Joined and left shows the last 48 hours, which is all Telegram keeps. When a person already has a private chat with the creator, Open chat takes you to it.",
          "Comments on a post can be read from the post when the channel has a discussion group.",
        ],
      },
      {
        heading: "What Telegram does not allow",
        body: [
          "No subscription period other than 30 days. No price change on an existing link. No paid posts or subscription links in groups. No income numbers for admins who are not the owner. No full member history: only the last 48 hours of joins and leaves.",
        ],
      },
    ],
  },
  {
    slug: "menus-and-games",
    title: "Menus, games, auctions and tip goals",
    description: "Price lists, tip games, auctions and tip goals your fans open in the creator's bot and pay for in Stars.",
    sections: [
      {
        heading: "How it works for the fan",
        body: [
          "Each menu and each game has its own link. The link opens the creator account's bot. The fan sees the list, taps a line, pays in Stars and the bot sends the photos or videos in the same chat within seconds. Saving and forwarding are switched off on what the bot sends.",
          "The bot only ever answers a fan who opened it. It never writes first.",
        ],
      },
      {
        heading: "Building a menu",
        body: ["Scripts & Games, the Menus tab, then New under Content menus. A menu belongs to one creator account."],
        steps: [
          "Give it a name and, if you like, a line under the name.",
          "Add a line: pick a section (Photos, Videos, Bundles, Customs), a name, a one line teaser and a price in Stars.",
          "Tick what the fan gets from the vault. Tick several for a bundle (up to 10).",
          "A Customs line has no price. When a fan taps it, a request lands in To do, with a link to the chat, so the chatter agrees the details and the price in the conversation.",
        ],
      },
      {
        heading: "Sending a menu or a game",
        body: [
          "Send puts a short message with the link in one place: one private chat (a chatter or you, as the creator account), or one post on a channel you added under Channels. You confirm each send and it goes out right away.",
          "There is no send to many chats and no timer. To offer it to several fans, send it in each chat yourself. You can also copy the link and paste it anywhere, such as a pinned channel post or the account's bio.",
        ],
      },
      {
        heading: "Already bought",
        body: ["A fan who bought a line is never charged for it again. If they tap it again the bot says so and sends it once more for free. After a refund the line counts as not bought."],
      },
      {
        heading: "Tip games",
        body: [
          "Four games: Spin the wheel, Mystery box, Scratch card and Dice roll. You set the price per play and the prizes. Each prize has a share: a prize with 3 comes up three times as often as a prize with 1.",
          "The rules that keep it clean: every play wins a prize, a prize is content from the vault or a perk (a voice note, a name on the wall), never Stars or money, and the fan sees every prize and its chance in percent before paying. In a mystery box every prize must be a vault item priced at the play price or more, so the fan always gets at least what they paid for.",
          "The draw is made on Starflow's server at the moment of payment. Every play, on record shows the fan, the prize, the random number drawn and the chances at that moment. A content prize is sent by the bot at once. A perk lands in To do for a chatter to hand over.",
          "Each play is a sale line with the game as its type.",
        ],
      },
      {
        heading: "Refunds",
        body: [
          "Under Recent sales and refunds, Refund gives a fan their Stars back through the bot that took them. It works for tips, menu items, game plays, auction payments and goal tips. Telegram takes the Stars from the bot's balance. The sale stays on the list, marked refunded, and Starflow's commission on it is given back.",
          "Locked media in a chat and channel payments (paid posts, subscriptions) cannot be refunded from Starflow: Telegram gives no way to do that for them here.",
        ],
      },
      {
        heading: "Limited time offers",
        body: [
          "A menu can have an end time: open the menu, set Offer ends, save. The fan sees the end time on the menu. After it the bot answers that the offer has ended and takes no more payments for it. Nothing is sent when the time runs out. To run the offer again, set a new end time.",
          "A deleted menu keeps its number, so an old link that is still pinned somewhere can never open a newer menu.",
        ],
      },
      {
        heading: "Auctions",
        body: [
          "One thing goes to the highest bidder. Bidding is free: a fan opens the auction in the bot and taps Bid. Each bid must beat the top bid by at least the smallest raise you set. The fan sees the top bid when they open the auction or tap Refresh.",
          "When the end time passes the bot takes no more bids. Then you open Scripts & Games, the Games tab, and press Send pay link to the winner. The bot sends that one fan an invoice for their bid. When they pay, a vault item is sent at once, or a line lands in To do for a chatter to hand over.",
          "If the winner does not pay, press Offer to the next bidder. The earlier pay link stops working, so two fans can never both pay. Starflow never sends a pay link by itself and never messages the other bidders.",
          "An auction cannot be edited after it is made. Cancel it and make a new one instead.",
        ],
      },
      {
        heading: "Tip goals",
        body: [
          "Fans tip toward a target with the tip buttons you chose. The bot shows a progress bar. Before paying the fan reads: a tip is a gift, and if the goal is not reached there is no reward.",
          "When the goal is reached, the fan whose tip got there receives the reward at once. Everyone who tipped earlier opens the goal in the bot and taps Get my reward. Starflow does not message them: tell them yourself with one channel post, or in their chats. A fan who did not tip cannot collect.",
          "The reward is a vault item the bot sends, or something a chatter hands over (it lands in To do). Each tip is a sale line of type tip goal. If you end a goal early, you can refund tips one by one under Recent sales and refunds.",
        ],
      },
      {
        heading: "Which channels a fan is in",
        body: ["The fan's profile in the inbox shows the creator's channels and groups (the ones added under Channels) that this fan is in, and since when. For a paid subscription it also shows the date it is paid until. Starflow asks Telegram when you open the profile, so it is always current."],
      },
      {
        heading: "The rules these features follow",
        body: [
          "Apple and Google both require that when a fan pays for a random item, the chance of each item is shown before the purchase. That is why every game shows its prizes and percentages before the invoice.",
          "Both stores forbid paying for a chance to win money or anything with cash value unless the app is a licensed gambling app. That is why every play wins, prizes are content or perks only, and Stars or money are never a prize. Telegram's bot rules do not name gambling, but they ban selling illegal or regulated goods and services, and betting and lotteries are regulated almost everywhere.",
          "Paying only to enter a draw (a raffle) is a lottery in most countries. Starflow has no raffle, and bidding in an auction is free for that reason.",
          "Telegram has its own Star giveaways for channels: the channel owner buys a giveaway package inside Telegram, and Telegram itself picks the winners at random among the subscribers and hands out the Stars. It cannot be paid from the channel's Star balance, and unclaimed Stars go back to the owner. This is the only clean way to give Stars away. You run it inside the Telegram app. Starflow does not start giveaways.",
        ],
      },
      {
        heading: "Not built, and why",
        body: [
          "Live bid updates inside a channel post: the top bid is shown when a fan opens the auction or taps Refresh. Starflow does not edit channel posts on a timer.",
          "Automatic top fans shoutout: publishing what a fan spent needs that fan's agreement, so Starflow posts nothing by itself. The Top fans list under Scripts & Games (Menus and Games tabs) shows your biggest spenders over 7 or 30 days, for a shoutout you write yourself.",
          "Blurred cover pictures on menu lines and an animated wheel: menus and games are text and buttons for now.",
          "Prizes in Stars or money, and raffles: see the rules above.",
        ],
      },
    ],
  },
  {
    slug: "analytics",
    title: "Analytics",
    description: "Where your numbers come from, how to narrow them, and what is tracked from when.",
    sections: [
      {
        heading: "How to read the page",
        body: [
          "Analytics opens on five tabs: Overview, Chatters, Earnings, Payout report and Fans. Tips, Vault items, Offers and pricing, Scripts, Conversations, Channels, Games and menu and Account health open with More.",
          "Overview starts with four numbers, each with the change from the period before: Earned, Sales, Fans who paid and Average sale. Under them are earnings per day and the top accounts and chatters. Every other number is one tap away under More detail.",
          "Every number has an (i) next to it. Tap it to see what the number is, how it is counted and why it matters. The Analytics glossary in this help center lists all of them.",
          "Stars are shown with a dollar estimate. The rate is written under the filters. Telegram's real payout can differ.",
        ],
      },
      {
        heading: "Filters",
        body: [
          "Pick a period or your own dates; every number shows the change from the period before. Narrow by account and by person or team. Fan category, private chats or channels, sale type and your saved inbox filters open with More filters.",
          "A saved inbox filter keeps the fans that match it today. Sales with no chat behind them (menu, game and channel sales) are left out while a person, category or saved filter is on.",
          "Days and hours follow your timezone. The owner picks it in Settings, under Numbers and reports. Hours use today's clock offset, so around a daylight saving change an hour can sit one column off.",
        ],
      },
      {
        heading: "What is tracked from when",
        body: [
          "Sales, messages, reply times, tips by look and price bands go back as far as Starflow has your data.",
          "Vault item numbers start on the day the analytics upgrade went live: before that, a locked media message did not record which vault item it carried.",
          "Channel members are tracked from the day a channel was added to Starflow. Script numbers start when scripts shipped.",
          "Category moves, vault price changes, menu views and account connection changes are counted from December 25, 2026 on.",
        ],
      },
      {
        heading: "Teams, comparing people and who sees what",
        body: [
          "In the Chatters section the owner can give each chatter a team name. The Teams table adds each team's numbers up, and the Team filter narrows every section to one team.",
          "Compare two people puts any two people from the leaderboard side by side.",
          "Chatters see only their own numbers. The owner can switch on \"Chatters can see everyone's numbers\" in Settings, under Numbers and reports. The Payout report and Account health stay owner only.",
        ],
      },
      {
        heading: "Weekly and monthly payout reports",
        body: [
          "In the Payout report, tap This week, Last week, This month or Last month. Pick one account in the filters for a report on one creator.",
          "Print or save as PDF, or make a share link. A share link shows that report's totals to anyone who has the link, without a login. It never shows fan names or messages, and the owner can turn it off at any time.",
        ],
      },
      {
        heading: "Exports and reports",
        body: [
          "Every table has a CSV button. The Payout report shows what each account earned by type; set a creator share on an account to see the creator and agency amounts. Use Print to save it as a PDF.",
          "Chatters see their own numbers only, on the accounts they work.",
        ],
      },
    ],
  },
];

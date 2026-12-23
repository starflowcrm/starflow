// DRAFTS. Not reviewed by a lawyer. Blanks are marked and must be filled before these are relied on.
export const BLANK_ADDRESS = "[BLANK: business address]";
export const BLANK_ENTITY = "[BLANK: legal entity type and place of registration]";

export interface LegalPage { slug: string; title: string; sections: { heading: string; body: string[] }[] }

export const LEGAL_PAGES: LegalPage[] = [
  {
    slug: "terms",
    title: "Terms of Service",
    sections: [
      { heading: "1. Who we are", body: [`Starflow CRM ("Starflow", "we") is operated by Starflow CRM, ${BLANK_ENTITY}, ${BLANK_ADDRESS}. These terms cover your use of starflowcrm.io and the Starflow app.`] },
      { heading: "2. Your account", body: ["You must be at least 18 and able to enter into a contract. You are responsible for your login, for the chatters you add, and for everything done through your account. Keep your password private and tell us if you think someone else has it."] },
      { heading: "3. Your Telegram accounts", body: ["You connect Telegram accounts that you own or are authorised to run. Starflow is not affiliated with Telegram. You must follow Telegram's own terms; Telegram may limit or ban accounts under its rules and we cannot reverse that."] },
      { heading: "4. Your content", body: ["You keep ownership of your messages, photos and videos. You give us permission to store and transmit them only as needed to run the service for you. You confirm you have the rights to everything you upload or sell."] },
      { heading: "5. Fees", body: ["The monthly plan, the price per extra account and the commission on paid unlocks are shown on the Billing page before you pay. The plan renews each month until you cancel. Commission is deducted from your prepaid credit balance."] },
      { heading: "6. Cancelling", body: ["You can cancel at any time on the Billing page. The plan runs until the end of the period already paid for. We may suspend or close accounts that break these terms or the Acceptable Use Policy."] },
      { heading: "7. Availability", body: ["We work to keep Starflow running but do not promise it will be uninterrupted or error free. Keep your own copies of important files."] },
      { heading: "8. Liability", body: ["To the extent the law allows, Starflow is provided as is, and our total liability for any claim is limited to the fees you paid us in the three months before the claim. [BLANK: governing law and venue, to be completed with the legal entity details]"] },
      { heading: "9. Changes", body: ["We may update these terms. If a change is significant we will tell you in the app or by email before it takes effect."] },
      { heading: "10. Contact", body: [`Starflow CRM, ${BLANK_ADDRESS}. [BLANK: contact email]`] },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    sections: [
      { heading: "1. Who is responsible", body: [`Starflow CRM, ${BLANK_ENTITY}, ${BLANK_ADDRESS}.`] },
      { heading: "2. What we hold", body: ["Account details: your name, email and a scrambled form of your password.", "Telegram data for the accounts you connect: the login session, and the conversations, messages, contacts and media of those accounts, so we can show them in your inbox.", "Vault files you upload.", "Billing records: plan status, top-ups, sales and commission. Card details are held by Stripe, not by us.", "Technical records: sign-in times and an activity log of changes made in your account."] },
      { heading: "3. Why we hold it", body: ["To run the service you signed up for, to bill you, to keep accounts secure and to fix problems. We do not sell personal data and do not use your messages for advertising."] },
      { heading: "4. Who else is involved", body: ["Telegram (messages travel through it), Stripe (payments), and our hosting providers. Each receives only what it needs."] },
      { heading: "5. Fans' data", body: ["When you connect a Telegram account you bring the people you chat with into Starflow. You are responsible for having the right to do so; we handle that data on your behalf and only to provide the service."] },
      { heading: "6. How long we keep it", body: ["While your account is open. You can download your data or ask for deletion in Settings. After a confirmed deletion we remove your data, apart from billing records we must keep by law."] },
      { heading: "7. Your rights", body: ["Depending on where you live, you may have the right to see, correct, export or delete your data, and to complain to a regulator. Contact us to use these rights. [BLANK: contact email]"] },
      { heading: "8. Security", body: ["Passwords are scrambled, Telegram sessions and bot tokens are encrypted at rest, and all traffic uses HTTPS. No system is perfectly secure; tell us at once if you suspect misuse."] },
    ],
  },
  {
    slug: "refunds",
    title: "Refund Policy",
    sections: [
      { heading: "1. Monthly plan", body: ["You can cancel at any time. Cancelling stops the next renewal; the current month is not refunded and the plan keeps working until it ends."] },
      { heading: "2. Credit top-ups", body: ["[BLANK: whether and for how long unused credit can be refunded, to be decided by Starflow CRM]. Credit already used for commission cannot be refunded."] },
      { heading: "3. Charged by mistake", body: ["If you were charged twice or charged after cancelling, contact us and we will put it right."] },
      { heading: "4. Purchases by fans", body: ["Fans pay for locked media in Telegram Stars through Telegram. Those payments and any refunds of them follow Telegram's rules, not this policy."] },
      { heading: "5. Contact", body: [`Starflow CRM, ${BLANK_ADDRESS}. [BLANK: contact email]`] },
    ],
  },
  {
    slug: "acceptable-use",
    title: "Acceptable Use Policy",
    sections: [
      { heading: "1. You may not use Starflow to", body: ["Share or sell anything illegal, including any sexual content involving a person under 18.", "Share intimate content of anyone without their consent.", "Run accounts you are not authorised to run, or pretend to be someone else in order to defraud people.", "Send spam or bulk unsolicited messages.", "Harass, threaten or exploit anyone.", "Break Telegram's terms, or try to get around Telegram's limits.", "Attack, overload or probe Starflow, or access other customers' data."] },
      { heading: "2. Adult content", body: ["Adult content between consenting adults is allowed where it is legal and where Telegram allows it. You are responsible for verifying that everyone who appears in your content is an adult and has consented."] },
      { heading: "3. What happens if these rules are broken", body: ["We may remove content, suspend or close the account, and report illegal content to the authorities."] },
      { heading: "4. Reporting", body: ["To report misuse, contact us. [BLANK: contact email]"] },
    ],
  },
];

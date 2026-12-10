# Push notifications: setup

Step by step, how to get the daily overdue alerts as push notifications on your phone through a Telegram bot. Why Telegram, and what it means for privacy: [below](#why-telegram).

```mermaid
flowchart LR
    S[Apps Script<br/>daily check] -->|HTTPS, Bot API| T[Telegram]
    T -->|push| A[Telegram app<br/>chat with your bot]
    S -->|fallback and/or alongside| E[E-mail]
```

## Before you start

- The Apps Script with the daily check is deployed and `installDailyOverdueCheck` has run once ([README](../README.md#setup-after-cloning), step 6).
- You need a Telegram account and the Telegram app on your phone (Google Play or App Store: "Telegram").
- Telegram sees the text of the messages: bot chats are not end-to-end encrypted. So by default the messages contain no tenant names or amounts.

## 1. Create the bot

1. In Telegram, open a chat with **@BotFather** (the official one, with the blue check mark).
2. Send `/newbot`.
3. Enter a display name, for example "home-finance".
4. Enter a username for the bot. It must end in `bot`, for example `hf_alerts_a7k3_bot`. Nobody can write to you through it, so it does not need to be secret.
5. BotFather replies with the bot's **token**, something like `123456789:AAH…`. Keep it like a password: in your password manager, not in the repository or the spreadsheet.
6. Optional: turn groups off, so nobody can add the bot to a group. Either send `/setjoingroups`, choose your bot, and **Disable**, or in BotFather's settings page for the bot, under **Groups and Channels**, switch **Allow Groups** off. Leave the other settings (the modes, admin rights, privacy policy) as they are: the script only sends plain messages to your chat.

## 2. Start a chat with the bot

1. Tap the link `t.me/…` in BotFather's reply, or search for your bot's username.
2. Tap **Start**. Telegram bots cannot write to anyone who has not started a chat with them.
3. Send the bot any message, for example "hi". The next step needs it to find your chat.

## 3. Deploy the updated script

The Telegram support is newer than the ntfy version. From the repository:

```bash
npm run build:apps-script
```

```bash
clasp push
```

## 4. Configure Apps Script

1. Open the spreadsheet → Extensions → Apps Script.
2. Click **Project Settings** (the gear icon on the left).
3. Under **Script Properties**, click **Add script property** for each:

   | Property | Value |
   |---|---|
   | `TELEGRAM_BOT_TOKEN` | the bot's token from step 1 |
   | `NOTIFY_CHANNELS` | `push` (push only) or `email,push` (both) |
   | `NOTIFY_DETAILS` | optional: `true` to include tenant names and amounts. Leave it out to keep pushes free of personal data. |

4. Click **Save script properties**.

## 5. Find your chat ID

1. In the Apps Script editor, open the **Editor** (the `<>` icon), and select `overdue-alerts.gs` (or `.js`).
2. In the function list at the top, choose **`findTelegramChatId`** and click **Run**.
3. The execution log shows a line like `Chat with Your Name @you: set TELEGRAM_CHAT_ID to 123456789`. Check that it is your name.
4. In Project Settings → Script Properties, add `TELEGRAM_CHAT_ID` with that number, and save.

It finds only messages from the last 24 hours. If it says "No messages found", send the bot another message and run it again.

## 6. Send a test notification

1. In the editor, choose **`sendTestNotification`** and click **Run**.
2. Telegram shows **"✅ Test upozornění"** from your bot. With `email,push`, an e-mail "Test upozornění: home-finance" arrives too.
3. The execution log at the bottom must not contain "Push failed". If it does, see [Troubleshooting](#troubleshooting).

## What you will receive

| When | Message | Its button opens |
|---|---|---|
| A watched payment is overdue | "⚠️ Platba po splatnosti" | The spreadsheet |
| A reminder draft to the tenant is ready in Gmail | "✉️ Koncept připomenutí připraven", without sound | The draft in Gmail |
| The daily check could not run | "🚨 Kontrola plateb neproběhla" | – |

Each overdue period is reported once.

## Troubleshooting

| Problem | What to check |
|---|---|
| Log: "Push failed (Telegram answered 401: Unauthorized)" | `TELEGRAM_BOT_TOKEN` is wrong, incomplete, or was revoked. Copy it again from BotFather (`/token`). |
| Log: "Push failed (Telegram answered 400: Bad Request: chat not found)" | `TELEGRAM_CHAT_ID` is wrong, or you have not tapped **Start** in the bot's chat. Run `findTelegramChatId` again. |
| Log: "Push failed (Telegram answered 403: Forbidden: bot was blocked by the user)" | You blocked or deleted the bot's chat. Open the bot again and tap **Start** (or **Restart**). |
| Log: "NOTIFY_CHANNELS asks for push but TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is empty" | Set both properties (steps 4 and 5). Until then, the script sends e-mails. |
| `findTelegramChatId`: "Telegram answered 401" | The token is wrong; see above. |
| `findTelegramChatId`: "No messages found" | Send your bot a message, then run it again within 24 hours. |
| E-mails arrive, pushes do not, no "Push failed" in the log | `NOTIFY_CHANNELS` contains `push`, and the script deployed is the Telegram version (step 3). |
| Neither arrives | Run `sendTestNotification` and look at the execution log (Executions on the left). |
| Pushes arrive without sound | The draft notice is silent on purpose. For the others: the bot's chat is not muted in Telegram. |
| You want to stop pushes | Set `NOTIFY_CHANNELS` to `email`, or delete it. |
| The token leaked | In BotFather, send `/revoke` and choose the bot, then put the new token into `TELEGRAM_BOT_TOKEN`. |

## Why Telegram

There is no server ([ADR-0003](adr/0003-github-pages-and-google-sign-in-without-server.md)), so the sender is Apps Script, which can make HTTPS requests but has no push SDK.

- **ntfy.sh** was the first channel. It answered every request from Apps Script with HTTP 429 ("Too Many Requests"), while the same request from the owner's computer went through: ntfy.sh limits anonymous senders per IP address, and Apps Script sends from Google servers shared with many other scripts. A free account is still counted per IP address. Only a paid plan or a self-hosted server would help.
- **A Telegram bot** has its limits per bot, not per IP address, and is free. A bot can only write to someone who started a chat with it, and the script sends only to `TELEGRAM_CHAT_ID`.
- **Firebase Cloud Messaging or Web Push** would need stored device tokens and signed server calls, or payload encryption that Apps Script cannot do. **Pushover** is a paid app with an account per user.

Privacy: bot chats are not end-to-end encrypted, Telegram stores the text. So by default a push names no tenant and no amount (`NOTIFY_DETAILS`), and the details stay in the spreadsheet and the e-mail. The token and chat ID live in Script Properties, never in the repository.

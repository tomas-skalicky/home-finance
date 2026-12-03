# ADR-0008: Push notifications through a Telegram bot

- **Status:** Accepted
- **Date:** 2026-12-03
- **Supersedes:** [ADR-0007](0007-push-notifications-via-ntfy.md), push through ntfy
- **Amends:** [ADR-0006](0006-overdue-receivable-alerts.md), how the owner is notified

## Context

[ADR-0007](0007-push-notifications-via-ntfy.md) sent pushes through ntfy.sh. In practice they never arrived from Apps Script:

- ntfy.sh answered every request from Apps Script with **HTTP 429** ("Too Many Requests"), while the same request from the owner's own computer went through.
- ntfy.sh limits anonymous senders **per IP address**. Apps Script sends from Google servers shared with many other scripts, which are already over the limit.
- A free ntfy.sh account does not help: its account endpoint reports `"basis": "ip"`, so its requests are still counted per IP address. Free accounts also cannot reserve topics.
- Getting past the limit would need a paid ntfy.sh plan or a self-hosted ntfy server.

The other constraints from ADR-0007 still hold: no server ([ADR-0003](0003-github-pages-and-google-sign-in-without-server.md)), Apps Script can only make HTTPS requests, and notifications may contain personal data.

## Decision

1. **Push goes through a Telegram bot.** The owner creates a bot with @BotFather and starts a chat with it. Apps Script sends each notification with one HTTPS request to the Bot API's `sendMessage`. Telegram's limits are per bot, not per IP address.
2. **Configured in Script Properties**, not in the repository and not in the spreadsheet:

   | Property | Meaning |
   |---|---|
   | `NOTIFY_CHANNELS` | `email` (default), `push`, or `email,push` |
   | `TELEGRAM_BOT_TOKEN` | The bot's token from @BotFather. Required for push. Anyone with it can send as the bot and read what is sent to it, so it is treated like a password. |
   | `TELEGRAM_CHAT_ID` | The owner's chat with the bot. Required for push. `findTelegramChatId()` shows it after the owner writes to the bot. |
   | `NOTIFY_DETAILS` | `true` to include tenant names and amounts. Default: no details. (Was `NTFY_DETAILS`.) |

3. **By default pushes carry no personal data**, as before: that a watched payment is overdue, the period and how many days. A button opens the spreadsheet or the Gmail draft. The details stay in the spreadsheet and in e-mail.
4. **Nothing is lost if push fails**: without a token or chat ID, push falls back to e-mail, and a push that fails (no 2xx answer) is sent by e-mail instead. The log names Telegram's error, never the token.
5. The draft notice is sent silently (no sound), because it follows right after the overdue push for the same payment.
6. The texts and the Telegram message format live in `packages/rules` (`telegramMessage`), so they are unit-tested like the e-mails.

## Consequences

- ✅ Pushes arrive from Apps Script, for free, without a server.
- ✅ No new scope: `script.external_request` is already granted.
- ✅ The token and chat ID live in Script Properties, outside the repository (ADR-0001).
- ✅ Only the owner's chat receives the messages: a bot cannot write to anyone who has not started a chat with it, and the script sends only to `TELEGRAM_CHAT_ID`.
- ❌ Notifications need a Telegram account. ADR-0007 rejected Telegram for this reason; the owner has accepted it, now that ntfy.sh does not work without paying.
- ❌ Bot chats are not end-to-end encrypted: Telegram stores the text on its servers. Mitigated, as before, by sending no personal data by default.
- ❌ Telegram is a third party; if it is unavailable, notifications fall back to e-mail.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Keep ntfy.sh with a paid plan | A monthly fee for a few messages a month. |
| A self-hosted ntfy server | A server to run, patch and keep reachable, against [ADR-0003](0003-github-pages-and-google-sign-in-without-server.md). The script could support it again if a server appears. |
| Keep both ntfy and Telegram | ntfy would only work with a paid plan or own server; two code paths for one owner. |
| Pushover | A one-time paid app, and an account per user. |
| Firebase Cloud Messaging, Web Push | Unchanged from [ADR-0007](0007-push-notifications-via-ntfy.md): signed server calls, stored device tokens, or payload encryption that Apps Script cannot do. |

# ADR-0007: Push notifications through ntfy

- **Status:** Superseded by [ADR-0008](0008-push-notifications-via-telegram-bot.md): free ntfy.sh rejects requests from Apps Script with HTTP 429
- **Date:** 2026-12-03
- **Amends:** [ADR-0006](0006-overdue-receivable-alerts.md), how the owner is notified

## Context

The daily overdue check ([ADR-0006](0006-overdue-receivable-alerts.md)) notifies the owner by e-mail. The owner wants push notifications on the phone as an alternative.

- There is no server ([ADR-0003](0003-github-pages-and-google-sign-in-without-server.md)); the sender is Apps Script, which can make HTTPS requests but has no push SDK.
- Native Android push needs Firebase Cloud Messaging: a Firebase project, a device token registered by the app and stored somewhere, and signed server-to-server calls. Web push needs message encryption that Apps Script cannot do with its built-in tools.
- Notifications contain personal data (tenant names, amounts).

## Decision

1. **Push goes through [ntfy](https://ntfy.sh)**, an open-source publish/subscribe push service with free Android and iOS apps. Apps Script publishes with one HTTPS request (JSON API, UTF-8 safe). The owner subscribes to a topic in the ntfy app.
2. **The channel is configured per script, in Script Properties**, not in the repository and not in the spreadsheet:

   | Property | Meaning |
   |---|---|
   | `NOTIFY_CHANNELS` | `email` (default), `push`, or `email,push` |
   | `NTFY_TOPIC` | The topic to publish to. Required for push. Anyone who knows it can read the messages, so it is a long random string and is treated like a password. |
   | `NTFY_SERVER` | Default `https://ntfy.sh`. A self-hosted ntfy server works the same way. |
   | `NTFY_TOKEN` | Optional access token, for a protected topic or a private server. |
   | `NTFY_DETAILS` | `true` to include tenant names and amounts. Default: no details. |

3. **By default pushes carry no personal data**: they say that a watched payment is overdue, the period and how many days, and link to the spreadsheet or the Gmail draft. The details stay in the spreadsheet and in e-mail.
4. **Nothing is lost if push fails**:
   - Without a topic, push falls back to e-mail.
   - A push that fails (no 2xx answer) is sent by e-mail instead.
5. **The draft to the tenant is unchanged**: it is still created in Gmail and never sent automatically. Only the owner's notifications change channel.
6. The script gets one more scope, `script.external_request`, for the HTTPS request.

## Setup

1. Install the ntfy app and subscribe to a new topic with a long random name.
2. In the Apps Script editor → Project settings → Script properties: set `NTFY_TOPIC`, and set `NOTIFY_CHANNELS` to `push` or `email,push`.
3. Run `checkOverdueReceivables` once from the editor to try it (it notifies only about receivables that are actually overdue).

## Consequences

- ✅ Push on the phone without Firebase, a server or changes to the app.
- ✅ E-mail stays the default and the fallback.
- ✅ The topic and token live in Script Properties, outside the repository (ADR-0001).
- ❌ The push service sees the message text. Mitigated by sending no personal data by default, and by the option of a self-hosted server.
- ❌ The topic name is the only protection on the public server; a leaked name lets others read the notifications. Use a long random name, or a token on a protected topic.
- ❌ ntfy.sh is a third party; if it is unavailable, notifications fall back to e-mail.

## Alternatives considered

| Alternative | Why it was rejected |
|---|---|
| Firebase Cloud Messaging to the Android app | Needs a Firebase project, storing device tokens, and signed server calls from Apps Script; web users would get nothing. Worth revisiting if the app gains more notifications. |
| Web Push to the web app | Apps Script cannot encrypt Web Push payloads with its built-in tools, and a subscription would have to be stored somewhere. |
| Pushover | A paid app and an account per user, for the same result. |
| Telegram or other chat bots | Ties notifications to a chat account; personal data would pass through the chat provider. |

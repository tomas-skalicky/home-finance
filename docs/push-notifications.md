# Push notifications: setup

Step by step, how to get the daily overdue alerts as push notifications on your phone through [ntfy](https://ntfy.sh). Why ntfy, and what it means for privacy: [ADR-0007](adr/0007-push-notifications-via-ntfy.md).

```mermaid
flowchart LR
    S[Apps Script<br/>daily check] -->|HTTPS, JSON| N[ntfy server<br/>ntfy.sh or your own]
    N -->|push| A[ntfy app<br/>subscribed to your topic]
    S -->|fallback and/or alongside| E[E-mail]
```

## Before you start

- The Apps Script with the daily check is deployed and `installDailyOverdueCheck` has run once ([README](../README.md#setup-after-cloning), step 6).
- A topic on ntfy.sh is public: **anyone who knows its name can read the messages**. So the name must be long and random, and by default the messages contain no tenant names or amounts.

## 1. Install the ntfy app

| Phone | Where |
|---|---|
| Android | Google Play: "ntfy" by Philipp C. Heckel, or F-Droid: "ntfy" |
| iPhone | App Store: "ntfy" |

On Android, allow notifications when the app asks. Optional: in the app's settings, turn on **"Instant delivery"** for faster notifications (uses a little more battery), and exclude ntfy from battery optimisation if notifications arrive late.

## 2. Create a random topic name

Generate a name nobody can guess, for example in a terminal:

```bash
echo "home-finance-$(openssl rand -hex 16)"
```

It prints something like `home-finance-3f9c…` (40+ characters). Keep it like a password: in your password manager, not in the repository or the spreadsheet.

## 3. Subscribe in the app

1. In the ntfy app, tap **+** ("Subscribe to topic").
2. Paste the topic name.
3. Leave "Use another server" off, to use ntfy.sh. (With your own ntfy server: turn it on and enter its address.)
4. Tap **Subscribe**.

Check it from a terminal; the phone should show "test" within seconds:

```bash
curl -d "test" "https://ntfy.sh/YOUR-TOPIC-NAME"
```

## 4. Configure Apps Script

1. Open the spreadsheet → Extensions → Apps Script.
2. Click **Project Settings** (the gear icon on the left).
3. Under **Script Properties**, click **Add script property** for each:

   | Property | Value |
   |---|---|
   | `NTFY_TOPIC` | your topic name |
   | `NOTIFY_CHANNELS` | `push` (push only) or `email,push` (both) |
   | `NTFY_DETAILS` | optional: `true` to include tenant names and amounts. Leave it out to keep pushes free of personal data. |
   | `NTFY_SERVER` | optional: your own ntfy server, e.g. `https://ntfy.example.com`. Default: `https://ntfy.sh`. |
   | `NTFY_TOKEN` | optional: an access token, if your topic or server requires one |

4. Click **Save script properties**.

## 5. Send a test notification

1. In the Apps Script editor, open the **Editor** (the `<>` icon), and select `overdue-alerts.gs` (or `.js`).
2. In the function list at the top, choose **`sendTestNotification`** and click **Run**.
3. The first run asks for permission to "connect to an external service": allow it. It is needed for the HTTPS request to ntfy.
4. Your phone shows **"Test upozornění"**. With `email,push`, an e-mail "Test upozornění: home-finance" arrives too.

## What you will receive

| When | Push title | Tapping it opens |
|---|---|---|
| A watched payment is overdue | "Platba po splatnosti" | The spreadsheet |
| A reminder draft to the tenant is ready in Gmail | "Koncept připomenutí připraven" | The draft in Gmail |
| The daily check could not run | "Kontrola plateb neproběhla" | – |

Each overdue period is reported once.

## Troubleshooting

| Problem | What to check |
|---|---|
| E-mails arrive, pushes do not | `NOTIFY_CHANNELS` contains `push` and `NTFY_TOPIC` is set (without a topic the script falls back to e-mail). The curl test from step 3 works. |
| Neither arrives | Run `sendTestNotification` and look at the execution log (Executions on the left). |
| Pushes arrive late | Instant delivery on, battery optimisation off for ntfy (Android). |
| You want to stop pushes | Set `NOTIFY_CHANNELS` to `email`, or delete it. |
| The topic name leaked | Create a new topic (steps 2–4), unsubscribe from the old one in the app. |

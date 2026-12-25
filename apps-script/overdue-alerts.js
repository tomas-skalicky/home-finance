// Daily check of overdue receivables (SCN-OVERDUE-NOTIFY). The alert is a flag on the template of a recurring
// receivable (SCN-ALERT-TEMPLATE): for every active receivable template in "Opakované položky" with
// "Upozornit" "ano" whose receivable is past due date + grace days and not paid (or not recorded):
//   1. notifies the owner (e-mail, Telegram push, or both; see Notifier below and docs/push-notifications.md),
//   2. creates a Gmail draft to the tenant (address: the template's column "E-mail dlužníka",
//      SCN-OVERDUE-NOTIFY), never sent automatically,
//   3. notifies the owner separately about that draft, or that it could not be made.
// Right after the alert the period is written into the template's "Upozorněno za období", so each period
// is alerted once. An error in one item is reported at the end; the others are checked all the same.
// Definitions still in the old sheet "Upozornění" are reported to the owner, not checked.
// All decisions and texts come from HomeFinanceRules (packages/rules).
//
// Setup, once: run installDailyOverdueCheck() from the Apps Script editor and allow the access.
// Push (optional): set the script properties described in Notifier.

// Entry point of the daily trigger.
function checkOverdueReceivables() {
  OverdueAlerts.run(new Date());
}

// Sends a test notification through the configured channels (e-mail, push or both), to check the
// setup without waiting for an overdue payment. Run it from the Apps Script editor.
function sendTestNotification() {
  const notifier = Notifier.create(Session.getEffectiveUser().getEmail());
  notifier.send(HomeFinanceRules.testEmail(), HomeFinanceRules.testPush());
  Logger.log("Test notification sent ✅");
}

// Shows the chat ID to put into TELEGRAM_CHAT_ID. First set TELEGRAM_BOT_TOKEN and send your bot any
// message in Telegram, then run this from the Apps Script editor. Telegram keeps messages for it
// for 24 hours.
function findTelegramChatId() {
  const token = String(PropertiesService.getScriptProperties().getProperty("TELEGRAM_BOT_TOKEN") || "").trim();
  if (token === "") {
    Logger.log("Set the script property TELEGRAM_BOT_TOKEN first ❌");
    return;
  }
  const response = UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/getUpdates`, { muteHttpExceptions: true });
  const answer = Notifier.parse(response);
  if (!answer.ok) {
    Logger.log(`Telegram answered ${response.getResponseCode()}: ${answer.description || "no description"} ❌`);
    return;
  }
  const chats = new Map();
  for (const update of answer.result) {
    const chat = (update.message || update.edited_message || {}).chat;
    if (chat && chat.type === "private") chats.set(chat.id, [chat.first_name, chat.username && `@${chat.username}`].filter(Boolean).join(" "));
  }
  if (chats.size === 0) Logger.log("No messages found: send your bot any message in Telegram, then run this again.");
  for (const [id, who] of chats) Logger.log(`Chat with ${who}: set TELEGRAM_CHAT_ID to ${id}`);
}

// Creates the daily trigger (around 7:00 in the script's time zone), replacing an older one.
function installDailyOverdueCheck() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === "checkOverdueReceivables") ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger("checkOverdueReceivables").timeBased().everyDays(1).atHour(7).create();
  Logger.log("Daily overdue check installed ✅");
}

const OverdueAlerts = (() => {
  function run(now) {
    const R = HomeFinanceRules;
    const spreadsheet = SpreadsheetApp.getActive();
    const notifier = Notifier.create(Session.getEffectiveUser().getEmail());

    // Definitions still in the old "Upozornění" wait for "Převést do šablon" in the app (SCN-ALERT-MIGRATE):
    // the owner is told, and they are not checked. Rejected proposals there are left out by
    // readDefinitions.
    const alertsSheet = spreadsheet.getSheetByName(R.ALERTS.sheetName);
    if (alertsSheet) {
      const alertValues = alertsSheet.getDataRange().getValues();
      const legacy = R.readDefinitions(alertValues[0] || [], alertValues.slice(1));
      if (!legacy.ok) notifier.problem(`List „${R.ALERTS.sheetName}“ nemá sloupce: ${legacy.missingHeaders.join(", ")}.`);
      else if (legacy.definitions.length > 0)
        notifier.problem(R.legacyDefinitionsProblem(legacy.definitions.map((d) => `${d.counterparty} (${R.itemLabel(d)})`)));
    }

    const templatesSheet = spreadsheet.getSheetByName(R.TEMPLATES.sheetName);
    if (!templatesSheet) {
      Logger.log(`No sheet "${R.TEMPLATES.sheetName}" => nothing to check`);
      return;
    }
    const templateValues = templatesSheet.getDataRange().getValues();
    const templateHeader = templateValues[R.TEMPLATES.headerRowNumber - 1] || [];
    const alertColumns = R.findAlertColumns(templateHeader);
    if (alertColumns.missingHeaders.length === R.TEMPLATE_ALERT_HEADERS.length) {
      Logger.log(`Sheet "${R.TEMPLATES.sheetName}" has no alert columns => nothing to check`);
      return;
    }
    // Some alert columns but not all: the owner meant to alert, so a missing one is reported.
    if (alertColumns.missingHeaders.length > 0) {
      notifier.problem(`List „${R.TEMPLATES.sheetName}“ nemá sloupce: ${alertColumns.missingHeaders.join(", ")}.`);
      return;
    }
    const templates = R.readTemplates(templateHeader, templateValues.slice(R.TEMPLATES.headerRowNumber));
    if (!templates.ok) {
      notifier.problem(`List „${R.TEMPLATES.sheetName}“ nemá sloupce: ${templates.missingHeaders.join(", ")}.`);
      return;
    }
    // Only active receivable templates with "Upozornit" "ano"; a liability is never alerted.
    const definitions = R.alertDefinitions(templates.templates);
    if (definitions.length === 0) {
      Logger.log("No template with an alert => nothing to check");
      return;
    }

    const receivablesSheet = spreadsheet.getSheetByName(R.RECEIVABLES_PAYABLES.sheetName);
    if (!receivablesSheet) {
      notifier.problem(`Tabulka nemá list „${R.RECEIVABLES_PAYABLES.sheetName}“.`);
      return;
    }
    const headerRowNumber = R.RECEIVABLES_PAYABLES.headerRowNumber;
    const values = receivablesSheet.getDataRange().getValues();
    const header = values[headerRowNumber - 1] || [];
    const extra = R.detectExtraColumns(header);
    if (extra.dueDate === null) {
      notifier.problem(`V listu „${R.RECEIVABLES_PAYABLES.sheetName}“ chybí sloupec se splatností (název obsahuje „splatn“).`);
      return;
    }
    const receivables = R.readReceivables(header, values.slice(headerRowNumber), extra, headerRowNumber + 1);
    if (!receivables.ok) {
      notifier.problem(`V listu „${R.RECEIVABLES_PAYABLES.sheetName}“ chybí sloupce: ${receivables.missingHeaders.join(", ")}.`);
      return;
    }

    const today = R.parseDate(now);
    const lastAlertedColumn = alertColumns.columns.lastAlertedPeriod + 1;

    // Each item on its own: an error in one must not keep the others from being checked.
    const failed = [];
    for (const definition of definitions) {
      try {
        checkItem(definition);
      } catch (e) {
        Logger.log(`${definition.counterparty} / ${R.itemLabel(definition)}: ${e.message} => next item ❌`);
        failed.push(`${definition.counterparty} / ${R.itemLabel(definition)}: ${e.message}`);
      }
    }
    if (failed.length > 0) {
      const { text, pushText } = R.failedItems(failed, { details: notifier.details });
      notifier.problem(text, "checkPartly", pushText);
    }

    function checkItem(definition) {
      const result = R.checkOverdue(definition, receivables.rows, today);
      Logger.log(`${definition.counterparty} / ${R.itemLabel(definition)}: ${result.status} (${result.periodKey})`);
      if (result.status !== "overdue") return;

      // An address that is not one (a typo, a name) makes no draft; the owner's alert says so.
      const tenantEmail = R.isEmailAddress(definition.tenantEmail) ? definition.tenantEmail : null;
      if (definition.tenantEmail && !tenantEmail) Logger.log(`${definition.counterparty}: "${definition.tenantEmail}" is not an e-mail address => no draft`);
      const spreadsheetUrl = spreadsheet.getUrl();
      notifier.send(
        R.ownerAlert(definition, result, { tenantEmail, spreadsheetUrl }),
        R.overduePush(definition, result, { details: notifier.details, spreadsheetUrl }),
      );

      // Right after the alert, before the draft: if that fails, the owner must not get the same alert
      // every day. As text: Sheets would turn "2026-04" into a date, and the period would never match again.
      templatesSheet.getRange(definition.rowNumber, lastAlertedColumn).setNumberFormat("@").setValue(result.periodKey);

      if (tenantEmail) prepareDraft(definition, result, tenantEmail);
    }

    function prepareDraft(definition, result, tenantEmail) {
      let draftUrl;
      try {
        const draft = R.tenantDraft(definition, result);
        draftUrl = createDraft(tenantEmail, draft.subject, draft.body);
      } catch (e) {
        Logger.log(`${definition.counterparty}: no draft (${e.message}) ❌`);
        notifier.send(R.draftFailed(definition, result), R.draftFailedPush(definition, result, { details: notifier.details }));
        return;
      }
      notifier.send(R.draftNotice(definition, result, { tenantEmail, draftUrl }), R.draftPush(definition, result, { details: notifier.details, draftUrl }));
    }
  }

  // Creates a Gmail draft through the Gmail API (advanced service), which needs only the
  // gmail.compose permission instead of access to the whole mailbox. Returns a link to the draft.
  function createDraft(to, subject, body) {
    const encodedSubject = `=?UTF-8?B?${Utilities.base64Encode(subject, Utilities.Charset.UTF_8)}?=`;
    const mime = [
      `To: ${to}`,
      `Subject: ${encodedSubject}`,
      "MIME-Version: 1.0",
      'Content-Type: text/plain; charset="UTF-8"',
      "Content-Transfer-Encoding: base64",
      "",
      Utilities.base64Encode(body, Utilities.Charset.UTF_8),
    ].join("\r\n");
    const draft = Gmail.Users.Drafts.create({ message: { raw: Utilities.base64EncodeWebSafe(mime, Utilities.Charset.UTF_8) } }, "me");
    return `https://mail.google.com/mail/#drafts?compose=${draft.message.id}`;
  }

  return { run };
})();

// Delivers the owner's notifications by e-mail, by Telegram push, or both (SCN-PUSH). Configured in
// the script properties (Apps Script editor → Project settings → Script properties):
//   NOTIFY_CHANNELS     "email" (default), "push", or "email,push"
//   TELEGRAM_BOT_TOKEN  the bot's token from @BotFather; required for push. Treat it like a password.
//   TELEGRAM_CHAT_ID    the owner's chat with the bot; required for push. findTelegramChatId() shows it.
//   NOTIFY_DETAILS      "true" to include tenant names and amounts in pushes (default: no details,
//                       because Telegram sees the text)
// Without a token and chat ID, push falls back to e-mail. A push that fails is sent by e-mail instead.
const Notifier = (() => {
  // Telegram answers with JSON: { ok, result } or { ok: false, description }.
  function parse(response) {
    try {
      return JSON.parse(response.getContentText());
    } catch (e) {
      return { ok: false };
    }
  }

  function create(owner) {
    const properties = PropertiesService.getScriptProperties();
    const property = (name) => String(properties.getProperty(name) || "").trim();
    const channels = property("NOTIFY_CHANNELS")
      .toLowerCase()
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);
    if (channels.length === 0) channels.push("email");
    const token = property("TELEGRAM_BOT_TOKEN");
    const chatId = property("TELEGRAM_CHAT_ID");
    const pushOn = channels.includes("push") && token !== "" && chatId !== "";
    const emailOn = channels.includes("email") || !pushOn;
    if (channels.includes("push") && !pushOn) Logger.log("NOTIFY_CHANNELS asks for push but TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID is empty => e-mail instead");

    function email(message) {
      MailApp.sendEmail(owner, message.subject, message.body);
    }

    // Sends through the Bot API's sendMessage, as JSON, which carries UTF-8 text safely.
    function push(message) {
      const response = UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(HomeFinanceRules.telegramMessage(message, chatId)),
        muteHttpExceptions: true,
      });
      const code = response.getResponseCode();
      if (code < 200 || code >= 300) throw new Error(`Telegram answered ${code}: ${parse(response).description || "no description"}`);
    }

    function send(emailMessage, pushMessage) {
      if (pushOn) {
        try {
          push(pushMessage);
        } catch (e) {
          // A network error names the URL, which contains the token: keep the token out of the log.
          Logger.log(`Push failed (${String(e.message).split(token).join("…")}) => e-mail instead`);
          if (!emailOn) email(emailMessage);
        }
      }
      if (emailOn) email(emailMessage);
    }

    // Tells the owner why a daily job could not run, or finish (HomeFinanceRules.PROBLEMS). `pushText`:
    // for a push, when it must say less than the e-mail.
    function problem(text, kind = "check", pushText = text) {
      Logger.log(`${HomeFinanceRules.PROBLEMS[kind].subject}: ${text} ❌`);
      send(HomeFinanceRules.problemEmail(text, kind), HomeFinanceRules.problemPush(pushText, kind));
    }

    return { send, problem, details: property("NOTIFY_DETAILS").toLowerCase() === "true" };
  }

  return { create, parse };
})();

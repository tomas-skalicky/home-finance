// Daily check of overdue receivables (ADR-0006). For every active definition in the sheet
// "Upozornění" whose receivable is past due date + grace days and not paid (or not recorded):
//   1. notifies the owner (e-mail, push, or both; see Notifier below and ADR-0007),
//   2. creates a Gmail draft to the tenant (address: "Seznamy" column K), never sent automatically,
//   3. notifies the owner separately about that draft,
//   4. writes the period into "Upozorněno za období", so each period is alerted once.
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

    const alertsSheet = spreadsheet.getSheetByName(R.ALERTS.sheetName);
    if (!alertsSheet) {
      Logger.log(`No sheet "${R.ALERTS.sheetName}" => nothing to check`);
      return;
    }
    const alertValues = alertsSheet.getDataRange().getValues();
    const definitions = R.readDefinitions(alertValues[0] || [], alertValues.slice(1));
    if (!definitions.ok) {
      notifier.problem(`List „${R.ALERTS.sheetName}“ nemá sloupce: ${definitions.missingHeaders.join(", ")}.`);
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
    const emails = tenantEmails(spreadsheet);
    const lastAlertedColumn = R.findColumns(alertValues[0], R.ALERTS.headers).columns.lastAlertedPeriod.number;

    for (const definition of definitions.definitions) {
      if (!definition.active) continue;
      const result = R.checkOverdue(definition, receivables.rows, today);
      Logger.log(`${definition.counterparty} / ${definition.itemSubtype}: ${result.status} (${result.periodKey})`);
      if (result.status !== "overdue") continue;

      const tenantEmail = emails.get(definition.counterparty) || null;
      const spreadsheetUrl = spreadsheet.getUrl();
      notifier.send(
        R.ownerAlert(definition, result, { tenantEmail, spreadsheetUrl }),
        R.overduePush(definition, result, { details: notifier.details, spreadsheetUrl }),
      );

      if (tenantEmail) {
        const draft = R.tenantDraft(definition, result);
        const draftUrl = createDraft(tenantEmail, draft.subject, draft.body);
        notifier.send(
          R.draftNotice(definition, result, { tenantEmail, draftUrl }),
          R.draftPush(definition, result, { details: notifier.details, draftUrl }),
        );
      }

      // As text: Sheets would turn "2026-04" into a date, and the period would never match again.
      alertsSheet.getRange(definition.rowNumber, lastAlertedColumn).setNumberFormat("@").setValue(result.periodKey);
    }
  }

  // Tenant name → e-mail address: "Seznamy" column K, same row as the name in the tenants' named range.
  function tenantEmails(spreadsheet) {
    const { namesRangeName, sheetName, column } = HomeFinanceRules.TENANT_EMAILS;
    const emails = new Map();
    const names = spreadsheet.getRangeByName(namesRangeName);
    const sheet = spreadsheet.getSheetByName(sheetName);
    if (!names || !sheet) {
      Logger.log(`No named range ${namesRangeName} or sheet "${sheetName}" => no tenant e-mails`);
      return emails;
    }
    const nameValues = names.getValues();
    const emailValues = sheet.getRange(`${column}${names.getRow()}:${column}${names.getRow() + nameValues.length - 1}`).getValues();
    nameValues.forEach((row, i) => {
      const name = String(row[0] || "").trim();
      const email = String((emailValues[i] || [])[0] || "").trim();
      if (name && email) emails.set(name, email);
    });
    return emails;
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

// Delivers the owner's notifications by e-mail, by push, or both (ADR-0007). Configured in the
// script properties (Apps Script editor → Project settings → Script properties):
//   NOTIFY_CHANNELS  "email" (default), "push", or "email,push"
//   NTFY_TOPIC       the ntfy topic to publish to; required for push. Treat it like a password.
//   NTFY_SERVER      default https://ntfy.sh; a self-hosted ntfy server works the same way
//   NTFY_TOKEN       optional access token, for a protected topic
//   NTFY_DETAILS     "true" to include tenant names and amounts in pushes (default: no details,
//                    because the push service sees the text)
// Without a topic, push falls back to e-mail. A push that fails is sent by e-mail instead.
const Notifier = (() => {
  function create(owner) {
    const properties = PropertiesService.getScriptProperties();
    const channels = String(properties.getProperty("NOTIFY_CHANNELS") || "email")
      .split(",")
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean);
    const topic = String(properties.getProperty("NTFY_TOPIC") || "").trim();
    const server = String(properties.getProperty("NTFY_SERVER") || "https://ntfy.sh").trim().replace(/\/+$/, "");
    const token = String(properties.getProperty("NTFY_TOKEN") || "").trim();
    const pushOn = channels.includes("push") && topic !== "";
    const emailOn = channels.includes("email") || !pushOn;
    if (channels.includes("push") && topic === "") Logger.log("NOTIFY_CHANNELS asks for push but NTFY_TOPIC is empty => e-mail instead");

    function email(message) {
      MailApp.sendEmail(owner, message.subject, message.body);
    }

    // Publishes through ntfy's JSON API, which carries UTF-8 text safely.
    function push(message) {
      const headers = token ? { Authorization: `Bearer ${token}` } : {};
      const response = UrlFetchApp.fetch(server, {
        method: "post",
        contentType: "application/json",
        headers,
        payload: JSON.stringify(Object.assign({ topic }, message)),
        muteHttpExceptions: true,
      });
      const code = response.getResponseCode();
      if (code < 200 || code >= 300) throw new Error(`ntfy answered ${code}`);
    }

    function send(emailMessage, pushMessage) {
      if (pushOn) {
        try {
          push(pushMessage);
        } catch (e) {
          Logger.log(`Push failed (${e.message}) => e-mail instead`);
          if (!emailOn) email(emailMessage);
        }
      }
      if (emailOn) email(emailMessage);
    }

    // Tells the owner why the check could not run.
    function problem(text) {
      Logger.log(`${text} => Abort ❌`);
      send(
        { subject: "Kontrola plateb po splatnosti neproběhla", body: `${text}\n\nOpravte prosím tabulku; kontrola se zopakuje zítra.` },
        HomeFinanceRules.problemPush(text),
      );
    }

    return { send, problem, details: String(properties.getProperty("NTFY_DETAILS") || "").trim().toLowerCase() === "true" };
  }

  return { create };
})();

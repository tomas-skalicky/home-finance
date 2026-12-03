// Daily check of overdue receivables (ADR-0006). For every active definition in the sheet
// "Upozornění" whose receivable is past due date + grace days and not paid (or not recorded):
//   1. e-mails the owner an alert,
//   2. creates a Gmail draft to the tenant (address: "Seznamy" column K), never sent automatically,
//   3. e-mails the owner a separate notice about that draft,
//   4. writes the period into "Upozorněno za období", so each period is alerted once.
// All decisions and texts come from HomeFinanceRules (packages/rules).
//
// Setup, once: run installDailyOverdueCheck() from the Apps Script editor and allow the access.

// Entry point of the daily trigger.
function checkOverdueReceivables() {
  OverdueAlerts.run(new Date());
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
    const owner = Session.getEffectiveUser().getEmail();

    const alertsSheet = spreadsheet.getSheetByName(R.ALERTS.sheetName);
    if (!alertsSheet) {
      Logger.log(`No sheet "${R.ALERTS.sheetName}" => nothing to check`);
      return;
    }
    const alertValues = alertsSheet.getDataRange().getValues();
    const definitions = R.readDefinitions(alertValues[0] || [], alertValues.slice(1));
    if (!definitions.ok) {
      problem(owner, `List „${R.ALERTS.sheetName}“ nemá sloupce: ${definitions.missingHeaders.join(", ")}.`);
      return;
    }

    const receivablesSheet = spreadsheet.getSheetByName(R.RECEIVABLES_PAYABLES.sheetName);
    if (!receivablesSheet) {
      problem(owner, `Tabulka nemá list „${R.RECEIVABLES_PAYABLES.sheetName}“.`);
      return;
    }
    const headerRowNumber = R.RECEIVABLES_PAYABLES.headerRowNumber;
    const values = receivablesSheet.getDataRange().getValues();
    const header = values[headerRowNumber - 1] || [];
    const extra = R.detectExtraColumns(header);
    if (extra.dueDate === null) {
      problem(owner, `V listu „${R.RECEIVABLES_PAYABLES.sheetName}“ chybí sloupec se splatností (název obsahuje „splatn“).`);
      return;
    }
    const receivables = R.readReceivables(header, values.slice(headerRowNumber), extra, headerRowNumber + 1);
    if (!receivables.ok) {
      problem(owner, `V listu „${R.RECEIVABLES_PAYABLES.sheetName}“ chybí sloupce: ${receivables.missingHeaders.join(", ")}.`);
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
      const alert = R.ownerAlert(definition, result, { tenantEmail, spreadsheetUrl: spreadsheet.getUrl() });
      MailApp.sendEmail(owner, alert.subject, alert.body);

      if (tenantEmail) {
        const draft = R.tenantDraft(definition, result);
        const draftUrl = createDraft(tenantEmail, draft.subject, draft.body);
        const notice = R.draftNotice(definition, result, { tenantEmail, draftUrl });
        MailApp.sendEmail(owner, notice.subject, notice.body);
      }

      alertsSheet.getRange(definition.rowNumber, lastAlertedColumn).setValue(result.periodKey);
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

  // Tells the owner once per day why the check could not run.
  function problem(owner, message) {
    Logger.log(`${message} => Abort ❌`);
    MailApp.sendEmail(owner, "Kontrola plateb po splatnosti neproběhla", `${message}\n\nOpravte prosím tabulku; kontrola se zopakuje zítra.`);
  }

  return { run };
})();

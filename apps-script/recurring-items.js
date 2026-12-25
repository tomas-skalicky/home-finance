// Daily recording of recurring items (SCN-TEMPLATE-AUTO): for every active template in the sheet
// "Opakované položky" marked "Pevná částka", writes the receivable or liability of the period into
// "Pohledávky a závazky" once its usual entry date has come, unless the period is recorded already.
// So a rent nobody entered cannot cause a false overdue alert. Templates whose amount varies
// (energy) stay a click in the app ("Zapsat"). All decisions come from HomeFinanceRules.
//
// Setup, once: run installDailyRecurringItems() from the Apps Script editor and allow the access.

// Entry point of the daily trigger.
function recordRecurringItems() {
  RecurringItems.run(new Date());
}

// Creates the daily trigger (around 6:00, before the overdue check at 7:00), replacing an older one.
function installDailyRecurringItems() {
  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === "recordRecurringItems") ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger("recordRecurringItems").timeBased().everyDays(1).atHour(6).create();
  Logger.log("Daily recording of recurring items installed ✅");
}

const RecurringItems = (() => {
  // Returns the rows written, as "counterparty / type / period => row". The owner is told what keeps the
  // job from running or finishing: a rent that silently stops being recorded looks overdue.
  function run(now) {
    const R = HomeFinanceRules;
    const notifier = () => Notifier.create(Session.getEffectiveUser().getEmail());
    const spreadsheet = SpreadsheetApp.getActive();
    const templatesSheet = spreadsheet.getSheetByName(R.TEMPLATES.sheetName);
    if (!templatesSheet) {
      Logger.log(`No sheet "${R.TEMPLATES.sheetName}" => nothing to record`);
      return [];
    }
    const templateValues = templatesSheet.getDataRange().getValues();
    const templates = R.readTemplates(templateValues[R.TEMPLATES.headerRowNumber - 1] || [], templateValues.slice(R.TEMPLATES.headerRowNumber));
    if (!templates.ok) {
      notifier().problem(`List „${R.TEMPLATES.sheetName}“ nemá sloupce: ${templates.missingHeaders.join(", ")}.`, "record");
      return [];
    }

    const itemsSheet = spreadsheet.getSheetByName(R.RECEIVABLES_PAYABLES.sheetName);
    if (!itemsSheet) {
      notifier().problem(`Tabulka nemá list „${R.RECEIVABLES_PAYABLES.sheetName}“.`, "record");
      return [];
    }
    const headerRowNumber = R.RECEIVABLES_PAYABLES.headerRowNumber;
    const values = itemsSheet.getDataRange().getValues();
    const header = values[headerRowNumber - 1] || [];
    const items = R.readItems(header, values.slice(headerRowNumber), headerRowNumber + 1);
    if (!items.ok) {
      notifier().problem(`V listu „${R.RECEIVABLES_PAYABLES.sheetName}“ chybí sloupce: ${items.missingHeaders.join(", ")}.`, "record");
      return [];
    }
    const columns = R.findColumns(header, R.RECEIVABLES_PAYABLES.headers).columns;

    const written = [];
    // Each item on its own: an error in one must not keep the others from being recorded.
    const failed = [];
    const used = items.items.flatMap((i) => i.documentNumber || []);
    for (const { template, occurrence } of R.dueForAutoRecording(templates.templates, items.items, R.parseDate(now))) {
      const row = R.itemRowValues(header, template, occurrence, template.amount, used);
      if (row.missingHeaders) {
        notifier().problem(`V listu „${R.RECEIVABLES_PAYABLES.sheetName}“ chybí sloupce: ${row.missingHeaders.join(", ")}.`, "record");
        return written;
      }
      const name = `${template.counterparty} / ${R.itemLabel(template)} / ${occurrence.periodKey}`;
      try {
        // Dates as Date objects, so the sheet stores dates, not text.
        const cells = row.values.map((value, index) => (row.dateIndexes.includes(index) ? toDate(R.parts(value)) : value));
        itemsSheet.appendRow(cells);
        used.push(row.documentNumber);
        const rowNumber = itemsSheet.getLastRow();
        Logger.log(`Recorded ${name} => row ${rowNumber} ✅`);
        written.push(`${name} => row ${rowNumber}`);
        setDropdowns(spreadsheet, itemsSheet, columns, rowNumber, template);
      } catch (e) {
        Logger.log(`${name}: ${e.message} => next item ❌`);
        failed.push(`${name}: ${e.message}`);
      }
    }
    if (failed.length > 0) {
      const owner = notifier();
      const { text, pushText } = R.failedItems(failed, { details: owner.details });
      owner.problem(text, "recordPartly", pushText);
    }
    if (written.length === 0) Logger.log("Nothing to record today");
    return written;
  }

  function toDate({ year, month, day }) {
    return new Date(year, month - 1, day);
  }

  // Rows written by a script trigger no onEdit, so the new row gets its dependent dropdowns here,
  // like the app's add form does.
  function setDropdowns(spreadsheet, sheet, columns, rowNumber, template) {
    const R = HomeFinanceRules;
    const ranges = R.finalDependentRanges(R.receivablesPayablesChanges, "itemType", {
      itemType: template.itemType,
      itemSubtype: template.itemSubtype,
      counterparty: template.counterparty,
      itemKind: template.itemKind,
    });
    for (const key of Object.keys(ranges)) {
      const range = spreadsheet.getRangeByName(ranges[key]);
      if (!range) {
        Logger.log(`No named range "${ranges[key]}" => no dropdown in ${columns[key].letter}${rowNumber}`);
        continue;
      }
      const rule = SpreadsheetApp.newDataValidation().requireValueInRange(range, true).setAllowInvalid(false).build();
      sheet.getRange(rowNumber, columns[key].number).setDataValidation(rule);
    }
  }

  return { run };
})();

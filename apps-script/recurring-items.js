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
  // Returns the rows written, as "counterparty / type / period => row".
  function run(now) {
    const R = HomeFinanceRules;
    const spreadsheet = SpreadsheetApp.getActive();
    const templatesSheet = spreadsheet.getSheetByName(R.TEMPLATES.sheetName);
    if (!templatesSheet) {
      Logger.log(`No sheet "${R.TEMPLATES.sheetName}" => nothing to record`);
      return [];
    }
    const templateValues = templatesSheet.getDataRange().getValues();
    const templates = R.readTemplates(templateValues[R.TEMPLATES.headerRowNumber - 1] || [], templateValues.slice(R.TEMPLATES.headerRowNumber));
    if (!templates.ok) {
      Logger.log(`Sheet "${R.TEMPLATES.sheetName}" lacks columns: ${templates.missingHeaders.join(", ")} => Abort ❌`);
      return [];
    }

    const itemsSheet = spreadsheet.getSheetByName(R.RECEIVABLES_PAYABLES.sheetName);
    if (!itemsSheet) {
      Logger.log(`No sheet "${R.RECEIVABLES_PAYABLES.sheetName}" => Abort ❌`);
      return [];
    }
    const headerRowNumber = R.RECEIVABLES_PAYABLES.headerRowNumber;
    const values = itemsSheet.getDataRange().getValues();
    const header = values[headerRowNumber - 1] || [];
    const items = R.readItems(header, values.slice(headerRowNumber), headerRowNumber + 1);
    if (!items.ok) {
      Logger.log(`Sheet "${R.RECEIVABLES_PAYABLES.sheetName}" lacks columns: ${items.missingHeaders.join(", ")} => Abort ❌`);
      return [];
    }
    const columns = R.findColumns(header, R.RECEIVABLES_PAYABLES.headers).columns;

    const written = [];
    const used = items.items.flatMap((i) => i.documentNumber || []);
    for (const { template, occurrence } of R.dueForAutoRecording(templates.templates, items.items, R.parseDate(now))) {
      const row = R.itemRowValues(header, template, occurrence, template.amount, used);
      if (row.missingHeaders) {
        Logger.log(`Sheet "${R.RECEIVABLES_PAYABLES.sheetName}" lacks columns: ${row.missingHeaders.join(", ")} => Abort ❌`);
        return written;
      }
      used.push(row.documentNumber);
      // Dates as Date objects, so the sheet stores dates, not text.
      const cells = row.values.map((value, index) => (row.dateIndexes.includes(index) ? toDate(R.parts(value)) : value));
      itemsSheet.appendRow(cells);
      const rowNumber = itemsSheet.getLastRow();
      setDropdowns(spreadsheet, itemsSheet, columns, rowNumber, template);
      const line = `${template.counterparty} / ${R.itemLabel(template)} / ${occurrence.periodKey} => row ${rowNumber}`;
      Logger.log(`Recorded ${line} ✅`);
      written.push(line);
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

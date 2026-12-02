// onEdit rules for the sheet "Pohledávky a závazky". The sheet definition and the rules come from
// HomeFinanceRules (generated-rules.js, built from packages/rules), which the app uses too.
// They are read when an edit happens, not when this file loads: Apps Script loads files in no
// guaranteed order.
const PohladavkyAZavazkyHandlers = (() => {
  function handleEdit(editContext) {
    const { RECEIVABLES_PAYABLES, receivablesPayablesChanges } = HomeFinanceRules;
    const sheet = editContext.sheet;
    const editedRowNumber = editContext.rowNumber;

    Logger.log(`Edited cell: row ${editedRowNumber}, column ${editContext.columnNumber}`);
    if (editedRowNumber <= RECEIVABLES_PAYABLES.headerRowNumber) {
      Logger.log(`Edited row is <= header row ${RECEIVABLES_PAYABLES.headerRowNumber} => Abort ❌`);
      return;
    }

    const columns = OnEditUtils.findColumnsOrNull(sheet, RECEIVABLES_PAYABLES.headerRowNumber, RECEIVABLES_PAYABLES.headers);
    if (!columns) {
      return;
    }

    const editedKey = OnEditUtils.findEditedColumnKey(columns, editContext.columnNumber);
    if (!editedKey) {
      Logger.log("Edited column has no rule => No action needed");
      return;
    }

    const value = sheet.getRange(editedRowNumber, editContext.columnNumber).getValue();
    Logger.log(`${RECEIVABLES_PAYABLES.headers[editedKey]} (column ${columns[editedKey].letter}): ${value}`);
    OnEditUtils.applyChanges(
      editContext,
      columns,
      receivablesPayablesChanges(editedKey, value),
      `${RECEIVABLES_PAYABLES.headers[editedKey]} has been changed to "${value}"`,
    );
  }

  return {
    get sheetName() {
      return HomeFinanceRules.RECEIVABLES_PAYABLES.sheetName;
    },
    handleEdit,
  };
})();

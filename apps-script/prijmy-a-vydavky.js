// onEdit rules for the sheet "Příjmy a výdaje". The sheet definition and the rules come from
// HomeFinanceRules (generated-rules.js, built from packages/rules), which the app uses too.
// They are read when an edit happens, not when this file loads: Apps Script loads files in no
// guaranteed order.
const PrijmyAVydavkyHandlers = (() => {
  function handleEdit(editContext) {
    const { INCOME_EXPENSES, incomeExpensesChanges } = HomeFinanceRules;
    const sheet = editContext.sheet;
    const editedRowNumber = editContext.rowNumber;

    Logger.log(`Edited cell: row ${editedRowNumber}, column ${editContext.columnNumber}`);
    if (editedRowNumber <= INCOME_EXPENSES.headerRowNumber) {
      Logger.log(`Edited row is <= header row ${INCOME_EXPENSES.headerRowNumber} => Abort ❌`);
      return;
    }

    const columns = OnEditUtils.findColumnsOrNull(sheet, INCOME_EXPENSES.headerRowNumber, INCOME_EXPENSES.headers);
    if (!columns) {
      return;
    }

    const editedKey = OnEditUtils.findEditedColumnKey(columns, editContext.columnNumber);
    if (!editedKey) {
      Logger.log("Edited column has no rule => No action needed");
      return;
    }

    const value = sheet.getRange(editedRowNumber, editContext.columnNumber).getValue();
    Logger.log(`${INCOME_EXPENSES.headers[editedKey]} (column ${columns[editedKey].letter}): ${value}`);
    OnEditUtils.applyChanges(
      editContext,
      columns,
      incomeExpensesChanges(editedKey, value),
      `${INCOME_EXPENSES.headers[editedKey]} has been changed to "${value}"`,
    );
  }

  return {
    get sheetName() {
      return HomeFinanceRules.INCOME_EXPENSES.sheetName;
    },
    handleEdit,
  };
})();

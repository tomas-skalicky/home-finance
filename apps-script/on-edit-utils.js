const OnEditUtils = (() => {
  function toSingleCellEditContextOrNull(e) {
    if (!e || !e.source || !e.range) {
      Logger.log("Missing edit event data => Abort ❌");
      return null;
    }

    const editedRange = e.range;
    if (editedRange.getNumRows() !== 1 || editedRange.getNumColumns() !== 1) {
      Logger.log("Only single-cell edits are supported => Abort ❌");
      return null;
    }

    const sheet = editedRange.getSheet();
    return {
      source: e.source,
      range: editedRange,
      sheet: sheet,
      sheetName: sheet.getName(),
      rowNumber: editedRange.getRow(),
      columnNumber: editedRange.getColumn(),
    };
  }

  function getNamedRangeOrNull(source, rangeName, columnLetter) {
    const namedRange = source.getRangeByName(rangeName);
    if (!namedRange) {
      Logger.log(
        `No predefined range with name [${rangeName}] for column "${columnLetter}" found => Abort ❌`,
      );
      return null;
    }
    return namedRange;
  }

  function getRangeOrNull(source, rangeOrRangeName, columnLetter) {
    if (typeof rangeOrRangeName === "string") {
      return getNamedRangeOrNull(source, rangeOrRangeName, columnLetter);
    }
    if (rangeOrRangeName) {
      return rangeOrRangeName;
    }
    return null;
  }

  function setDataValidation(cell, range, rowNumber, columnLetter) {
    Logger.log(`Set data validation in the cell ${columnLetter}${rowNumber}`);
    const rule = SpreadsheetApp.newDataValidation()
      .requireValueInRange(range, true)
      .setAllowInvalid(false)
      .build();
    cell.setDataValidation(rule);
  }

  function setValidationAndClearCell(source, cell, rangeOrRangeName, rowNumber, columnLetter, reason) {
    const range = getRangeOrNull(source, rangeOrRangeName, columnLetter);
    if (!range) {
      Logger.log(`Resolution of range "${rangeOrRangeName}" ends up "null" -> => Abort ❌`);
      return;
    }
    setDataValidation(cell, range, rowNumber, columnLetter);
    Logger.log(`${reason} => Deleting contents in the cell ${columnLetter}${rowNumber}`);
    cell.clearContent();
  }

  // Finds the columns by their header text (HomeFinanceRules.findColumns), so inserting or moving
  // columns in the sheet does not silently break the handlers.
  // Returns { key: { index, number, letter } } for every key of headersByKey, or null if a header is missing.
  function findColumnsOrNull(sheet, headerRowNumber, headersByKey) {
    const headerRow = sheet.getRange(headerRowNumber, 1, 1, sheet.getLastColumn()).getValues()[0];
    const lookup = HomeFinanceRules.findColumns(headerRow, headersByKey);
    if (!lookup.ok) {
      Logger.log(
        `Headers ${lookup.missingHeaders.map((h) => `"${h}"`).join(", ")} not found in row ${headerRowNumber} of sheet "${sheet.getName()}" => Abort ❌`,
      );
      return null;
    }
    return lookup.columns;
  }

  function findEditedColumnKey(columns, columnNumber) {
    return Object.keys(columns).find((key) => columns[key].number === columnNumber) || null;
  }

  // Applies the dependent-column changes computed by HomeFinanceRules to the edited row.
  function applyChanges(editContext, columns, changes, reason) {
    if (changes.length === 0) {
      Logger.log("Empty value or nothing depends on this column => No action needed");
      return;
    }
    for (const change of changes) {
      const column = columns[change.columnKey];
      const cell = editContext.sheet.getRange(editContext.rowNumber, column.number);
      if (change.kind === "unknown") {
        Logger.log(`No list configured for "${change.value}" (column "${column.letter}") => Abort ❌`);
        continue;
      }
      // "blocked": until the column it depends on is filled in, the cell only accepts the value of
      // A1, which effectively blocks input.
      const range = change.kind === "range" ? change.rangeName : getEmptyRange(editContext.sheet);
      setValidationAndClearCell(editContext.source, cell, range, editContext.rowNumber, column.letter, reason);
    }
  }

  function getEmptyRange(sheet) {
    return sheet.getRange("A1");
  }

  return {
    toSingleCellEditContextOrNull,
    findColumnsOrNull,
    findEditedColumnKey,
    applyChanges,
  };
})();

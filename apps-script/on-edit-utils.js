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

  function columnNumberToLetter(columnNumber) {
    let columnLetter = "";
    let remaining = columnNumber;
    while (remaining > 0) {
      const remainder = (remaining - 1) % 26;
      columnLetter = String.fromCharCode(65 + remainder) + columnLetter; // 65 = 'A' in ASCII
      remaining = Math.floor((remaining - 1) / 26);
    }
    return columnLetter;
  }

  function normalizeHeader(value) {
    return String(value).replace(/\s+/g, " ").trim();
  }

  // Finds columns by their header text instead of fixed letters, so inserting or moving
  // columns in the sheet does not silently break the handlers.
  // Returns { key: { number, letter } } for every key of headersByKey, or null if a header is missing.
  function findColumnsByHeaderOrNull(sheet, headerRowNumber, headersByKey) {
    const headerValues = sheet
      .getRange(headerRowNumber, 1, 1, sheet.getLastColumn())
      .getValues()[0]
      .map(normalizeHeader);

    const columns = {};
    for (const [key, header] of Object.entries(headersByKey)) {
      const columnIndex = headerValues.indexOf(normalizeHeader(header));
      if (columnIndex === -1) {
        Logger.log(
          `Header "${header}" not found in row ${headerRowNumber} of sheet "${sheet.getName()}" => Abort ❌`,
        );
        return null;
      }
      const columnNumber = columnIndex + 1;
      columns[key] = { number: columnNumber, letter: columnNumberToLetter(columnNumber) };
    }
    return columns;
  }

  function getEmptyRange(sheet) {
    return sheet.getRange("A1");
  }

  return {
    toSingleCellEditContextOrNull,
    setValidationAndClearCell,
    findColumnsByHeaderOrNull,
    getEmptyRange,
  };
})();

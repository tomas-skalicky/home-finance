const PrijmyAVydavkyHandlers = (() => {
  const CONFIG = {
    sheetName: "Příjmy a výdaje",
    // Data starts in the row below the header row.
    headerRowNumber: 3,
    // Columns are found by their header text, so they keep working when columns are inserted or moved.
    headers: {
      documentType: "Druh dokladu",
      taxCategoryCode: "Daňový / Nedaňový",
      transactionType: "Popis transakce",
    },
    taxCategoryRangeByDocumentType: {
      "Příjem": "bereich__danovy_alebo_nedanovy_prijem",
      "Výdaj": "bereich__danovy_alebo_nedanovy_vydaj",
      "Závěrkový": "bereich__danovy_zavierkovy",
    },
    transactionTypeRangeByTaxCategoryCode: {
      PD: "bereich__druhy_danovych_prijmov",
      PN: "bereich__druhy_nedanovych_prijmov",
      VD: "bereich__druhy_danovych_vydavkov",
      VN: "bereich__druhy_nedanovych_vydavkov",
      VDZ: "bereich__druhy_zavierkovy",
    },
  };

  function handleEdit(editContext) {
    const source = editContext.source;
    const sheet = editContext.sheet;
    const editedColumnNumber = editContext.columnNumber;
    const editedRowNumber = editContext.rowNumber;

    Logger.log(`Edited cell: row ${editedRowNumber}, column ${editedColumnNumber}`);
    if (editedRowNumber <= CONFIG.headerRowNumber) {
      Logger.log(`Edited row is <= header row ${CONFIG.headerRowNumber} => Abort ❌`);
      return;
    }

    const columns = OnEditUtils.findColumnsByHeaderOrNull(sheet, CONFIG.headerRowNumber, CONFIG.headers);
    if (!columns) {
      return;
    }

    switch (editedColumnNumber) {
      case columns.documentType.number:
        onDocumentTypeEdit(source, sheet, editedRowNumber, columns);
        break;
      case columns.taxCategoryCode.number:
        onTaxCategoryCodeEdit(source, sheet, editedRowNumber, columns);
        break;
      case columns.transactionType.number:
        Logger.log("No action needed for this column");
        break;
      default:
        Logger.log(
          `Edited column is different from "${CONFIG.headers.documentType}" (${columns.documentType.letter}), "${CONFIG.headers.taxCategoryCode}" (${columns.taxCategoryCode.letter}) and "${CONFIG.headers.transactionType}" (${columns.transactionType.letter}) => No action needed`,
        );
    }
  }

  function onDocumentTypeEdit(source, sheet, editedRowNumber, columns) {
    const documentType = sheet.getRange(editedRowNumber, columns.documentType.number).getValue();
    Logger.log(`Document type (column ${columns.documentType.letter}): ${documentType}`);

    if (documentType == null || documentType === "") {
      Logger.log("Document type is `null` => Abort ❌");
      return;
    }

    OnEditUtils.setValidationAndClearCell(
      source,
      sheet.getRange(editedRowNumber, columns.taxCategoryCode.number),
      CONFIG.taxCategoryRangeByDocumentType[documentType],
      editedRowNumber,
      columns.taxCategoryCode.letter,
      `Document type has been changed to "${documentType}"`,
    );

    // Until a tax category code is chosen, the transaction type only accepts the value of A1,
    // which effectively blocks input in that column.
    OnEditUtils.setValidationAndClearCell(
      source,
      sheet.getRange(editedRowNumber, columns.transactionType.number),
      OnEditUtils.getEmptyRange(sheet),
      editedRowNumber,
      columns.transactionType.letter,
      `Document type has been changed to "${documentType}"`,
    );
  }

  function onTaxCategoryCodeEdit(source, sheet, editedRowNumber, columns) {
    const taxCategoryCode = sheet.getRange(editedRowNumber, columns.taxCategoryCode.number).getValue();
    Logger.log(`Tax category code (column ${columns.taxCategoryCode.letter}): ${taxCategoryCode}`);

    if (taxCategoryCode == null || taxCategoryCode === "") {
      Logger.log("Tax category code is `null` => Abort ❌");
      return;
    }

    OnEditUtils.setValidationAndClearCell(
      source,
      sheet.getRange(editedRowNumber, columns.transactionType.number),
      CONFIG.transactionTypeRangeByTaxCategoryCode[taxCategoryCode],
      editedRowNumber,
      columns.transactionType.letter,
      `Tax category code has been changed to "${taxCategoryCode}"`,
    );
  }

  return {
    sheetName: CONFIG.sheetName,
    handleEdit,
  };
})();

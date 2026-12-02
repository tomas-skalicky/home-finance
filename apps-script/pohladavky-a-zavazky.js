const PohladavkyAZavazkyHandlers = (() => {
  const CONFIG = {
    sheetName: "Pohledávky a závazky",
    // Data starts in the row below the header row.
    headerRowNumber: 6,
    // Columns are found by their header text, so they keep working when columns are inserted or moved.
    headers: {
      itemType: "Pohledávka / Závazek",
      itemSubtype: "Typ pohledávky / závazku",
      counterparty: "Odběratel / Dodavatel",
      itemKind: "Druh pohledávky / závazku",
    },
    // When the item type changes, each of these columns gets the dropdown list for that item type and is cleared.
    dependentColumns: [
      {
        columnKey: "itemSubtype",
        rangeNameByItemType: {
          "Pohledávka": "bereich__typy_pohladavok",
          "Závazek": "bereich__typy_zavazkov",
        },
      },
      {
        columnKey: "counterparty",
        rangeNameByItemType: {
          "Pohledávka": "bereich__odberatelia",
          "Závazek": "bereich__dodavatelia",
        },
      },
      {
        columnKey: "itemKind",
        rangeNameByItemType: {
          "Pohledávka": "bereich__druhy_pohladavok",
          "Závazek": "bereich__druhy_zavazkov",
        },
      },
    ],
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

    if (editedColumnNumber !== columns.itemType.number) {
      Logger.log(
        `Edited column is not "${CONFIG.headers.itemType}" (${columns.itemType.letter}) => No action needed`,
      );
      return;
    }

    onItemTypeEdit(source, sheet, editedRowNumber, columns);
  }

  function onItemTypeEdit(source, sheet, editedRowNumber, columns) {
    const itemType = sheet.getRange(editedRowNumber, columns.itemType.number).getValue();
    Logger.log(`Item type (column ${columns.itemType.letter}): ${itemType}`);

    if (itemType == null || itemType === "") {
      Logger.log("Item type is `null` => Abort ❌");
      return;
    }

    for (const dependentColumn of CONFIG.dependentColumns) {
      const column = columns[dependentColumn.columnKey];
      OnEditUtils.setValidationAndClearCell(
        source,
        sheet.getRange(editedRowNumber, column.number),
        dependentColumn.rangeNameByItemType[itemType],
        editedRowNumber,
        column.letter,
        `Item type has been changed to "${itemType}"`,
      );
    }
  }

  return {
    sheetName: CONFIG.sheetName,
    handleEdit,
  };
})();

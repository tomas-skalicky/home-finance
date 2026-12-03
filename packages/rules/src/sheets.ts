// The sheets of the tax-records spreadsheet, as far as the app and Apps Script rely on them.
// Only the columns listed here are required; a sheet may have any other columns too.
// Dropdown values live in named ranges of the spreadsheet (the "bereich__…" names), so they are
// read from the spreadsheet, never written here.

export const INCOME_EXPENSES = {
  sheetName: "Příjmy a výdaje",
  // Data starts in the row below the header row.
  headerRowNumber: 3,
  headers: {
    documentType: "Druh dokladu",
    taxCategoryCode: "Daňový / Nedaňový",
    transactionType: "Popis transakce",
  },
  // Named range with the allowed tax category codes, per document type.
  taxCategoryRangeByDocumentType: {
    "Příjem": "bereich__danovy_alebo_nedanovy_prijem",
    "Výdaj": "bereich__danovy_alebo_nedanovy_vydaj",
    "Závěrkový": "bereich__danovy_zavierkovy",
  },
  // Named range with the allowed transaction types, per tax category code.
  transactionTypeRangeByTaxCategoryCode: {
    PD: "bereich__druhy_danovych_prijmov",
    PN: "bereich__druhy_nedanovych_prijmov",
    VD: "bereich__druhy_danovych_vydavkov",
    VN: "bereich__druhy_nedanovych_vydavkov",
    VDZ: "bereich__druhy_zavierkovy",
  },
} as const;

export const RECEIVABLES_PAYABLES = {
  sheetName: "Pohledávky a závazky",
  headerRowNumber: 6,
  headers: {
    itemType: "Pohledávka / Závazek",
    itemSubtype: "Typ pohledávky / závazku",
    counterparty: "Odběratel / Dodavatel",
    itemKind: "Druh pohledávky / závazku",
  },
  // When the item type changes, each of these columns gets the list for that item type.
  dependentColumns: [
    {
      columnKey: "itemSubtype",
      rangeNameByItemType: { "Pohledávka": "bereich__typy_pohladavok", "Závazek": "bereich__typy_zavazkov" },
    },
    {
      columnKey: "counterparty",
      rangeNameByItemType: { "Pohledávka": "bereich__odberatelia", "Závazek": "bereich__dodavatelia" },
    },
    {
      columnKey: "itemKind",
      rangeNameByItemType: { "Pohledávka": "bereich__druhy_pohladavok", "Závazek": "bereich__druhy_zavazkov" },
    },
  ],
} as const;

export type IncomeExpensesKey = keyof typeof INCOME_EXPENSES.headers;
export type ReceivablesPayablesKey = keyof typeof RECEIVABLES_PAYABLES.headers;

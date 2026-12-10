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
    Příjem: "bereich__danovy_alebo_nedanovy_prijem",
    Výdaj: "bereich__danovy_alebo_nedanovy_vydaj",
    Závěrkový: "bereich__danovy_zavierkovy",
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
  // Optional: the properties the item concerns. Part of the item's identity (SCN-ITEM-IDENTITY), so a tenant
  // of two flats has two recurring rents. A sheet without the column has no property on any row.
  optionalHeaders: {
    property: "Týkající se těchto nemovitostí",
  },
  // When the item type changes, each of these columns gets the list for that item type.
  dependentColumns: [
    {
      columnKey: "itemSubtype",
      rangeNameByItemType: { Pohledávka: "bereich__typy_pohladavok", Závazek: "bereich__typy_zavazkov" },
    },
    {
      columnKey: "counterparty",
      rangeNameByItemType: { Pohledávka: "bereich__odberatelia", Závazek: "bereich__dodavatelia" },
    },
    {
      columnKey: "itemKind",
      rangeNameByItemType: { Pohledávka: "bereich__druhy_pohladavok", Závazek: "bereich__druhy_zavazkov" },
    },
  ],
} as const;

// "Zásoby a majetek": stock and assets, with their depreciation. Only the tax overview reads it, and
// only its depreciation rows (SCN-TAX-DEPRECIATION). Its header row is not fixed: it is the first row with
// these headers. The date and property columns are found as on "Příjmy a výdaje".
export const ASSETS = {
  sheetName: "Zásoby a majetek",
  headers: {
    amount: "Peněžní suma",
    kind: "Druh",
  },
  // Values of "Druh": depreciation that is a tax expense, and depreciation that cannot be claimed.
  kinds: {
    depreciation: "Odpisy",
    nonDeductibleDepreciation: "Odpisy, které není možné uplatnit",
  },
} as const;

// The header of the property column, shared by "Pohledávky a závazky", "Opakované položky" and
// "Upozornění" (SCN-ITEM-IDENTITY).
export const PROPERTY_HEADER = RECEIVABLES_PAYABLES.optionalHeaders.property;

// The sheet with the dropdown lists. Each list is a named range ("bereich__…") of one column in
// this sheet; the app edits the lists through those named ranges, so other cells stay untouched.
export const LISTS = {
  sheetName: "Seznamy",
  headerRowNumber: 1,
} as const;

// Approved exceptions to "the due date is a date": pairs of a document number and the text its due
// date cell holds (SCN-DUE-EXCEPTION). They are data of the records, so they live in the spreadsheet,
// shared by all devices. The app creates the sheet with the first approval.
export const DUE_DATE_EXCEPTIONS = {
  sheetName: "Výjimky splatnosti",
  headerRowNumber: 1,
  headers: {
    documentNumber: "Interní číslo dokladu",
    dueDate: "Datum splatnosti",
  },
} as const;

// Sheets without rules of their own are shown from this header row unless the owner picks another.
export const DEFAULT_HEADER_ROW_NUMBER = 1;

export type IncomeExpensesKey = keyof typeof INCOME_EXPENSES.headers;
export type ReceivablesPayablesKey = keyof typeof RECEIVABLES_PAYABLES.headers;

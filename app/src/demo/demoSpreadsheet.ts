// The demo spreadsheet (ADR-0001, section 6): the structure the app and Apps Script rely on, with
// made-up data only. Required headers and named ranges come from @home-finance/rules, so the demo
// always matches the rules. The other columns (date, amount, …) are an assumed layout for testing.
// The sheets "Opakované položky" and "Upozornění" are not part of the demo: the app creates the first
// when a template or alert is saved (the tenants' e-mail addresses are entered there, SCN-ALERT-TEMPLATE), the
// second when a proposal is rejected (SCN-ALERT-REJECT).
import { ASSETS, INCOME_EXPENSES, LISTS, RECEIVABLES_PAYABLES } from "@home-finance/rules";

export const DEMO_TITLE = "Domácí finance – demo (vymyšlená data)";
export const LISTS_SHEET = LISTS.sheetName;
const TENANTS_RANGE = "bereich__odberatelia";

// Values of every named range the rules use, plus the two top-level type lists; each in alphabetical
// order, as the app keeps them (SCN-LISTS-SORTED).
export const DEMO_LISTS: Record<string, string[]> = {
  bereich__druh_dokladu: Object.keys(INCOME_EXPENSES.taxCategoryRangeByDocumentType),
  bereich__danovy_alebo_nedanovy_prijem: ["PD", "PN"],
  bereich__danovy_alebo_nedanovy_vydaj: ["VD", "VN"],
  bereich__danovy_zavierkovy: ["VDZ"],
  bereich__druhy_danovych_prijmov: ["Nájemné", "Smluvní pokuta", "Zálohy na služby"],
  bereich__druhy_nedanovych_prijmov: ["Kauce", "Vrácení přeplatku"],
  bereich__druhy_danovych_vydavkov: ["Daň z nemovitých věcí", "Opravy a údržba", "Pojištění nemovitosti", "Poplatek správci"],
  bereich__druhy_nedanovych_vydavkov: ["Technické zhodnocení", "Vrácení kauce"],
  bereich__druhy_zavierkovy: ["Časové rozlišení", "Odpisy"],
  bereich__pohladavka_alebo_zavazok: ["Pohledávka", "Závazek"],
  bereich__typy_pohladavok: ["Nájemné", "Služby", "Vyúčtování"],
  bereich__typy_zavazkov: ["Energie", "Opravy", "Správa domu", "Vrácení kauce"],
  bereich__odberatelia: ["Nájemce A (demo)", "Nájemce B (demo)", "Nájemce C (demo)", "Nájemce D (demo)"],
  // Tenant D moved out and is owed the deposit back: a counterparty of a liability too.
  bereich__dodavatelia: ["Energie Demo s.r.o.", "Nájemce D (demo)", "Správa Demo a.s."],
  bereich__druhy_pohladavok: ["Dlouhodobá", "Krátkodobá"],
  bereich__druhy_zavazkov: ["Dlouhodobý", "Krátkodobý"],
};

const I = INCOME_EXPENSES.headers;
const R = RECEIVABLES_PAYABLES.headers;

export const DEMO_INCOME_HEADERS = ["Datum", "Číslo dokladu", I.documentType, I.taxCategoryCode, I.transactionType, "Nemovitost", "Částka", "Poznámka"];
export const DEMO_INCOME_ROWS: (string | number)[][] = [
  ["2026-01-05", "P-2026-001", "Příjem", "PD", "Nájemné", "Byt A (demo)", 15000, "leden"],
  ["2026-01-12", "V-2026-001", "Výdaj", "VD", "Opravy a údržba", "Byt A (demo)", 2400, "kohoutek"],
  ["2026-02-05", "P-2026-002", "Příjem", "PD", "Nájemné", "Byt A (demo)", 15000, "únor"],
  ["2026-02-20", "P-2026-003", "Příjem", "PN", "Kauce", "Byt B (demo)", 30000, "nový nájemce"],
  ["2026-03-01", "V-2026-002", "Výdaj", "VD", "Pojištění nemovitosti", "Byt B (demo)", 3600, ""],
  ["2026-12-31", "Z-2026-001", "Závěrkový", "VDZ", "Odpisy", "Byt A (demo)", 42000, "roční odpis"],
];

// "Zásoby a majetek" (SCN-TAX-DEPRECIATION): only "Druh" and "Peněžní suma" are known from the owner's sheet, the
// other columns are assumed. Amounts are negative, as the owner writes them. The depreciation is on
// Byt B, so it adds to the VDZ row of Byt A in "Příjmy a výdaje" without duplicating it.
export const DEMO_ASSETS_HEADER_ROW_NUMBER = 2;
export const DEMO_ASSETS_HEADERS = ["Datum", "Název", ASSETS.headers.kind, "Nemovitost", ASSETS.headers.amount, "Poznámka"];
export const DEMO_ASSETS_ROWS: (string | number)[][] = [
  ["2026-01-15", "Kuchyňská linka (demo)", "Pořízení", "Byt B (demo)", -60000, "není výdaj roku"],
  ["2026-12-31", "Kuchyňská linka (demo)", ASSETS.kinds.depreciation, "Byt B (demo)", -12000, "roční odpis"],
  ["2026-12-31", "Automobil (demo)", ASSETS.kinds.nonDeductibleDepreciation, "Byt B (demo)", -4000, "soukromé užití"],
];

export const DEMO_RECEIVABLES_HEADERS = ["Datum vzniku", R.itemType, R.itemSubtype, R.counterparty, R.itemKind, "Částka", "Splatnost", "Uhrazeno"];
// Monthly rent of two tenants (A due on the 15th, B on the 10th), with the latest of A's unpaid, so
// the alerts have something to find; plus one-off items.
const rent = (tenant: string, month: string, day: number, amount: number, paid: string): (string | number)[] => [
  `${month}-01`,
  "Pohledávka",
  "Nájemné",
  tenant,
  "Krátkodobá",
  amount,
  `${month}-${String(day).padStart(2, "0")}`,
  paid,
];
export const DEMO_RECEIVABLES_ROWS: (string | number)[][] = [
  rent("Nájemce A (demo)", "2026-01", 15, 15000, "ano"),
  rent("Nájemce B (demo)", "2026-01", 10, 12000, "ano"),
  rent("Nájemce A (demo)", "2026-02", 15, 15000, "ano"),
  rent("Nájemce B (demo)", "2026-02", 10, 12000, "ano"),
  rent("Nájemce A (demo)", "2026-03", 15, 15000, "ano"),
  rent("Nájemce B (demo)", "2026-03", 10, 12000, "ano"),
  ["2026-03-20", "Závazek", "Energie", "Energie Demo s.r.o.", "Krátkodobý", 1800, "2026-04-10", "ano"],
  rent("Nájemce A (demo)", "2026-04", 15, 15000, "ne"),
  rent("Nájemce B (demo)", "2026-04", 10, 12000, "ano"),
  ["2026-04-20", "Pohledávka", "Vyúčtování", "Nájemce B (demo)", "Krátkodobá", 2200, "2026-05-31", "ne"],
  // A new tenant with a single receivable: no regular series yet, so the alerts propose a starting point.
  rent("Nájemce C (demo)", "2026-04", 5, 9000, "ano"),
  // The owner's liability to a former tenant: never a reason for an alert.
  ["2026-03-31", "Závazek", "Vrácení kauce", "Nájemce D (demo)", "Krátkodobý", 30000, "2026-04-30", "ne"],
];

const INCOME_ID = 1;
const RECEIVABLES_ID = 2;
const LISTS_ID = 3;
const ASSETS_ID = 4;

type CellValue = string | number;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Sheets stores dates as days since 30 December 1899.
export function dateSerial(isoDate: string): number {
  const [, y, m, d] = ISO_DATE.exec(isoDate)!;
  return (Date.UTC(Number(y), Number(m) - 1, Number(d)) - Date.UTC(1899, 11, 30)) / 86_400_000;
}

const cell = (v: CellValue) => {
  if (typeof v === "number") {
    return { userEnteredValue: { numberValue: v }, userEnteredFormat: { numberFormat: { type: "NUMBER", pattern: "#,##0.00" } } };
  }
  if (ISO_DATE.test(v)) {
    return { userEnteredValue: { numberValue: dateSerial(v) }, userEnteredFormat: { numberFormat: { type: "DATE", pattern: "d. M. yyyy" } } };
  }
  return { userEnteredValue: { stringValue: v } };
};
const rows = (values: CellValue[][]) => values.map((row) => ({ values: row.map(cell) }));

// Rows above the header row: a title, then blank rows.
function withTitle(title: string, headerRowNumber: number, headers: string[], data: CellValue[][]): CellValue[][] {
  const blank = Array.from({ length: headerRowNumber - 2 }, () => [""]);
  return [[title], ...blank, headers, ...data];
}

// Columns of the lists sheet: every list in its own column, with the tenants in J like the real
// spreadsheet.
export function listColumns(): { header: string; values: string[]; rangeName: string }[] {
  const others = Object.keys(DEMO_LISTS).filter((name) => name !== TENANTS_RANGE);
  const column = (name: string) => ({ header: name, values: DEMO_LISTS[name]!, rangeName: name });
  return [...others.slice(0, 9).map(column), column(TENANTS_RANGE), ...others.slice(9).map(column)];
}

// Body of spreadsheets.create.
export function demoSpreadsheetBody() {
  const columns = listColumns();
  const longest = Math.max(...columns.map((c) => c.values.length));
  const listRows: CellValue[][] = [columns.map((c) => c.header), ...Array.from({ length: longest }, (_, i) => columns.map((c) => c.values[i] ?? ""))];
  return {
    properties: { title: DEMO_TITLE, locale: "cs_CZ" },
    sheets: [
      {
        properties: { sheetId: INCOME_ID, title: INCOME_EXPENSES.sheetName, gridProperties: { frozenRowCount: INCOME_EXPENSES.headerRowNumber } },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: rows(withTitle("Příjmy a výdaje (demo)", INCOME_EXPENSES.headerRowNumber, DEMO_INCOME_HEADERS, DEMO_INCOME_ROWS)),
          },
        ],
      },
      {
        properties: {
          sheetId: RECEIVABLES_ID,
          title: RECEIVABLES_PAYABLES.sheetName,
          gridProperties: { frozenRowCount: RECEIVABLES_PAYABLES.headerRowNumber },
        },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: rows(withTitle("Pohledávky a závazky (demo)", RECEIVABLES_PAYABLES.headerRowNumber, DEMO_RECEIVABLES_HEADERS, DEMO_RECEIVABLES_ROWS)),
          },
        ],
      },
      {
        properties: { sheetId: ASSETS_ID, title: ASSETS.sheetName, gridProperties: { frozenRowCount: DEMO_ASSETS_HEADER_ROW_NUMBER } },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: rows(withTitle("Zásoby a majetek (demo)", DEMO_ASSETS_HEADER_ROW_NUMBER, DEMO_ASSETS_HEADERS, DEMO_ASSETS_ROWS)),
          },
        ],
      },
      {
        properties: { sheetId: LISTS_ID, title: LISTS_SHEET },
        data: [{ startRow: 0, startColumn: 0, rowData: rows(listRows) }],
      },
    ],
  };
}

// Requests for spreadsheets.batchUpdate after creation: named ranges for every list, and dropdowns
// on the type columns that start each dependent chain.
export function demoSetupRequests() {
  const namedRanges = listColumns().map(({ rangeName, values }, column) => ({
    addNamedRange: {
      namedRange: {
        name: rangeName,
        range: { sheetId: LISTS_ID, startRowIndex: 1, endRowIndex: 1 + values.length, startColumnIndex: column, endColumnIndex: column + 1 },
      },
    },
  }));
  const dropdown = (sheetId: number, headerRowNumber: number, columnIndex: number, rangeName: string) => ({
    setDataValidation: {
      range: { sheetId, startRowIndex: headerRowNumber, endRowIndex: headerRowNumber + 500, startColumnIndex: columnIndex, endColumnIndex: columnIndex + 1 },
      rule: { condition: { type: "ONE_OF_RANGE", values: [{ userEnteredValue: `=${rangeName}` }] }, strict: true, showCustomUi: true },
    },
  });
  return [
    ...namedRanges,
    dropdown(INCOME_ID, INCOME_EXPENSES.headerRowNumber, DEMO_INCOME_HEADERS.indexOf(I.documentType), "bereich__druh_dokladu"),
    dropdown(RECEIVABLES_ID, RECEIVABLES_PAYABLES.headerRowNumber, DEMO_RECEIVABLES_HEADERS.indexOf(R.itemType), "bereich__pohladavka_alebo_zavazok"),
  ];
}

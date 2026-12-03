// The demo spreadsheet (ADR-0001, section 6): the structure the app and Apps Script rely on, with
// made-up data only. Required headers and named ranges come from @home-finance/rules, so the demo
// always matches the rules. The other columns (date, amount, …) are an assumed layout for testing.
import { INCOME_EXPENSES, RECEIVABLES_PAYABLES, TENANT_EMAILS } from "@home-finance/rules";

export const DEMO_TITLE = "Domácí finance – demo (vymyšlená data)";
// Same name as in the real spreadsheet; tenant e-mails are in its column K (ADR-0006).
export const LISTS_SHEET = TENANT_EMAILS.sheetName;
export const EMAIL_HEADER = "E-mail odběratele";
// Made-up addresses on the reserved example.com domain.
export const DEMO_TENANT_EMAILS: Record<string, string> = {
  "Nájemce A (demo)": "najemce.a@example.com",
  "Nájemce B (demo)": "najemce.b@example.com",
  "Nájemce C (demo)": "najemce.c@example.com",
};

// Values of every named range the rules use, plus the two top-level type lists.
export const DEMO_LISTS: Record<string, string[]> = {
  bereich__druh_dokladu: Object.keys(INCOME_EXPENSES.taxCategoryRangeByDocumentType),
  bereich__danovy_alebo_nedanovy_prijem: ["PD", "PN"],
  bereich__danovy_alebo_nedanovy_vydaj: ["VD", "VN"],
  bereich__danovy_zavierkovy: ["VDZ"],
  bereich__druhy_danovych_prijmov: ["Nájemné", "Zálohy na služby", "Smluvní pokuta"],
  bereich__druhy_nedanovych_prijmov: ["Kauce", "Vrácení přeplatku"],
  bereich__druhy_danovych_vydavkov: ["Opravy a údržba", "Pojištění nemovitosti", "Daň z nemovitých věcí", "Poplatek správci"],
  bereich__druhy_nedanovych_vydavkov: ["Vrácení kauce", "Technické zhodnocení"],
  bereich__druhy_zavierkovy: ["Odpisy", "Časové rozlišení"],
  bereich__pohladavka_alebo_zavazok: ["Pohledávka", "Závazek"],
  bereich__typy_pohladavok: ["Nájemné", "Služby", "Vyúčtování"],
  bereich__typy_zavazkov: ["Energie", "Správa domu", "Opravy"],
  bereich__odberatelia: ["Nájemce A (demo)", "Nájemce B (demo)", "Nájemce C (demo)"],
  bereich__dodavatelia: ["Energie Demo s.r.o.", "Správa Demo a.s."],
  bereich__druhy_pohladavok: ["Krátkodobá", "Dlouhodobá"],
  bereich__druhy_zavazkov: ["Krátkodobý", "Dlouhodobý"],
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
];

const INCOME_ID = 1;
const RECEIVABLES_ID = 2;
const LISTS_ID = 3;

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

// Columns of the lists sheet: every list in its own column, with the tenants in J and their e-mails
// in K, like the real spreadsheet.
export function listColumns(): { header: string; values: string[]; rangeName: string | null }[] {
  const tenants = TENANT_EMAILS.namesRangeName;
  const others = Object.keys(DEMO_LISTS).filter((name) => name !== tenants);
  const column = (name: string) => ({ header: name, values: DEMO_LISTS[name]!, rangeName: name });
  const emails = { header: EMAIL_HEADER, values: DEMO_LISTS[tenants]!.map((t) => DEMO_TENANT_EMAILS[t] ?? ""), rangeName: null };
  return [...others.slice(0, 9).map(column), column(tenants), emails, ...others.slice(9).map(column)];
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
        properties: { sheetId: LISTS_ID, title: LISTS_SHEET },
        data: [{ startRow: 0, startColumn: 0, rowData: rows(listRows) }],
      },
    ],
  };
}

// Requests for spreadsheets.batchUpdate after creation: named ranges for every list, and dropdowns
// on the type columns that start each dependent chain.
export function demoSetupRequests() {
  const namedRanges = listColumns().flatMap(({ rangeName, values }, column) =>
    rangeName
      ? [
          {
            addNamedRange: {
              namedRange: {
                name: rangeName,
                range: { sheetId: LISTS_ID, startRowIndex: 1, endRowIndex: 1 + values.length, startColumnIndex: column, endColumnIndex: column + 1 },
              },
            },
          },
        ]
      : [],
  );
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

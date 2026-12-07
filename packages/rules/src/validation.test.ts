import { describe, expect, it } from "vitest";
import { namedRangesFor, readDueDateExceptions, validateRows } from "./validation";

const INCOME_HEADER = ["Datum", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Částka"];
const LISTS = new Map<string, string[]>([
  ["bereich__danovy_alebo_nedanovy_prijem", ["PD", "PN"]],
  ["bereich__danovy_alebo_nedanovy_vydaj", ["VD", "VN"]],
  ["bereich__druhy_danovych_prijmov", ["Nájemné"]],
  ["bereich__druhy_danovych_vydavkov", ["Opravy"]],
  ["bereich__typy_pohladavok", ["Nájemné"]],
  ["bereich__odberatelia", ["Nájemce A"]],
  ["bereich__druhy_pohladavok", ["Krátkodobá"]],
]);
const ROOT = ["Příjem", "Výdaj", "Závěrkový"];

// covers: SCN-VALIDATE-DATA
describe("validateRows", () => {
  it("accepts rows whose values follow the dropdown chain, and empty rows", () => {
    const result = validateRows(
      "incomeExpenses",
      INCOME_HEADER,
      [
        ["1. 1. 2026", "Příjem", "PD", "Nájemné", "100"],
        ["", "", "", "", ""],
      ],
      LISTS,
      ROOT,
      4,
    );
    expect(result).toEqual({
      ok: true,
      rows: [
        { rowNumber: 4, issues: [] },
        { rowNumber: 5, issues: [] },
      ],
    });
  });

  it("reports values the chain does not allow, and missing choices", () => {
    const result = validateRows(
      "incomeExpenses",
      INCOME_HEADER,
      [
        ["", "Výdaj", "PD", "Nájemné", ""],
        ["", "Příjem", "PN", "", ""],
      ],
      LISTS,
      ROOT,
      4,
    );
    expect(result.ok && result.rows[0]!.issues).toEqual([
      { kind: "not-allowed", columnKey: "taxCategoryCode", header: "Daňový / Nedaňový", value: "PD", allowed: ["VD", "VN"] },
    ]);
    // PN's list is not loaded here, so only the empty transaction type is reported.
    expect(result.ok && result.rows[1]!.issues).toEqual([{ kind: "missing", columnKey: "transactionType", header: "Popis transakce" }]);
  });

  it("reports an unknown root value and dependent values without a root", () => {
    const result = validateRows(
      "incomeExpenses",
      INCOME_HEADER,
      [
        ["", "Jiný", "", "", ""],
        ["", "", "PD", "", ""],
      ],
      LISTS,
      ROOT,
      4,
    );
    expect(result.ok && result.rows[0]!.issues[0]).toMatchObject({ kind: "not-allowed", columnKey: "documentType", value: "Jiný" });
    expect(result.ok && result.rows[1]!.issues).toEqual([
      { kind: "missing-parent", columnKey: "taxCategoryCode", header: "Daňový / Nedaňový", value: "PD", parentHeader: "Druh dokladu" },
    ]);
  });

  it("checks due dates and amounts of receivables", () => {
    const header = ["Pohledávka / Závazek", "Typ pohledávky / závazku", "Odběratel / Dodavatel", "Druh pohledávky / závazku", "Částka", "Splatnost"];
    const result = validateRows("receivablesPayables", header, [["Pohledávka", "Nájemné", "Nájemce A", "Krátkodobá", "hodně", "zítra"]], LISTS, null, 7);
    expect(result.ok && result.rows[0]!.issues).toEqual([
      { kind: "not-a-date", header: "Splatnost", value: "zítra", documentNumber: "" },
      { kind: "not-a-number", header: "Částka", value: "hodně" },
    ]);
  });

  it("reports missing headers instead of guessing", () => {
    expect(validateRows("incomeExpenses", ["Datum"], [], LISTS, ROOT, 4)).toMatchObject({ ok: false });
  });

  it("lists the named ranges each sheet needs", () => {
    expect(namedRangesFor("incomeExpenses")).toHaveLength(8);
    expect(namedRangesFor("receivablesPayables")).toHaveLength(6);
  });
});

// covers: SCN-DUE-EXCEPTION
describe("due date exceptions", () => {
  const header = [
    "Pohledávka / Závazek",
    "Typ pohledávky / závazku",
    "Odběratel / Dodavatel",
    "Druh pohledávky / závazku",
    "Splatnost",
    "Interní číslo dokladu",
  ];
  const exceptions = readDueDateExceptions([
    ["Interní číslo dokladu", "Datum splatnosti"],
    ["DEMO-001", "-"],
  ]);

  it("accepts only the approved pair of document number and due date text", () => {
    const rows = [
      ["", "", "", "", "-", "DEMO-001"],
      ["", "", "", "", "suma", "DEMO-001"],
      ["", "", "", "", "-", "DEMO-002"],
    ];
    const result = validateRows("receivablesPayables", header, rows, new Map(), null, 7, exceptions);
    expect(result.ok && result.rows.map((r) => r.issues.length)).toEqual([0, 1, 1]);
  });
});

// Generated from packages/rules by scripts/build-apps-script-rules.mjs. Do not edit.
// eslint-disable
"use strict";
var HomeFinanceRules = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // packages/rules/src/index.ts
  var index_exports = {};
  __export(index_exports, {
    DEPENDENT_SHEETS: () => DEPENDENT_SHEETS,
    INCOME_EXPENSES: () => INCOME_EXPENSES,
    RECEIVABLES_PAYABLES: () => RECEIVABLES_PAYABLES,
    columnNumberToLetter: () => columnNumberToLetter,
    finalDependentRanges: () => finalDependentRanges,
    findColumns: () => findColumns,
    incomeExpensesChanges: () => incomeExpensesChanges,
    normalizeHeader: () => normalizeHeader,
    receivablesPayablesChanges: () => receivablesPayablesChanges
  });

  // packages/rules/src/columns.ts
  function columnNumberToLetter(columnNumber) {
    if (!Number.isInteger(columnNumber) || columnNumber < 1) {
      throw new RangeError(`Invalid column number: ${columnNumber}`);
    }
    let letter = "";
    let remaining = columnNumber;
    while (remaining > 0) {
      const remainder = (remaining - 1) % 26;
      letter = String.fromCharCode(65 + remainder) + letter;
      remaining = Math.floor((remaining - 1) / 26);
    }
    return letter;
  }
  function normalizeHeader(value) {
    return String(value ?? "").replace(/\s+/g, " ").trim();
  }
  function findColumns(headerRow, headersByKey) {
    const normalized = headerRow.map(normalizeHeader);
    const columns = {};
    const missingHeaders = [];
    for (const key of Object.keys(headersByKey)) {
      const index = normalized.indexOf(normalizeHeader(headersByKey[key]));
      if (index === -1) {
        missingHeaders.push(headersByKey[key]);
        continue;
      }
      columns[key] = { index, number: index + 1, letter: columnNumberToLetter(index + 1) };
    }
    return missingHeaders.length > 0 ? { ok: false, missingHeaders } : { ok: true, columns };
  }

  // packages/rules/src/sheets.ts
  var INCOME_EXPENSES = {
    sheetName: "Příjmy a výdaje",
    // Data starts in the row below the header row.
    headerRowNumber: 3,
    headers: {
      documentType: "Druh dokladu",
      taxCategoryCode: "Daňový / Nedaňový",
      transactionType: "Popis transakce"
    },
    // Named range with the allowed tax category codes, per document type.
    taxCategoryRangeByDocumentType: {
      "Příjem": "bereich__danovy_alebo_nedanovy_prijem",
      "Výdaj": "bereich__danovy_alebo_nedanovy_vydaj",
      "Závěrkový": "bereich__danovy_zavierkovy"
    },
    // Named range with the allowed transaction types, per tax category code.
    transactionTypeRangeByTaxCategoryCode: {
      PD: "bereich__druhy_danovych_prijmov",
      PN: "bereich__druhy_nedanovych_prijmov",
      VD: "bereich__druhy_danovych_vydavkov",
      VN: "bereich__druhy_nedanovych_vydavkov",
      VDZ: "bereich__druhy_zavierkovy"
    }
  };
  var RECEIVABLES_PAYABLES = {
    sheetName: "Pohledávky a závazky",
    headerRowNumber: 6,
    headers: {
      itemType: "Pohledávka / Závazek",
      itemSubtype: "Typ pohledávky / závazku",
      counterparty: "Odběratel / Dodavatel",
      itemKind: "Druh pohledávky / závazku"
    },
    // When the item type changes, each of these columns gets the list for that item type.
    dependentColumns: [
      {
        columnKey: "itemSubtype",
        rangeNameByItemType: { "Pohledávka": "bereich__typy_pohladavok", "Závazek": "bereich__typy_zavazkov" }
      },
      {
        columnKey: "counterparty",
        rangeNameByItemType: { "Pohledávka": "bereich__odberatelia", "Závazek": "bereich__dodavatelia" }
      },
      {
        columnKey: "itemKind",
        rangeNameByItemType: { "Pohledávka": "bereich__druhy_pohladavok", "Závazek": "bereich__druhy_zavazkov" }
      }
    ]
  };

  // packages/rules/src/dependentFields.ts
  function isEmpty(value) {
    return value === null || value === void 0 || String(value).trim() === "";
  }
  function lookup(table, value) {
    return Object.prototype.hasOwnProperty.call(table, String(value)) ? table[String(value)] ?? null : null;
  }
  function incomeExpensesChanges(edited, value) {
    if (isEmpty(value)) return [];
    const text = String(value);
    if (edited === "documentType") {
      const rangeName = lookup(INCOME_EXPENSES.taxCategoryRangeByDocumentType, text);
      return [
        rangeName ? { columnKey: "taxCategoryCode", kind: "range", rangeName } : { columnKey: "taxCategoryCode", kind: "unknown", value: text },
        // Until a tax category code is chosen, no transaction type can be entered.
        { columnKey: "transactionType", kind: "blocked" }
      ];
    }
    if (edited === "taxCategoryCode") {
      const rangeName = lookup(INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode, text);
      return [
        rangeName ? { columnKey: "transactionType", kind: "range", rangeName } : { columnKey: "transactionType", kind: "unknown", value: text }
      ];
    }
    return [];
  }
  function receivablesPayablesChanges(edited, value) {
    if (edited !== "itemType" || isEmpty(value)) return [];
    const text = String(value);
    return RECEIVABLES_PAYABLES.dependentColumns.map(({ columnKey, rangeNameByItemType }) => {
      const rangeName = lookup(rangeNameByItemType, text);
      return rangeName ? { columnKey, kind: "range", rangeName } : { columnKey, kind: "unknown", value: text };
    });
  }
  var DEPENDENT_SHEETS = {
    incomeExpenses: { definition: INCOME_EXPENSES, rootKey: "documentType", changes: incomeExpensesChanges },
    receivablesPayables: { definition: RECEIVABLES_PAYABLES, rootKey: "itemType", changes: receivablesPayablesChanges }
  };
  function finalDependentRanges(changesFor, rootKey, values) {
    const ranges = {};
    const queue = [rootKey];
    const seen = /* @__PURE__ */ new Set();
    while (queue.length > 0) {
      const key = queue.shift();
      if (seen.has(key)) continue;
      seen.add(key);
      for (const change of changesFor(key, values[key] ?? "")) {
        if (change.kind === "range") ranges[change.columnKey] = change.rangeName;
        else delete ranges[change.columnKey];
        queue.push(change.columnKey);
      }
    }
    return ranges;
  }
  return __toCommonJS(index_exports);
})();

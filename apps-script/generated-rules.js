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
    ALERTS: () => ALERTS,
    ALERT_COLUMN_ORDER: () => ALERT_COLUMN_ORDER,
    ALERT_HEADER_ROW: () => ALERT_HEADER_ROW,
    AMOUNT_HEADER_PATTERN: () => AMOUNT_HEADER_PATTERN,
    ASSETS: () => ASSETS,
    ASSETS_HEADER_SCAN_ROWS: () => ASSETS_HEADER_SCAN_ROWS,
    DEFAULT_DUE_DAY: () => DEFAULT_DUE_DAY,
    DEFAULT_GRACE_DAYS: () => DEFAULT_GRACE_DAYS,
    DEFAULT_HEADER_ROW_NUMBER: () => DEFAULT_HEADER_ROW_NUMBER,
    DEFAULT_TEMPLATE_NOTE: () => DEFAULT_TEMPLATE_NOTE,
    DEPENDENT_SHEETS: () => DEPENDENT_SHEETS,
    DOCUMENT_TYPE_BY_ITEM_TYPE: () => DOCUMENT_TYPE_BY_ITEM_TYPE,
    DUE_DATE_EXCEPTIONS: () => DUE_DATE_EXCEPTIONS,
    DUE_DAY_RANGE: () => DUE_DAY_RANGE,
    DUE_IN_TEXT: () => DUE_IN_TEXT,
    DUE_MONTH_RANGE: () => DUE_MONTH_RANGE,
    FLAT_RATE_RENTAL: () => FLAT_RATE_RENTAL,
    GRACE_DAYS_RANGE: () => GRACE_DAYS_RANGE,
    INCOME_EXPENSES: () => INCOME_EXPENSES,
    ITEM_TYPES: () => ITEM_TYPES,
    LISTS: () => LISTS,
    PAYMENT_MAPPING_RANGES: () => PAYMENT_MAPPING_RANGES,
    PERIODS: () => PERIODS,
    PROBLEMS: () => PROBLEMS,
    PROPERTY_HEADER: () => PROPERTY_HEADER,
    RECEIVABLE: () => RECEIVABLE,
    RECEIVABLES_PAYABLES: () => RECEIVABLES_PAYABLES,
    REJECTED: () => REJECTED,
    TAX_AMOUNT_HEADER: () => TAX_AMOUNT_HEADER,
    TAX_BUCKETS: () => TAX_BUCKETS,
    TAX_BUCKET_BY_CODE: () => TAX_BUCKET_BY_CODE,
    TAX_DATE_HEADER: () => TAX_DATE_HEADER,
    TAX_EXPENSE_GROUP: () => TAX_EXPENSE_GROUP,
    TAX_INCOME_GROUP: () => TAX_INCOME_GROUP,
    TEMPLATES: () => TEMPLATES,
    TEMPLATE_ALERT_COLUMN_ORDER: () => TEMPLATE_ALERT_COLUMN_ORDER,
    TEMPLATE_ALERT_HEADERS: () => TEMPLATE_ALERT_HEADERS,
    TEMPLATE_COLUMN_ORDER: () => TEMPLATE_COLUMN_ORDER,
    TEMPLATE_HEADER_ROW: () => TEMPLATE_HEADER_ROW,
    addDays: () => addDays,
    alertDefinitionOf: () => alertDefinitionOf,
    alertDefinitions: () => alertDefinitions,
    alertFlagFrom: () => alertFlagFrom,
    alertedTemplates: () => alertedTemplates,
    amountDue: () => amountDue,
    amountText: () => amountText,
    canDeleteListItem: () => canDeleteListItem,
    checkOverdue: () => checkOverdue,
    columnNumberToLetter: () => columnNumberToLetter,
    compareItems: () => compareItems,
    compareListItems: () => compareListItems,
    compareWithFlatRate: () => compareWithFlatRate,
    czechDate: () => czechDate,
    daysBetween: () => daysBetween,
    daysInMonth: () => daysInMonth,
    definitionToRow: () => definitionToRow,
    definitionToSheetRow: () => definitionToSheetRow,
    detectAmountColumns: () => detectAmountColumns,
    detectEntryDateColumn: () => detectEntryDateColumn,
    detectExtraColumns: () => detectExtraColumns,
    detectPaymentColumns: () => detectPaymentColumns,
    detectPaymentDateColumn: () => detectPaymentDateColumn,
    detectPropertyColumn: () => detectPropertyColumn,
    draftFailed: () => draftFailed,
    draftFailedPush: () => draftFailedPush,
    draftNotice: () => draftNotice,
    draftPush: () => draftPush,
    dueDateInPeriod: () => dueDateInPeriod,
    dueForAutoRecording: () => dueForAutoRecording,
    extraColumnIndexes: () => extraColumnIndexes,
    failedItems: () => failedItems,
    fillPlaceholders: () => fillPlaceholders,
    finalDependentRanges: () => finalDependentRanges,
    findAlertColumns: () => findAlertColumns,
    findColumns: () => findColumns,
    findOptionalColumn: () => findOptionalColumn,
    formatAmountCs: () => formatAmountCs,
    formatDateCs: () => formatDateCs,
    fromSheetsSerial: () => fromSheetsSerial,
    guessPaymentMapping: () => guessPaymentMapping,
    headerKey: () => headerKey,
    incomeExpensesChanges: () => incomeExpensesChanges,
    isAlertable: () => isAlertable,
    isCheckHeader: () => isCheckHeader,
    isEmailAddress: () => isEmailAddress,
    isIsoDate: () => isIsoDate,
    isOccurrence: () => isOccurrence,
    isPeriodKey: () => isPeriodKey,
    isRecorded: () => isRecorded,
    isRejectedState: () => isRejectedState,
    isSameItem: () => isSameItem,
    itemKey: () => itemKey,
    itemLabel: () => itemLabel,
    itemRowValues: () => itemRowValues,
    lastPaymentAccount: () => lastPaymentAccount,
    latestItemKind: () => latestItemKind,
    legacyDefinitionsProblem: () => legacyDefinitionsProblem,
    listItemIssue: () => listItemIssue,
    migrateDefinition: () => migrateDefinition,
    missingExtraHeaders: () => missingExtraHeaders,
    monthIndex: () => monthIndex,
    namedRangesFor: () => namedRangesFor,
    nextDocumentNumber: () => nextDocumentNumber,
    normalizeHeader: () => normalizeHeader,
    occurrenceAt: () => occurrenceAt,
    openReceivables: () => openReceivables,
    orderTemplates: () => orderTemplates,
    overduePush: () => overduePush,
    ownerAlert: () => ownerAlert,
    paidRowCells: () => paidRowCells,
    parseAmount: () => parseAmount,
    parseDate: () => parseDate,
    parseDefinitionInput: () => parseDefinitionInput,
    parsePaid: () => parsePaid,
    parseTemplateInput: () => parseTemplateInput,
    parseWholeNumber: () => parseWholeNumber,
    parts: () => parts,
    paymentAmountColumns: () => paymentAmountColumns,
    paymentAmountOf: () => paymentAmountOf,
    paymentRowValues: () => paymentRowValues,
    paymentValuesOf: () => paymentValuesOf,
    periodFromText: () => periodFromText,
    periodKey: () => periodKey,
    problemEmail: () => problemEmail,
    problemPush: () => problemPush,
    propertiesOf: () => propertiesOf,
    proposeAlerts: () => proposeAlerts,
    proposeRecurring: () => proposeRecurring,
    proposeTemplateAlerts: () => proposeTemplateAlerts,
    readDefinitions: () => readDefinitions,
    readDepreciationRows: () => readDepreciationRows,
    readDueDateExceptions: () => readDueDateExceptions,
    readItems: () => readItems,
    readPaidState: () => readPaidState,
    readPeriodKey: () => readPeriodKey,
    readReceivables: () => readReceivables,
    readTaxRows: () => readTaxRows,
    readTemplates: () => readTemplates,
    receivablesPayablesChanges: () => receivablesPayablesChanges,
    rejectionToSheetRow: () => rejectionToSheetRow,
    repeatRowValues: () => repeatRowValues,
    roundAmount: () => roundAmount,
    scheduleOf: () => scheduleOf,
    sheetDate: () => sheetDate,
    shiftDateText: () => shiftDateText,
    sortListItems: () => sortListItems,
    splitAmountColumns: () => splitAmountColumns,
    taxOverview: () => taxOverview,
    taxYears: () => taxYears,
    telegramMessage: () => telegramMessage,
    templateForAlert: () => templateForAlert,
    templateFromAlert: () => templateFromAlert,
    templateFromItem: () => templateFromItem,
    templateNoteFromItem: () => templateNoteFromItem,
    templateOf: () => templateOf,
    templateTitle: () => templateTitle,
    templateToInput: () => templateToInput,
    templateToSheetRow: () => templateToSheetRow,
    templatesToRecord: () => templatesToRecord,
    tenantDraft: () => tenantDraft,
    testEmail: () => testEmail,
    testPush: () => testPush,
    toIso: () => toIso,
    usualLeadDays: () => usualLeadDays,
    validateRows: () => validateRows,
    withAlert: () => withAlert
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
  var RENAMED_HEADERS = { "E-mail nájemce": "E-mail dlužníka" };
  function headerKey(value) {
    const text = normalizeHeader(value);
    return RENAMED_HEADERS[text] ?? text;
  }
  function findColumns(headerRow, headersByKey) {
    const normalized = headerRow.map(headerKey);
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
  function findOptionalColumn(headerRow, header) {
    const index = headerRow.map(headerKey).indexOf(normalizeHeader(header));
    return index === -1 ? null : index;
  }
  var CHECK_WORDS = ["stav", "stavu", "status", "check", "kontrola", "kontroly", "kontrolu", "chyba", "chyby", "ověření", "overenie"];
  function isCheckHeader(header) {
    const words = normalizeHeader(header).toLocaleLowerCase("cs").split(/[^\p{L}\p{N}]+/u);
    return words.some((word) => CHECK_WORDS.includes(word));
  }

  // packages/rules/src/dates.ts
  var ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
  function isIsoDate(value) {
    if (typeof value !== "string") return false;
    const match = ISO.exec(value);
    if (!match) return false;
    const [, y, m, d] = match.map(Number);
    return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
  }
  function daysInMonth(year, month) {
    return new Date(Date.UTC(year, month, 0)).getUTCDate();
  }
  function toIso(year, month, day) {
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  function parts(date) {
    const [y, m, d] = date.split("-").map(Number);
    return { year: y, month: m, day: d };
  }
  function fromSheetsSerial(serial) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 864e5);
    return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
  }
  function addDays(date, days) {
    const { year, month, day } = parts(date);
    const result = new Date(Date.UTC(year, month - 1, day + days));
    return toIso(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate());
  }
  function daysBetween(from, to) {
    const a = parts(from);
    const b = parts(to);
    return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 864e5);
  }
  function sheetDate(date) {
    const { year, month, day } = parts(date);
    return `${String(day).padStart(2, "0")}.${String(month).padStart(2, "0")}.${year}`;
  }
  function monthIndex(date) {
    const { year, month } = parts(date);
    return year * 12 + (month - 1);
  }
  function parseDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return toIso(value.getFullYear(), value.getMonth() + 1, value.getDate());
    }
    if (typeof value === "number" && value > 0 && value < 2e5) return fromSheetsSerial(value);
    if (typeof value !== "string") return null;
    const text = value.trim();
    if (isIsoDate(text)) return text;
    const local = /^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/.exec(text);
    if (local) {
      const iso = toIso(Number(local[3]), Number(local[2]), Number(local[1]));
      return isIsoDate(iso) ? iso : null;
    }
    return null;
  }
  function parseAmount(value) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value !== "string") return null;
    const text = value.replace(/[\s ]/g, "").replace(/(Kč|CZK|EUR|€)$/i, "");
    if (!/^-?\d+([.,]\d+)?$/.test(text)) return null;
    return Number(text.replace(",", "."));
  }
  var roundAmount = (amount) => Math.round(amount * 100) / 100;
  function parseWholeNumber(text, range) {
    const value = parseAmount(text);
    return value !== null && Number.isInteger(value) && value >= range.min && value <= range.max ? value : null;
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
      Příjem: "bereich__danovy_alebo_nedanovy_prijem",
      Výdaj: "bereich__danovy_alebo_nedanovy_vydaj",
      Závěrkový: "bereich__danovy_zavierkovy"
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
    // Optional: the properties the item concerns. Part of the item's identity (SCN-ITEM-IDENTITY), so a tenant
    // of two flats has two recurring rents. A sheet without the column has no property on any row.
    optionalHeaders: {
      property: "Týkající se těchto nemovitostí"
    },
    // When the item type changes, each of these columns gets the list for that item type.
    dependentColumns: [
      {
        columnKey: "itemSubtype",
        rangeNameByItemType: { Pohledávka: "bereich__typy_pohladavok", Závazek: "bereich__typy_zavazkov" }
      },
      {
        columnKey: "counterparty",
        rangeNameByItemType: { Pohledávka: "bereich__odberatelia", Závazek: "bereich__dodavatelia" }
      },
      {
        columnKey: "itemKind",
        rangeNameByItemType: { Pohledávka: "bereich__druhy_pohladavok", Závazek: "bereich__druhy_zavazkov" }
      }
    ]
  };
  var ASSETS = {
    sheetName: "Zásoby a majetek",
    headers: {
      amount: "Peněžní suma",
      kind: "Druh"
    },
    // Values of "Druh": depreciation that is a tax expense, and depreciation that cannot be claimed.
    kinds: {
      depreciation: "Odpisy",
      nonDeductibleDepreciation: "Odpisy, které není možné uplatnit"
    }
  };
  var PROPERTY_HEADER = RECEIVABLES_PAYABLES.optionalHeaders.property;
  var LISTS = {
    sheetName: "Seznamy",
    headerRowNumber: 1
  };
  var DUE_DATE_EXCEPTIONS = {
    sheetName: "Výjimky splatnosti",
    headerRowNumber: 1,
    headers: {
      documentNumber: "Interní číslo dokladu",
      dueDate: "Datum splatnosti"
    }
  };
  var DEFAULT_HEADER_ROW_NUMBER = 1;

  // packages/rules/src/alerts.ts
  var RECEIVABLE = "Pohledávka";
  var ALERTS = {
    sheetName: "Upozornění",
    headerRowNumber: 1,
    headers: {
      active: "Aktivní",
      counterparty: "Odběratel",
      // The tenant's address for the reminder draft (SCN-OVERDUE-NOTIFY). May be empty: then no draft is made.
      tenantEmail: "E-mail dlužníka",
      itemSubtype: "Typ pohledávky",
      amount: "Částka",
      period: "Opakování",
      dueDay: "Den splatnosti",
      dueMonth: "Měsíc splatnosti",
      graceDays: "Tolerance (dny)",
      lastAlertedPeriod: "Upozorněno za období",
      note: "Poznámka"
    },
    // Optional columns (SCN-ALERT-REJECT): a sheet without them still works. "Stav" marks a dismissed
    // proposal ("zamítnuto"); empty means a definition the owner approved.
    optionalHeaders: {
      state: "Stav",
      // The properties the item concerns (SCN-ITEM-IDENTITY); part of the item's identity.
      property: PROPERTY_HEADER
    }
  };
  var REJECTED = "zamítnuto";
  var ALERT_COLUMN_ORDER = [
    "active",
    "counterparty",
    "tenantEmail",
    "itemSubtype",
    "amount",
    "period",
    "dueDay",
    "dueMonth",
    "graceDays",
    "lastAlertedPeriod",
    "note"
  ];
  function isEmailAddress(text) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeHeader(text));
  }
  var PERIODS = { monthly: "měsíčně", quarterly: "čtvrtletně", yearly: "ročně" };
  var MONTHS_PER_PERIOD = { monthly: 1, quarterly: 3, yearly: 12 };
  function periodFromText(text) {
    const value = normalizeHeader(text).toLowerCase();
    const found = Object.keys(PERIODS).find((p) => PERIODS[p] === value || p === value);
    return found ?? null;
  }
  var AMOUNT_HEADER_PATTERN = /částk|castk|suma|kč/i;
  var EXTRA_PATTERNS = {
    dueDate: /splatn/i,
    amount: AMOUNT_HEADER_PATTERN,
    paid: /uhrazen|zaplacen|úhrad|uhrad|platba|inkas/i
  };
  var PAYMENT_PATTERN = /inkas|úhrad|uhrad/i;
  var isPaidAmount = (header) => PAYMENT_PATTERN.test(header) && AMOUNT_HEADER_PATTERN.test(header);
  var SHORTFALL_PATTERN = /nedoplat/i;
  function detectPaymentColumns(headerRow) {
    const headers = headerRow.map(normalizeHeader);
    const paidAmount = headers.findIndex(isPaidAmount);
    const shortfall = headers.findIndex((h) => SHORTFALL_PATTERN.test(h));
    return { paidAmount: paidAmount === -1 ? null : paidAmount, shortfall: shortfall === -1 ? null : shortfall };
  }
  function detectExtraColumns(headerRow) {
    const headers = headerRow.map(normalizeHeader);
    const find = (pattern) => {
      const index = headers.findIndex((h) => pattern.test(h) && !isPaidAmount(h) && !SHORTFALL_PATTERN.test(h));
      return index === -1 ? null : index;
    };
    return { dueDate: find(EXTRA_PATTERNS.dueDate), amount: find(EXTRA_PATTERNS.amount), paid: find(EXTRA_PATTERNS.paid) };
  }
  function parsePaid(value) {
    if (value === true) return true;
    if (value === false || value === null || value === void 0) return false;
    if (value instanceof Date || typeof value === "number") return true;
    const text = String(value).trim().toLowerCase();
    if (text === "" || ["ne", "no", "false", "nie", "0", "-"].includes(text)) return false;
    return true;
  }
  function readPaidState(row, extra, payment) {
    const at = (index) => index === null ? null : row[index];
    if (!parsePaid(at(extra.paid))) return { paid: false };
    if (payment.paidAmount !== null && normalizeHeader(at(payment.paidAmount)) === "") return { paid: true };
    const amount = parseAmount(at(extra.amount));
    const paidAmount = parseAmount(at(payment.paidAmount));
    const difference = amount === null || paidAmount === null ? 0 : amount - paidAmount;
    const remaining = roundAmount(parseAmount(at(payment.shortfall)) ?? difference);
    return remaining > 0 ? { paid: false, remaining } : { paid: true };
  }
  function readReceivables(headerRow, dataRows, extra, firstDataRowNumber) {
    const lookup2 = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
    if (!lookup2.ok) return lookup2;
    const c = lookup2.columns;
    const at = (row, index) => index === null ? null : row[index];
    const property = findOptionalColumn(headerRow, PROPERTY_HEADER);
    const payment = detectPaymentColumns(headerRow);
    const rows = [];
    dataRows.forEach((row, i) => {
      if (normalizeHeader(row[c.itemType.index]) !== RECEIVABLE) return;
      rows.push({
        rowNumber: firstDataRowNumber + i,
        counterparty: normalizeHeader(row[c.counterparty.index]),
        itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
        property: normalizeHeader(at(row, property)),
        amount: parseAmount(at(row, extra.amount)),
        dueDate: parseDate(at(row, extra.dueDate)),
        ...readPaidState(row, extra, payment)
      });
    });
    return { ok: true, rows };
  }
  var DEFAULT_GRACE_DAYS = 0;
  var MIN_OCCURRENCES = 3;
  function mode(values) {
    const counts = /* @__PURE__ */ new Map();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    let best;
    let bestCount = 0;
    for (const [value, count] of counts) if (count >= bestCount) [best, bestCount] = [value, count];
    return best;
  }
  function itemKey(d) {
    return `${d.counterparty}\0${d.itemSubtype}\0${d.property}`;
  }
  function isSameItem(a, b) {
    return a.counterparty === b.counterparty && a.itemSubtype === b.itemSubtype && a.property === b.property;
  }
  function itemLabel(d) {
    return d.property ? `${d.itemSubtype}, ${d.property}` : d.itemSubtype;
  }
  function compareItems(a, b) {
    return a.counterparty.localeCompare(b.counterparty, "cs") || a.itemSubtype.localeCompare(b.itemSubtype, "cs") || a.property.localeCompare(b.property, "cs");
  }
  function proposeRecurring(rows) {
    const groups = /* @__PURE__ */ new Map();
    for (const row of rows) {
      if (!row.dueDate || !row.counterparty) continue;
      const key = itemKey(row);
      groups.set(key, [...groups.get(key) ?? [], row]);
    }
    const proposals = [];
    for (const group of groups.values()) {
      const sorted = [...group].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const months = [...new Set(sorted.map((r) => monthIndex(r.dueDate)))];
      if (months.length < MIN_OCCURRENCES) continue;
      const gaps = months.slice(1).map((m, i) => m - months[i]);
      const period = Object.keys(MONTHS_PER_PERIOD).find((p) => {
        const step = MONTHS_PER_PERIOD[p];
        const irregular = gaps.filter((g) => g !== step);
        return irregular.length <= 1 && irregular.every((g) => g === 2 * step);
      });
      if (!period) continue;
      const recent = sorted.slice(-6);
      const amounts = recent.map((r) => r.amount).filter((a) => a !== null);
      const amount = mode(amounts) ?? null;
      const dueDay = mode(recent.map((r) => parts(r.dueDate).day));
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      proposals.push({
        active: true,
        counterparty: first.counterparty,
        tenantEmail: "",
        itemSubtype: first.itemSubtype,
        property: first.property,
        amount,
        period,
        dueDay,
        dueMonth: period === "monthly" ? null : parts(last.dueDate).month,
        graceDays: DEFAULT_GRACE_DAYS,
        lastAlertedPeriod: "",
        note: "",
        occurrences: months.length,
        firstDueDate: first.dueDate,
        lastDueDate: last.dueDate,
        unpaidCount: sorted.filter((r) => !r.paid).length,
        confidence: months.length >= 6 && new Set(amounts).size <= 1 && gaps.every((g) => g === MONTHS_PER_PERIOD[period]) ? "high" : "medium"
      });
    }
    return proposals.sort(compareItems);
  }
  var DEFAULT_DUE_DAY = 15;
  function proposeAlerts(options) {
    const known = [...options.saved, ...options.rejected ?? []];
    const knownKeys = new Set(known.map(itemKey));
    const emailOf = (tenant) => options.saved.find((d) => d.counterparty === tenant && d.tenantEmail)?.tenantEmail ?? "";
    const recurring = proposeRecurring(options.rows).filter((p) => !knownKeys.has(itemKey(p)));
    const covered = /* @__PURE__ */ new Set([...known.map((d) => d.counterparty), ...recurring.map((p) => p.counterparty)]);
    const tenants = [...new Set(options.rows.map((r) => r.counterparty))].filter((t) => t && !covered.has(t));
    const fallbacks = tenants.map((tenant) => {
      const own = options.rows.filter((r) => r.counterparty === tenant);
      const dated = own.filter((r) => r.dueDate !== null).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const latest = dated.at(-1) ?? own.at(-1);
      const subtype = mode(own.map((r) => r.itemSubtype).filter(Boolean)) ?? options.defaultSubtype;
      return {
        active: true,
        counterparty: tenant,
        tenantEmail: "",
        itemSubtype: subtype,
        property: latest.property,
        amount: latest.amount,
        period: "monthly",
        dueDay: latest.dueDate ? parts(latest.dueDate).day : DEFAULT_DUE_DAY,
        dueMonth: null,
        graceDays: DEFAULT_GRACE_DAYS,
        lastAlertedPeriod: "",
        note: "",
        occurrences: dated.length,
        firstDueDate: dated[0]?.dueDate ?? null,
        lastDueDate: latest.dueDate,
        unpaidCount: own.filter((r) => !r.paid).length,
        confidence: "low"
      };
    });
    const pending = /* @__PURE__ */ new Map();
    for (const p of [...recurring, ...fallbacks]) if (!knownKeys.has(itemKey(p)) && !pending.has(itemKey(p))) pending.set(itemKey(p), p);
    return [...pending.values()].map((p) => ({ ...p, tenantEmail: emailOf(p.counterparty) })).sort(compareItems);
  }
  function isPeriodKey(period, key) {
    if (period === "monthly") return /^\d{4}-(0[1-9]|1[0-2])$/.test(key);
    if (period === "quarterly") return /^\d{4}-Q[1-4]$/.test(key);
    return /^\d{4}$/.test(key);
  }
  function periodKey(period, date) {
    const { year, month } = parts(date);
    if (period === "monthly") return `${year}-${String(month).padStart(2, "0")}`;
    if (period === "quarterly") return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
    return String(year);
  }
  function dueDateInPeriod(definition, date) {
    const { year, month } = parts(date);
    let dueMonth = month;
    if (definition.period === "quarterly") {
      const quarterStart = Math.floor((month - 1) / 3) * 3 + 1;
      dueMonth = definition.dueMonth ? quarterStart + (definition.dueMonth - 1) % 3 : quarterStart;
    }
    if (definition.period === "yearly") dueMonth = definition.dueMonth ?? 1;
    const day = Math.min(Math.max(1, Math.round(definition.dueDay)), daysInMonth(year, dueMonth));
    return toIso(year, dueMonth, day);
  }
  function previousPeriodDate(period, date) {
    const { year, month } = parts(date);
    const index = year * 12 + (month - 1) - MONTHS_PER_PERIOD[period];
    return toIso(Math.floor(index / 12), index % 12 + 1, 1);
  }
  function checkOverdue(definition, rows, today) {
    let periodDate = today;
    let dueDate = dueDateInPeriod(definition, periodDate);
    if (today <= addDays(dueDate, definition.graceDays)) {
      periodDate = previousPeriodDate(definition.period, today);
      dueDate = dueDateInPeriod(definition, periodDate);
      if (today <= addDays(dueDate, definition.graceDays)) {
        return { status: "not-due", periodKey: periodKey(definition.period, today), dueDate: dueDateInPeriod(definition, today) };
      }
    }
    const key = periodKey(definition.period, periodDate);
    if (definition.lastAlertedPeriod === key) return { status: "already-alerted", periodKey: key, dueDate };
    const inPeriod = rows.filter((r) => isSameItem(r, definition) && r.dueDate !== null && periodKey(definition.period, r.dueDate) === key);
    const unpaid = inPeriod.find((r) => !r.paid) ?? null;
    if (inPeriod.length > 0 && !unpaid) return { status: "paid", periodKey: key, dueDate, row: inPeriod[0] };
    return { status: "overdue", periodKey: key, dueDate, row: unpaid, daysOverdue: daysBetween(dueDate, today) };
  }
  function isRejectedState(value) {
    return normalizeHeader(value).toLowerCase() === REJECTED;
  }
  function readDefinitions(headerRow, dataRows) {
    const lookup2 = findColumns(headerRow, ALERTS.headers);
    if (!lookup2.ok) return lookup2;
    const c = lookup2.columns;
    const stateIndex = headerRow.map(normalizeHeader).indexOf(ALERTS.optionalHeaders.state);
    const propertyIndex = findOptionalColumn(headerRow, ALERTS.optionalHeaders.property);
    const definitions = [];
    const rejected = [];
    dataRows.forEach((row, i) => {
      const rowNumber = ALERTS.headerRowNumber + 1 + i;
      const counterparty = normalizeHeader(row[c.counterparty.index]);
      const property = propertyIndex === null ? "" : normalizeHeader(row[propertyIndex]);
      if (stateIndex !== -1 && isRejectedState(row[stateIndex])) {
        if (counterparty) rejected.push({ rowNumber, counterparty, itemSubtype: normalizeHeader(row[c.itemSubtype.index]), property });
        return;
      }
      const period = periodFromText(row[c.period.index]);
      const dueDay = parseAmount(row[c.dueDay.index]);
      if (!counterparty || !period || dueDay === null) return;
      definitions.push({
        rowNumber,
        active: parsePaid(row[c.active.index]),
        counterparty,
        tenantEmail: normalizeHeader(row[c.tenantEmail.index]),
        itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
        property,
        amount: parseAmount(row[c.amount.index]),
        period,
        dueDay,
        dueMonth: parseAmount(row[c.dueMonth.index]),
        graceDays: parseAmount(row[c.graceDays.index]) ?? DEFAULT_GRACE_DAYS,
        lastAlertedPeriod: readPeriodKey(period, row[c.lastAlertedPeriod.index]),
        note: normalizeHeader(row[c.note.index])
      });
    });
    return { ok: true, definitions, rejected };
  }
  function readPeriodKey(period, value) {
    if (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= 9999) return String(value);
    const text = normalizeHeader(value);
    if (text === "" || isPeriodKey(period, text)) return text;
    const date = parseDate(value);
    return date ? periodKey(period, date) : text;
  }
  function definitionToRow(d) {
    const values = {
      active: d.active ? "ano" : "ne",
      counterparty: d.counterparty,
      tenantEmail: d.tenantEmail,
      itemSubtype: d.itemSubtype,
      amount: d.amount ?? "",
      period: PERIODS[d.period],
      dueDay: d.dueDay,
      dueMonth: d.dueMonth ?? "",
      graceDays: d.graceDays,
      lastAlertedPeriod: d.lastAlertedPeriod,
      note: d.note
    };
    return ALERT_COLUMN_ORDER.map((k) => values[k]);
  }
  var ALERT_HEADER_ROW = [...ALERT_COLUMN_ORDER.map((k) => ALERTS.headers[k]), ...Object.values(ALERTS.optionalHeaders)];
  function definitionToSheetRow(headerRow, d) {
    const lookup2 = findColumns(headerRow, ALERTS.headers);
    if (!lookup2.ok) return null;
    const values = definitionToRow(d);
    const property = findOptionalColumn(headerRow, ALERTS.optionalHeaders.property);
    const width = Math.max(...ALERT_COLUMN_ORDER.map((k) => lookup2.columns[k].number), property === null ? 0 : property + 1);
    const row = Array.from({ length: width }, () => "");
    ALERT_COLUMN_ORDER.forEach((key, i) => row[lookup2.columns[key].index] = values[i]);
    if (property !== null) row[property] = d.property;
    return row;
  }
  function rejectionToSheetRow(headerRow, proposal) {
    const stateIndex = headerRow.map(normalizeHeader).indexOf(ALERTS.optionalHeaders.state);
    const row = definitionToSheetRow(headerRow, { ...proposal, active: false, lastAlertedPeriod: "" });
    if (!row || stateIndex === -1) return null;
    while (row.length <= stateIndex) row.push("");
    row[stateIndex] = REJECTED;
    return row;
  }
  var DUE_DAY_RANGE = { min: 1, max: 31 };
  var DUE_MONTH_RANGE = { min: 1, max: 12 };
  var GRACE_DAYS_RANGE = { min: 0, max: 60 };
  function parseDefinitionInput(input, existing = [], ownRowNumber = null) {
    const errors = {};
    const counterparty = normalizeHeader(input.counterparty);
    const tenantEmail = normalizeHeader(input.tenantEmail);
    const itemSubtype = normalizeHeader(input.itemSubtype);
    const property = normalizeHeader(input.property);
    const amount = input.amount.trim() === "" ? null : parseAmount(input.amount);
    const dueDay = parseWholeNumber(input.dueDay, DUE_DAY_RANGE);
    const dueMonth = input.period === "monthly" ? null : parseWholeNumber(input.dueMonth, DUE_MONTH_RANGE);
    const graceDays = parseWholeNumber(input.graceDays, GRACE_DAYS_RANGE);
    const lastAlertedPeriod = input.lastAlertedPeriod.trim();
    if (!counterparty) errors.counterparty = { code: "required" };
    if (tenantEmail && !isEmailAddress(tenantEmail)) errors.tenantEmail = { code: "email" };
    if (!itemSubtype) errors.itemSubtype = { code: "required" };
    if (input.amount.trim() !== "" && amount === null) errors.amount = { code: "amount" };
    if (dueDay === null) errors.dueDay = { code: "number", ...DUE_DAY_RANGE };
    if (input.period !== "monthly" && dueMonth === null) errors.dueMonth = { code: "number", ...DUE_MONTH_RANGE };
    if (graceDays === null) errors.graceDays = { code: "number", ...GRACE_DAYS_RANGE };
    if (lastAlertedPeriod && !isPeriodKey(input.period, lastAlertedPeriod)) errors.lastAlertedPeriod = { code: "period-format", period: input.period };
    const duplicate = existing.find((d) => isSameItem(d, { counterparty, itemSubtype, property }) && d.rowNumber !== ownRowNumber);
    if (counterparty && itemSubtype && duplicate) {
      errors.counterparty = { code: duplicate.rejected ? "rejected" : "duplicate", tenant: counterparty, type: itemLabel({ itemSubtype, property }) };
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return {
      ok: true,
      definition: {
        active: input.active,
        counterparty,
        tenantEmail,
        itemSubtype,
        property,
        amount,
        period: input.period,
        dueDay,
        dueMonth,
        graceDays,
        lastAlertedPeriod,
        note: input.note.trim()
      }
    };
  }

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
      return [rangeName ? { columnKey: "transactionType", kind: "range", rangeName } : { columnKey: "transactionType", kind: "unknown", value: text }];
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

  // packages/rules/src/lists.ts
  function listItemIssue(items, value, ownIndex = null) {
    const text = normalizeHeader(value);
    if (text === "") return "empty";
    const lower = text.toLocaleLowerCase("cs");
    if (items.some((item, i) => i !== ownIndex && normalizeHeader(item).toLocaleLowerCase("cs") === lower)) return "duplicate";
    return null;
  }
  function canDeleteListItem(items) {
    return items.length > 1;
  }
  var collator = new Intl.Collator("cs", { sensitivity: "base", numeric: true });
  function compareListItems(a, b) {
    return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
  }
  function sortListItems(items) {
    return items.map((item) => item.trim()).filter((item) => item !== "").sort(compareListItems);
  }

  // packages/rules/src/templates.ts
  var TEMPLATES = {
    sheetName: "Opakované položky",
    headerRowNumber: 1,
    headers: {
      active: "Aktivní",
      itemType: "Pohledávka / Závazek",
      itemSubtype: "Typ pohledávky / závazku",
      counterparty: "Odběratel / Dodavatel",
      itemKind: "Druh pohledávky / závazku",
      amount: "Částka",
      // "ano": the amount is the same every period, so the daily job may write the item by itself.
      fixedAmount: "Pevná částka",
      period: "Opakování",
      dueDay: "Den splatnosti",
      dueMonth: "Měsíc splatnosti",
      documentType: "Druh dokladu",
      taxCategoryCode: "Daňový / Nedaňový",
      transactionType: "Popis transakce",
      note: "Poznámka"
    },
    // Optional: the properties the item concerns (SCN-ITEM-IDENTITY), part of the item's identity. A sheet
    // made before it gets the column at the end of its header row when a template needs it.
    optionalHeaders: {
      property: PROPERTY_HEADER
    },
    // Optional too (SCN-TEMPLATE-VALUES), added when a template needs them: the template's own name, how the due
    // day relates to the month paid for, and the values its rows get.
    extraHeaders: {
      name: "Název",
      dueIn: "Den splatnosti je dnem",
      documentNumber: "Interní číslo dokladu",
      issuer: "Vystavil",
      externalNumber: "Externí číslo dokladu",
      variableSymbol: "Variabilní symbol",
      account: "Banka / Interní doklad / Pokladna"
    },
    // The overdue alert of a receivable (SCN-ALERT-TEMPLATE). Optional: a sheet without them has templates but
    // no alerts. The app adds them at the end of the header row when they are first needed.
    alertHeaders: {
      // "ano": alert on; "ne": switched off; empty: not decided yet (the item may be proposed).
      alert: "Upozornit",
      // The tenant's address for the reminder draft (SCN-OVERDUE-NOTIFY). Empty: no draft.
      tenantEmail: "E-mail dlužníka",
      graceDays: "Tolerance (dny)",
      // The period alerted last, e.g. "2026-04", "2026-Q2", "2026"; written as text.
      lastAlertedPeriod: "Upozorněno za období"
    }
  };
  var TEMPLATE_COLUMN_ORDER = Object.keys(TEMPLATES.headers);
  var TEMPLATE_ALERT_COLUMN_ORDER = Object.keys(TEMPLATES.alertHeaders);
  var TEMPLATE_ALERT_HEADERS = TEMPLATE_ALERT_COLUMN_ORDER.map((k) => TEMPLATES.alertHeaders[k]);
  var EXTRA_KEYS = Object.keys(TEMPLATES.extraHeaders);
  var TEXT_EXTRA_KEYS = ["name", "documentNumber", "issuer", "externalNumber", "variableSymbol", "account"];
  var DUE_IN_TEXT = {
    same: "měsíce, za nějž se platí",
    previous: "měsíce předcházejícího měsíci, za nějž se platí"
  };
  function extrasOf(values) {
    const extras = {};
    for (const key of TEXT_EXTRA_KEYS) if (normalizeHeader(values[key])) extras[key] = normalizeHeader(values[key]);
    if (/předch|previous/i.test(String(values.dueIn ?? ""))) extras.dueIn = "previous";
    return extras;
  }
  function missingExtraHeaders(headerRow, t) {
    return EXTRA_KEYS.filter((k) => t[k] && !(k === "dueIn" && t.dueIn === "same")).map((k) => TEMPLATES.extraHeaders[k]).filter((h) => findOptionalColumn(headerRow, h) === null);
  }
  function extraColumnIndexes(headerRow) {
    return EXTRA_KEYS.map((k) => findOptionalColumn(headerRow, TEMPLATES.extraHeaders[k])).filter((i) => i !== null);
  }
  function templateTitle(t) {
    return t.name || [t.counterparty, t.itemKind].filter(Boolean).join(" || ");
  }
  var TEMPLATE_HEADER_ROW = TEMPLATE_COLUMN_ORDER.flatMap((k) => {
    const header = TEMPLATES.headers[k];
    if (k === "counterparty") return [header, TEMPLATES.optionalHeaders.property];
    if (k === "dueDay") return [header, TEMPLATES.extraHeaders.dueIn];
    return [header];
  }).concat(
    EXTRA_KEYS.filter((k) => k !== "dueIn").map((k) => TEMPLATES.extraHeaders[k]),
    TEMPLATE_ALERT_HEADERS
  );
  var ITEM_TYPES = { receivable: "Pohledávka", liability: "Závazek" };
  var DOCUMENT_TYPE_BY_ITEM_TYPE = { Pohledávka: "Příjem", Závazek: "Výdaj" };
  var MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };
  var ALERT_FLAG_TEXT = { on: "ano", off: "ne", undecided: "" };
  function alertFlagFrom(value) {
    if (value === true) return "on";
    if (value === false) return "off";
    const text = normalizeHeader(value).toLowerCase();
    if (text === "") return "undecided";
    return ["ano", "yes", "true", "áno"].includes(text) ? "on" : "off";
  }
  var isAlertable = (t) => t.itemType === ITEM_TYPES.receivable;
  function withoutLiabilityAlert(t) {
    return isAlertable(t) ? t : { ...t, alert: "undecided", tenantEmail: "", graceDays: DEFAULT_GRACE_DAYS, lastAlertedPeriod: "" };
  }
  function findAlertColumns(headerRow) {
    const headers = headerRow.map(headerKey);
    const columns = {};
    const missingHeaders = [];
    for (const key of TEMPLATE_ALERT_COLUMN_ORDER) {
      const index = headers.indexOf(TEMPLATES.alertHeaders[key]);
      if (index === -1) missingHeaders.push(TEMPLATES.alertHeaders[key]);
      else columns[key] = index;
    }
    return { columns, missingHeaders };
  }
  function readTemplates(headerRow, dataRows) {
    const lookup2 = findColumns(headerRow, TEMPLATES.headers);
    if (!lookup2.ok) return lookup2;
    const c = lookup2.columns;
    const alertColumns = findAlertColumns(headerRow);
    const a = alertColumns.columns;
    const property = findOptionalColumn(headerRow, TEMPLATES.optionalHeaders.property) ?? void 0;
    const cell = (row, index) => index === void 0 ? "" : row[index];
    const templates = [];
    dataRows.forEach((row, i) => {
      const text = (key) => normalizeHeader(row[c[key].index]);
      const period = periodFromText(row[c.period.index]);
      const dueDay = parseAmount(row[c.dueDay.index]);
      if (!text("itemType") || !text("counterparty") || !period || dueDay === null) return;
      templates.push(
        withoutLiabilityAlert({
          rowNumber: TEMPLATES.headerRowNumber + 1 + i,
          active: parsePaid(row[c.active.index]),
          itemType: text("itemType"),
          itemSubtype: text("itemSubtype"),
          counterparty: text("counterparty"),
          property: normalizeHeader(cell(row, property)),
          itemKind: text("itemKind"),
          amount: parseAmount(row[c.amount.index]),
          fixedAmount: parsePaid(row[c.fixedAmount.index]),
          period,
          dueDay,
          dueMonth: period === "monthly" ? null : parseAmount(row[c.dueMonth.index]),
          documentType: text("documentType"),
          taxCategoryCode: text("taxCategoryCode"),
          transactionType: text("transactionType"),
          note: text("note"),
          alert: alertFlagFrom(cell(row, a.alert)),
          tenantEmail: normalizeHeader(cell(row, a.tenantEmail)),
          graceDays: parseAmount(cell(row, a.graceDays)) ?? DEFAULT_GRACE_DAYS,
          lastAlertedPeriod: readPeriodKey(period, cell(row, a.lastAlertedPeriod)),
          ...extrasOf(Object.fromEntries(EXTRA_KEYS.map((k) => [k, cell(row, findOptionalColumn(headerRow, TEMPLATES.extraHeaders[k]) ?? void 0)])))
        })
      );
    });
    return { ok: true, templates, missingAlertHeaders: alertColumns.missingHeaders };
  }
  function templateToSheetRow(headerRow, template) {
    const lookup2 = findColumns(headerRow, TEMPLATES.headers);
    if (!lookup2.ok) return null;
    const t = withoutLiabilityAlert(template);
    const values = {
      active: t.active ? "ano" : "ne",
      itemType: t.itemType,
      itemSubtype: t.itemSubtype,
      counterparty: t.counterparty,
      itemKind: t.itemKind,
      amount: t.amount ?? "",
      fixedAmount: t.fixedAmount ? "ano" : "ne",
      period: PERIODS[t.period],
      dueDay: t.dueDay,
      dueMonth: t.dueMonth ?? "",
      documentType: t.documentType,
      taxCategoryCode: t.taxCategoryCode,
      transactionType: t.transactionType,
      note: t.note
    };
    const alertValues = {
      alert: ALERT_FLAG_TEXT[t.alert],
      tenantEmail: t.tenantEmail,
      // Only when it says something: an undecided alert with the default grace leaves the cell empty.
      graceDays: isAlertable(t) && (t.alert !== "undecided" || t.graceDays !== DEFAULT_GRACE_DAYS) ? t.graceDays : "",
      lastAlertedPeriod: t.lastAlertedPeriod
    };
    const alertColumns = findAlertColumns(headerRow).columns;
    const property = findOptionalColumn(headerRow, TEMPLATES.optionalHeaders.property);
    const indexes = [
      ...TEMPLATE_COLUMN_ORDER.map((k) => lookup2.columns[k].index),
      ...Object.values(alertColumns),
      ...extraColumnIndexes(headerRow),
      property ?? 0
    ];
    const row = Array.from({ length: Math.max(...indexes) + 1 }, () => "");
    for (const key of TEMPLATE_COLUMN_ORDER) row[lookup2.columns[key].index] = values[key];
    for (const key of TEMPLATE_ALERT_COLUMN_ORDER) if (alertColumns[key] !== void 0) row[alertColumns[key]] = alertValues[key];
    if (property !== null) row[property] = t.property;
    for (const key of EXTRA_KEYS) {
      const index = findOptionalColumn(headerRow, TEMPLATES.extraHeaders[key]);
      if (index !== null) row[index] = key === "dueIn" ? DUE_IN_TEXT[t.dueIn ?? "same"] : t[key] ?? "";
    }
    return row;
  }
  var CODE_PREFIX = { Příjem: "P", Výdaj: "V", Závěrkový: "VDZ" };
  function parseTemplateInput(input, existing = [], ownRowNumber = null) {
    const errors = {};
    const text = (key) => normalizeHeader(input[key]);
    const amount = input.amount.trim() === "" ? null : parseAmount(input.amount);
    const dueDay = parseWholeNumber(input.dueDay, DUE_DAY_RANGE);
    const dueMonth = input.period === "monthly" ? null : parseWholeNumber(input.dueMonth, DUE_MONTH_RANGE);
    for (const key of ["itemType", "itemSubtype", "counterparty", "documentType"]) if (!text(key)) errors[key] = { code: "required" };
    if (input.amount.trim() !== "" && amount === null) errors.amount = { code: "amount" };
    else if (input.fixedAmount && amount === null) errors.amount = { code: "fixed-needs-amount" };
    if (dueDay === null) errors.dueDay = { code: "number", ...DUE_DAY_RANGE };
    if (input.period !== "monthly" && dueMonth === null) errors.dueMonth = { code: "number", ...DUE_MONTH_RANGE };
    const prefix = CODE_PREFIX[text("documentType")];
    if (prefix && text("taxCategoryCode") && !text("taxCategoryCode").startsWith(prefix)) {
      errors.taxCategoryCode = { code: "tax-category", documentType: text("documentType") };
    }
    const item = { itemType: text("itemType"), counterparty: text("counterparty"), itemSubtype: text("itemSubtype"), property: text("property") };
    const duplicate = existing.some((t) => isOccurrence(item, t) && t.rowNumber !== ownRowNumber);
    if (text("counterparty") && duplicate) errors.counterparty = { code: "duplicate", counterparty: item.counterparty, type: itemLabel(item) };
    const alertable = isAlertable({ itemType: text("itemType") });
    const tenantEmail = normalizeHeader(input.tenantEmail);
    const graceDays = input.graceDays.trim() === "" ? DEFAULT_GRACE_DAYS : parseWholeNumber(input.graceDays, GRACE_DAYS_RANGE);
    const lastAlertedPeriod = input.lastAlertedPeriod.trim();
    if (alertable) {
      if (tenantEmail && !isEmailAddress(tenantEmail)) errors.tenantEmail = { code: "email" };
      if (graceDays === null) errors.graceDays = { code: "number", ...GRACE_DAYS_RANGE };
      if (lastAlertedPeriod && !isPeriodKey(input.period, lastAlertedPeriod)) errors.lastAlertedPeriod = { code: "period-format", period: input.period };
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return {
      ok: true,
      template: withoutLiabilityAlert({
        active: input.active,
        itemType: text("itemType"),
        itemSubtype: text("itemSubtype"),
        counterparty: text("counterparty"),
        property: text("property"),
        itemKind: text("itemKind"),
        amount,
        fixedAmount: input.fixedAmount,
        period: input.period,
        dueDay,
        dueMonth,
        documentType: text("documentType"),
        taxCategoryCode: text("taxCategoryCode"),
        transactionType: text("transactionType"),
        note: input.note.trim(),
        alert: input.alert,
        tenantEmail,
        graceDays: graceDays ?? DEFAULT_GRACE_DAYS,
        lastAlertedPeriod,
        ...extrasOf(input)
      })
    };
  }
  function templateToInput(t) {
    return {
      active: t.active ?? true,
      itemType: t.itemType ?? "",
      itemSubtype: t.itemSubtype ?? "",
      counterparty: t.counterparty ?? "",
      property: t.property ?? "",
      itemKind: t.itemKind ?? "",
      amount: t.amount === null || t.amount === void 0 ? "" : String(t.amount),
      fixedAmount: t.fixedAmount ?? false,
      period: t.period ?? "monthly",
      dueDay: String(t.dueDay ?? DEFAULT_DUE_DAY),
      dueMonth: t.dueMonth === null || t.dueMonth === void 0 ? "" : String(t.dueMonth),
      documentType: t.documentType ?? "",
      taxCategoryCode: t.taxCategoryCode ?? "",
      transactionType: t.transactionType ?? "",
      note: t.note ?? "",
      alert: t.alert ?? "undecided",
      tenantEmail: t.tenantEmail ?? "",
      graceDays: String(t.graceDays ?? DEFAULT_GRACE_DAYS),
      lastAlertedPeriod: t.lastAlertedPeriod ?? "",
      name: t.name ?? "",
      dueIn: t.dueIn ?? "same",
      documentNumber: t.documentNumber ?? "",
      issuer: t.issuer ?? "",
      externalNumber: t.externalNumber ?? "",
      variableSymbol: t.variableSymbol ?? "",
      account: t.account ?? ""
    };
  }
  function detectEntryDateColumn(headerRow) {
    const headers = headerRow.map(normalizeHeader);
    const { dueDate, paid } = detectExtraColumns(headerRow);
    const arose = headers.findIndex((h) => /vznik/i.test(h));
    if (arose !== -1) return arose;
    const dated = headers.findIndex((h, i) => /^datum/i.test(h) && i !== dueDate && i !== paid);
    return dated === -1 ? null : dated;
  }
  var noteColumn = (headerRow) => {
    const index = headerRow.map(normalizeHeader).findIndex((h) => /^poznámk/i.test(h));
    return index === -1 ? null : index;
  };
  var ITEM_TEXT_KEYS = ["documentNumber", "issuer", "externalNumber", "variableSymbol"];
  function readItems(headerRow, dataRows, firstDataRowNumber) {
    const lookup2 = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
    if (!lookup2.ok) return lookup2;
    const c = lookup2.columns;
    const extra = detectExtraColumns(headerRow);
    const payment = detectPaymentColumns(headerRow);
    const entry = detectEntryDateColumn(headerRow);
    const property = findOptionalColumn(headerRow, PROPERTY_HEADER);
    const at = (row, index) => index === null ? null : row[index];
    const items = [];
    const texts = [
      ...ITEM_TEXT_KEYS.map((key) => [key, findOptionalColumn(headerRow, TEMPLATES.extraHeaders[key])]),
      ["note", noteColumn(headerRow)]
    ];
    dataRows.forEach((row, i) => {
      const itemType = normalizeHeader(row[c.itemType.index]);
      if (!itemType) return;
      items.push({
        rowNumber: firstDataRowNumber + i,
        itemType,
        itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
        counterparty: normalizeHeader(row[c.counterparty.index]),
        property: normalizeHeader(at(row, property)),
        itemKind: normalizeHeader(row[c.itemKind.index]),
        amount: parseAmount(at(row, extra.amount)),
        dueDate: parseDate(at(row, extra.dueDate)),
        entryDate: parseDate(at(row, entry)),
        ...readPaidState(row, extra, payment),
        ...Object.fromEntries(texts.map(([key, index]) => [key, String(at(row, index) ?? "").trim()]).filter(([, value]) => value !== ""))
      });
    });
    return { ok: true, items };
  }
  function propertiesOf(items) {
    return [...new Set(items.map((i) => i.property).filter(Boolean))].sort((a, b) => a.localeCompare(b, "cs"));
  }
  function isOccurrence(item, t) {
    return item.itemType === t.itemType && isSameItem(item, t);
  }
  function templateOf(item, templates) {
    return templates.find((t) => isOccurrence(item, t)) ?? null;
  }
  var occurrenceDate = (item) => item.dueDate ?? item.entryDate;
  function shiftPeriod(period, date, offset) {
    const index = monthIndex(date) + offset * MONTHS[period];
    return toIso(Math.floor(index / 12), index % 12 + 1, 1);
  }
  function usualLeadDays(t, items) {
    const leads = items.filter((i) => isOccurrence(i, t) && i.dueDate && i.entryDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(-6).map((i) => daysBetween(i.entryDate, i.dueDate)).filter((lead) => Math.abs(lead) <= 31 * MONTHS[t.period]);
    return mode2(leads) ?? 0;
  }
  function mode2(values) {
    const counts = /* @__PURE__ */ new Map();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    let best = null;
    let bestCount = 0;
    for (const v of values) if (counts.get(v) >= bestCount) [best, bestCount] = [v, counts.get(v)];
    return best;
  }
  function occurrenceAt(t, lead, today, offset) {
    const dueDate = dueDateInPeriod(t, shiftPeriod(t.period, today, offset));
    return { periodKey: periodKey(t.period, dueDate), dueDate, entryDate: addDays(dueDate, -lead) };
  }
  function isRecorded(t, items, key) {
    return items.some((i) => isOccurrence(i, t) && occurrenceDate(i) !== null && periodKey(t.period, occurrenceDate(i)) === key);
  }
  var LOOKAHEAD_PERIODS = 24;
  function scheduleOf(t, items, today) {
    const lead = usualLeadDays(t, items);
    const current = occurrenceAt(t, lead, today, 0);
    const currentRecorded = isRecorded(t, items, current.periodKey);
    let next = current;
    for (let offset = 1; offset <= LOOKAHEAD_PERIODS && isRecorded(t, items, next.periodKey); offset++) next = occurrenceAt(t, lead, today, offset);
    return { template: t, next, currentRecorded };
  }
  function orderTemplates(templates, items, today) {
    const schedules = templates.map((t) => scheduleOf(t, items, today));
    const byName = (a, b) => compareItems(a.template, b.template);
    const active = schedules.filter((s) => s.template.active).sort((a, b) => a.next.entryDate.localeCompare(b.next.entryDate) || a.next.dueDate.localeCompare(b.next.dueDate) || byName(a, b));
    return [...active, ...schedules.filter((s) => !s.template.active).sort(byName)];
  }
  function dueForAutoRecording(templates, items, today) {
    const result = [];
    for (const t of templates) {
      if (!t.active || !t.fixedAmount || t.amount === null) continue;
      const lead = usualLeadDays(t, items);
      for (let offset = 0; offset <= 2; offset++) {
        const occurrence = occurrenceAt(t, lead, today, offset);
        if (occurrence.entryDate > today) break;
        if (!isRecorded(t, items, occurrence.periodKey)) result.push({ template: t, occurrence });
      }
    }
    return result;
  }
  var YEAR = /(?<![A-Za-z])(?:YYYY|RRRR)(?![A-Za-z])/g;
  var MONTH = /(?<![A-Za-z])MM(?![A-Za-z])/g;
  function fillPlaceholders(text, dueDate, dueIn = "same") {
    const index = monthIndex(dueDate) + (dueIn === "previous" ? 1 : 0);
    return text.replace(YEAR, String(Math.floor(index / 12))).replace(MONTH, String(index % 12 + 1).padStart(2, "0"));
  }
  function nextDocumentNumber(pattern, used, entryDate) {
    const text = pattern.replace(YEAR, String(parts(entryDate).year));
    const run = /N{2,}(?!.*N{2,})/.exec(text);
    if (!run) return text;
    const before = text.slice(0, run.index);
    const after = text.slice(run.index + run[0].length);
    const numbers = used.filter((u) => u.startsWith(before) && u.endsWith(after)).map((u) => u.slice(before.length, u.length - after.length)).filter((n) => /^\d+$/.test(n)).map(Number);
    return `${before}${String(Math.max(0, ...numbers) + 1).padStart(run[0].length, "0")}${after}`;
  }
  function itemRowValues(headerRow, t, occurrence, amount, used = []) {
    const lookup2 = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
    if (!lookup2.ok) return { missingHeaders: lookup2.missingHeaders };
    const extra = detectExtraColumns(headerRow);
    if (extra.dueDate === null) return { missingHeaders: ["Splatnost"] };
    const entry = detectEntryDateColumn(headerRow);
    const width = headerRow.length;
    const values = Array.from({ length: width }, () => "");
    const c = lookup2.columns;
    values[c.itemType.index] = t.itemType;
    values[c.itemSubtype.index] = t.itemSubtype;
    values[c.counterparty.index] = t.counterparty;
    values[c.itemKind.index] = t.itemKind;
    const property = findOptionalColumn(headerRow, PROPERTY_HEADER);
    if (property !== null) values[property] = t.property;
    if (extra.amount !== null && amount !== null) values[extra.amount] = amount;
    const documentNumber = t.documentNumber ? nextDocumentNumber(t.documentNumber, used, occurrence.entryDate) : "";
    const texts = { documentNumber, issuer: t.issuer, externalNumber: t.externalNumber, variableSymbol: t.variableSymbol };
    for (const key of ITEM_TEXT_KEYS) {
      const index = findOptionalColumn(headerRow, TEMPLATES.extraHeaders[key]);
      if (index !== null && texts[key]) values[index] = texts[key];
    }
    const note = noteColumn(headerRow);
    if (note !== null && t.note) values[note] = fillPlaceholders(t.note, occurrence.dueDate, t.dueIn);
    values[extra.dueDate] = occurrence.dueDate;
    const dateIndexes = [extra.dueDate];
    if (entry !== null) {
      values[entry] = occurrence.entryDate;
      dateIndexes.push(entry);
    }
    return { values, dateIndexes, documentNumber };
  }
  function czechDate(date) {
    const { year, month, day } = parts(date);
    return `${day}. ${month}. ${year}`;
  }
  function detectPaymentDateColumn(headerRow) {
    const headers = headerRow.map(normalizeHeader);
    const exact = headers.findIndex((h) => /^datum$/i.test(h));
    if (exact !== -1) return exact;
    const dated = headers.findIndex((h) => /^datum/i.test(h));
    return dated === -1 ? null : dated;
  }
  function splitAmountColumns(headerRow) {
    const headers = headerRow.map(normalizeHeader);
    const indexesOf = (name) => headers.flatMap((h, i) => h === name ? [i] : []);
    const taxable = indexesOf("Zdanitelná částka");
    const other = indexesOf("Nezdanitelná částka");
    const total = indexesOf("Dohromady");
    return taxable.length === 2 && other.length === 2 ? { taxable, other, total, all: [...taxable, ...other, ...total] } : null;
  }
  function paymentAmountColumns(headerRow, code) {
    const columns = splitAmountColumns(headerRow);
    const side = code.startsWith("P") ? 0 : code.startsWith("V") ? 1 : null;
    if (!columns || side === null) return null;
    const list = code === "PN" || code === "VN" ? columns.other : columns.taxable;
    return { amount: list[side], total: columns.total[side] ?? null };
  }
  var amountText = (amount) => amount === null ? "" : String(amount).replace(".", ",");
  var amountDue = (item) => item.remaining ?? item.amount;
  function paymentRowValues(incomeHeaderRow, item, t, paymentDate, account = "") {
    const values = incomeHeaderRow.map(() => "");
    const lookup2 = findColumns(incomeHeaderRow, INCOME_EXPENSES.headers);
    if (lookup2.ok) {
      values[lookup2.columns.documentType.index] = t?.documentType || DOCUMENT_TYPE_BY_ITEM_TYPE[item.itemType] || "";
      values[lookup2.columns.taxCategoryCode.index] = t?.taxCategoryCode ?? "";
      values[lookup2.columns.transactionType.index] = t?.transactionType ?? "";
    }
    const date = detectPaymentDateColumn(incomeHeaderRow);
    if (date !== null) values[date] = sheetDate(paymentDate);
    const due = amountText(amountDue(item));
    if (splitAmountColumns(incomeHeaderRow)) {
      const columns = paymentAmountColumns(incomeHeaderRow, t?.taxCategoryCode ?? "");
      if (columns) {
        values[columns.amount] = due;
        if (columns.total !== null) values[columns.total] = due;
      }
    } else {
      const { amount } = detectExtraColumns(incomeHeaderRow);
      if (amount !== null) values[amount] = due;
    }
    const put = (index, value) => {
      if (index !== null && value) values[index] = value;
    };
    put(findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.documentNumber), item.documentNumber);
    put(findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.account), account);
    put(findOptionalColumn(incomeHeaderRow, PROPERTY_HEADER), item.property);
    put(noteColumn(incomeHeaderRow), item.note);
    return values;
  }
  function paymentAmountOf(incomeHeaderRow, values) {
    const split = splitAmountColumns(incomeHeaderRow);
    const { amount } = detectExtraColumns(incomeHeaderRow);
    const indexes = split ? [...split.taxable, ...split.other] : amount === null ? [] : [amount];
    const amounts = indexes.map((i) => parseAmount(values[i])).filter((a) => a !== null);
    return amounts.length === 0 ? null : roundAmount(amounts.reduce((sum, a) => sum + a, 0));
  }
  function paidRowCells(headerRow, rowValues, paidOn, paymentAmount, formulas = []) {
    const extra = detectExtraColumns(headerRow);
    const payment = detectPaymentColumns(headerRow);
    const { amount, paid } = extra;
    const { paidAmount, shortfall } = payment;
    const cells = [];
    const put = (index, value) => {
      if (index !== null && formulas[index] !== true) cells.push({ index, value });
    };
    if (paid !== null) put(paid, paidOn);
    if (paymentAmount === null) return cells;
    const earlier = paidAmount === null || formulas[paidAmount] === true ? null : parseAmount(rowValues[paidAmount]);
    put(paidAmount, amountText(roundAmount((earlier ?? 0) + paymentAmount)));
    const itemAmount = amount === null ? null : parseAmount(rowValues[amount]);
    const due = readPaidState(rowValues, extra, payment).remaining ?? (itemAmount === null ? null : itemAmount - (earlier ?? 0));
    if (due !== null) put(shortfall, amountText(roundAmount(due - paymentAmount)));
    return cells;
  }
  function lastPaymentAccount(incomeHeaderRow, incomeRows, items, identity) {
    const number = findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.documentNumber);
    const account = findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.account);
    if (number === null || account === null) return "";
    const own = new Set(items.filter((i) => i.documentNumber && isOccurrence(i, identity)).map((i) => i.documentNumber));
    const row = [...incomeRows].reverse().find((r) => own.has(String(r[number] ?? "").trim()) && normalizeHeader(r[account]));
    return row ? normalizeHeader(row[account]) : "";
  }
  function paymentValuesOf(incomeHeaderRow, incomeRows, documentNumber) {
    const number = findOptionalColumn(incomeHeaderRow, TEMPLATES.extraHeaders.documentNumber);
    const wanted = (documentNumber ?? "").trim();
    if (number === null || !wanted) return {};
    const row = [...incomeRows].reverse().find((r) => String(r[number] ?? "").trim() === wanted);
    if (!row) return {};
    const headers = { ...INCOME_EXPENSES.headers, account: TEMPLATES.extraHeaders.account };
    const values = {};
    for (const key of Object.keys(headers)) {
      const index = findOptionalColumn(incomeHeaderRow, headers[key]);
      const value = index === null ? "" : normalizeHeader(row[index]);
      if (value) values[key] = value;
    }
    return values;
  }
  function guessPaymentMapping(itemType, itemSubtype, lists) {
    const documentType = DOCUMENT_TYPE_BY_ITEM_TYPE[itemType] ?? "";
    const codeRange = INCOME_EXPENSES.taxCategoryRangeByDocumentType[documentType];
    const codes = codeRange ? lists.get(codeRange) ?? [] : [];
    const transactionRanges = INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode;
    const code = codes.find((c) => (lists.get(transactionRanges[c] ?? "") ?? []).includes(itemSubtype));
    return { documentType, taxCategoryCode: code ?? "", transactionType: code ? itemSubtype : "" };
  }
  var PAYMENT_MAPPING_RANGES = [
    ...Object.values(INCOME_EXPENSES.taxCategoryRangeByDocumentType),
    ...Object.values(INCOME_EXPENSES.transactionTypeRangeByTaxCategoryCode)
  ];
  var NOTE_MONTH = /(?<![\d./-])(?:(\d{4})[-/](0[1-9]|1[0-2])|(0?[1-9]|1[0-2])\/(\d{4}))(?![./-]?\d)/g;
  var DEFAULT_TEMPLATE_NOTE = "Za YYYY-MM";
  function templateNoteFromItem(note, dueDate) {
    if (!note.trim()) return { note: DEFAULT_TEMPLATE_NOTE, dueIn: "same" };
    const named = [];
    const text = note.replace(NOTE_MONTH, (match, year, month, slashMonth, slashYear) => {
      named.push(Number(year ?? slashYear) * 12 + Number(month ?? slashMonth) - 1);
      return year ? `YYYY${match.charAt(4)}MM` : "MM/YYYY";
    });
    return { note: text, dueIn: dueDate !== null && named[0] === monthIndex(dueDate) + 1 ? "previous" : "same" };
  }
  function templateFromItem(item, items, mapping) {
    const { account, ...payment } = mapping;
    const series = items.filter((i) => isOccurrence(i, item) && i.dueDate !== null).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const months = [...new Set(series.map((i) => monthIndex(i.dueDate)))];
    const gaps = months.slice(1).map((m, i) => m - months[i]);
    const period = gaps.length >= 2 ? Object.keys(MONTHS).find((p) => gaps.every((g) => g === MONTHS[p] || g === 2 * MONTHS[p])) : void 0;
    const recent = series.slice(-6);
    const dueDate = item.dueDate ?? series.at(-1)?.dueDate ?? null;
    const dueDay = mode2(recent.map((i) => parts(i.dueDate).day)) ?? DEFAULT_DUE_DAY;
    const amounts = recent.map((i) => i.amount);
    const fixedAmount = item.amount !== null && amounts.length >= 3 && amounts.every((a) => a === item.amount);
    const chosen = period ?? "monthly";
    const numbered = /^(.*-)\d{4}-(\d+)$/.exec(item.documentNumber ?? "");
    const note = templateNoteFromItem(item.note ?? "", dueDate);
    return {
      ...extrasOf({
        name: [item.counterparty, item.itemKind].filter(Boolean).join(" || "),
        documentNumber: numbered ? `${numbered[1]}YYYY-${"N".repeat(Math.max(2, numbered[2].length))}` : "",
        issuer: item.issuer,
        externalNumber: /^(neznámé|nepřiřazeno)$/.test(item.externalNumber ?? "") ? item.externalNumber : "",
        variableSymbol: item.variableSymbol,
        account,
        dueIn: note.dueIn
      }),
      active: true,
      itemType: item.itemType,
      itemSubtype: item.itemSubtype,
      counterparty: item.counterparty,
      property: item.property,
      itemKind: item.itemKind,
      amount: item.amount,
      fixedAmount,
      period: chosen,
      dueDay: item.dueDate && !period ? parts(item.dueDate).day : dueDay,
      dueMonth: chosen === "monthly" || !dueDate ? null : parts(dueDate).month,
      ...payment,
      note: note.note,
      alert: "undecided",
      tenantEmail: "",
      graceDays: DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: ""
    };
  }
  function alertDefinitionOf(t) {
    return {
      active: t.alert === "on",
      counterparty: t.counterparty,
      tenantEmail: t.tenantEmail,
      itemSubtype: t.itemSubtype,
      property: t.property,
      amount: t.amount,
      period: t.period,
      dueDay: t.dueDay,
      dueMonth: t.dueMonth,
      graceDays: t.graceDays,
      lastAlertedPeriod: t.lastAlertedPeriod,
      note: t.note
    };
  }
  function alertDefinitions(templates) {
    return templates.filter((t) => isAlertable(t) && t.active && t.alert === "on").map((t) => ({ ...alertDefinitionOf(t), rowNumber: t.rowNumber }));
  }
  function alertedTemplates(templates) {
    return templates.filter((t) => isAlertable(t) && t.alert !== "undecided");
  }
  function templateForAlert(templates, d) {
    return templates.find((t) => isAlertable(t) && isSameItem(t, d)) ?? null;
  }
  function withAlert(t, d) {
    return {
      ...t,
      counterparty: d.counterparty,
      itemSubtype: d.itemSubtype,
      property: d.property,
      amount: d.amount,
      fixedAmount: t.fixedAmount && d.amount !== null,
      period: d.period,
      dueDay: d.dueDay,
      dueMonth: d.period === "monthly" ? null : d.dueMonth,
      note: d.note,
      alert: d.active ? "on" : "off",
      tenantEmail: d.tenantEmail,
      graceDays: d.graceDays,
      lastAlertedPeriod: d.lastAlertedPeriod
    };
  }
  function templateFromAlert(d, context) {
    const base = {
      active: true,
      itemType: ITEM_TYPES.receivable,
      itemSubtype: d.itemSubtype,
      counterparty: d.counterparty,
      property: d.property,
      itemKind: context.itemKind,
      amount: d.amount,
      fixedAmount: false,
      period: d.period,
      dueDay: d.dueDay,
      dueMonth: d.dueMonth,
      ...context.mapping,
      documentType: context.mapping.documentType || DOCUMENT_TYPE_BY_ITEM_TYPE[ITEM_TYPES.receivable],
      note: d.note,
      alert: "undecided",
      tenantEmail: "",
      graceDays: DEFAULT_GRACE_DAYS,
      lastAlertedPeriod: ""
    };
    return withAlert(base, d);
  }
  function latestItemKind(items, d) {
    const own = items.filter((i) => isAlertable(i) && isSameItem(i, d) && i.itemKind);
    const dated = [...own].sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
    return dated.at(-1)?.itemKind ?? "";
  }
  function migrateDefinition(d, existing, context) {
    if (!existing) return { template: templateFromAlert(d, context), created: true, differences: [] };
    const differences = [];
    if (existing.amount !== d.amount) differences.push("amount");
    if (existing.period !== d.period) differences.push("period");
    if (existing.dueDay !== d.dueDay) differences.push("dueDay");
    if (existing.period !== "monthly" && existing.period === d.period && existing.dueMonth !== d.dueMonth) differences.push("dueMonth");
    const undecided = existing.alert === "undecided";
    const sameKind = existing.period === d.period;
    return {
      template: {
        ...existing,
        note: existing.note || d.note,
        alert: undecided ? d.active ? "on" : "off" : existing.alert,
        tenantEmail: existing.tenantEmail || d.tenantEmail,
        graceDays: undecided ? d.graceDays : existing.graceDays,
        // A period of another repetition would not match the template's periods.
        lastAlertedPeriod: existing.lastAlertedPeriod || (sameKind ? d.lastAlertedPeriod : "")
      },
      created: false,
      differences
    };
  }
  function proposeTemplateAlerts(options) {
    const receivables = options.templates.filter(isAlertable);
    const legacy = options.legacy ?? [];
    const blocked = new Set([...legacy, ...options.rejected ?? []].map(itemKey));
    const known = [...receivables, ...legacy];
    const emailOf = (tenant) => known.find((d) => d.counterparty === tenant && d.tenantEmail)?.tenantEmail ?? "";
    const fromTemplates = receivables.filter((t) => t.active && t.alert === "undecided" && !blocked.has(itemKey(t))).map((t) => {
      const own = options.rows.filter((r) => isSameItem(r, t) && r.dueDate !== null);
      const dates = own.map((r) => r.dueDate).sort();
      return {
        ...alertDefinitionOf(t),
        active: true,
        tenantEmail: t.tenantEmail || emailOf(t.counterparty),
        occurrences: new Set(dates.map(monthIndex)).size,
        firstDueDate: dates[0] ?? null,
        lastDueDate: dates.at(-1) ?? null,
        unpaidCount: own.filter((r) => !r.paid).length,
        confidence: "high",
        templateRowNumber: t.rowNumber
      };
    });
    const analysed = proposeAlerts({ rows: options.rows, saved: known, rejected: options.rejected, defaultSubtype: options.defaultSubtype }).map(
      (p) => ({ ...p, tenantEmail: p.tenantEmail || emailOf(p.counterparty), templateRowNumber: null })
    );
    return [...fromTemplates, ...analysed].sort(compareItems);
  }

  // packages/rules/src/messages.ts
  function formatDateCs(date) {
    const { year, month, day } = parts(date);
    return `${day}. ${month}. ${year}`;
  }
  function formatAmountCs(amount) {
    const [whole, fraction] = Math.abs(amount).toFixed(2).split(".");
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    return `${amount < 0 ? "-" : ""}${grouped},${fraction} Kč`;
  }
  function describe(definition, result) {
    const remaining = result.row?.remaining;
    const full = definition.amount === null ? "" : `, ${formatAmountCs(definition.amount)}`;
    const amount = remaining === void 0 ? full : `, zbývá ${formatAmountCs(remaining)}`;
    return `${itemLabel(definition)} (${PERIODS[definition.period]}${amount})`;
  }
  function ownerAlert(definition, result, context) {
    const recorded = result.row ? `Pohledávka je v listu „Pohledávky a závazky“ na řádku ${result.row.rowNumber} a ${result.row.remaining === void 0 ? "není označená jako uhrazená" : "je uhrazená jen zčásti"}.` : `Pohledávka za toto období v listu „Pohledávky a závazky“ chybí, takže úhradu nelze ověřit.`;
    const draft = context.tenantEmail ? `Koncept e-mailu nájemci (${context.tenantEmail}) je připravený v Gmailu; dostanete o něm zvláštní zprávu.` : `Koncept e-mailu nájemci připravený není: v listu „${TEMPLATES.sheetName}“ ve sloupci „${TEMPLATES.alertHeaders.tenantEmail}“ chybí jeho platná e-mailová adresa.`;
    return {
      subject: `Platba po splatnosti: ${definition.counterparty}, ${itemLabel(definition)} ${result.periodKey}`,
      body: [
        `Nájemce: ${definition.counterparty}`,
        `Platba: ${describe(definition, result)}`,
        `Období: ${result.periodKey}`,
        `Splatnost: ${formatDateCs(result.dueDate)} (tolerance ${definition.graceDays} dní)`,
        `Po splatnosti: ${result.daysOverdue} dní`,
        "",
        recorded,
        draft,
        "",
        `Tabulka: ${context.spreadsheetUrl}`,
        "",
        "Toto upozornění posílá denní kontrola v Apps Scriptu. Za toto období už další nepřijde."
      ].join("\n")
    };
  }
  function tenantDraft(definition, result) {
    const remaining = result.row?.remaining;
    const amount = definition.amount === null || remaining !== void 0 ? "" : ` ve výši ${formatAmountCs(definition.amount)}`;
    const state = remaining === void 0 ? "ji neevidujeme" : `z ní evidujeme jen část, zbývá uhradit ${formatAmountCs(remaining)}`;
    return {
      subject: `Připomenutí platby: ${itemLabel(definition)} za ${result.periodKey}`,
      body: [
        "Dobrý den,",
        "",
        `dovoluji si připomenout platbu ${definition.itemSubtype.toLocaleLowerCase("cs")}${definition.property ? ` (${definition.property})` : ""} za období ${result.periodKey}${amount}, která byla splatná ${formatDateCs(result.dueDate)}. K dnešnímu dni ${state}.`,
        "",
        `Prosím o ${remaining === void 0 ? "její úhradu" : "úhradu zbývající částky"}. Pokud jste platbu již odeslali, dejte mi prosím vědět a tuto zprávu považujte za bezpředmětnou.`,
        "",
        "Děkuji a přeji hezký den."
      ].join("\n")
    };
  }
  function draftNotice(definition, result, context) {
    return {
      subject: `Koncept e-mailu nájemci připraven: ${definition.counterparty}, ${result.periodKey}`,
      body: [
        `V Gmailu je připravený koncept připomenutí platby pro ${definition.counterparty} (${context.tenantEmail}).`,
        "Nebyl odeslán. Zkontrolujte ho, případně upravte, a odešlete sami:",
        context.draftUrl
      ].join("\n")
    };
  }
  function draftFailed(definition, result) {
    return {
      subject: `Koncept e-mailu nájemci se nepodařilo vytvořit: ${definition.counterparty}, ${result.periodKey}`,
      body: [
        `Gmail nevytvořil koncept připomenutí platby pro ${definition.counterparty} (${itemLabel(definition)}, ${result.periodKey}).`,
        "Za toto období se to už znovu nezkusí. Napište nájemci prosím sami."
      ].join("\n")
    };
  }
  function draftFailedPush(definition, result, context) {
    return {
      emoji: "✉️",
      title: "Koncept připomenutí se nepodařil",
      message: `${context.details ? `Pro ${definition.counterparty}` : "Pro nájemce"} za ${result.periodKey} se v Gmailu nepodařilo vytvořit koncept. Napište mu prosím sami.`,
      silent: false
    };
  }
  var PROBLEMS = {
    check: {
      subject: "Kontrola plateb po splatnosti neproběhla",
      title: "Kontrola plateb neproběhla",
      advice: "Opravte prosím tabulku; kontrola se zopakuje zítra."
    },
    checkPartly: {
      subject: "Kontrola plateb po splatnosti proběhla jen zčásti",
      title: "Kontrola plateb proběhla jen zčásti",
      advice: "Ostatní položky jsou zkontrolované. Zítra se to zkusí znovu."
    },
    record: {
      subject: "Zápis opakovaných položek neproběhl",
      title: "Zápis opakovaných položek neproběhl",
      advice: "Opravte prosím tabulku; zápis se zopakuje zítra."
    },
    recordPartly: {
      subject: "Zápis opakovaných položek proběhl jen zčásti",
      title: "Zápis opakovaných položek proběhl jen zčásti",
      advice: "Ostatní položky jsou zapsané. Podívejte se prosím do tabulky; co chybí, zkusí se zapsat znovu zítra."
    }
  };
  function failedItems(items, context) {
    const text = `Nepodařilo se zpracovat: ${items.join("; ")}.`;
    return { text, pushText: context.details ? text : `Nepodařilo se zpracovat položky: ${items.length}. Podrobnosti jsou v záznamu spuštění v Apps Scriptu.` };
  }
  function legacyDefinitionsProblem(items) {
    return [
      `V listu „${ALERTS.sheetName}“ jsou upozornění, která ještě nejsou převedená do šablon: ${items.join(", ")}.`,
      `Denní kontrola je nehlídá. V aplikaci otevřete „${ALERTS.sheetName}“ a stiskněte „Převést do šablon“.`
    ].join(" ");
  }
  function overduePush(definition, result, context) {
    const what = context.details ? `${definition.counterparty}: ${describe(definition, result)}` : "Jedna z hlídaných plateb";
    return {
      emoji: "⚠️",
      title: "Platba po splatnosti",
      message: `${what} za ${result.periodKey} je ${result.daysOverdue} dní po splatnosti (${formatDateCs(result.dueDate)}).${context.details ? "" : " Podrobnosti jsou v e-mailu nebo v tabulce."}`,
      silent: false,
      link: { label: "Otevřít tabulku", url: context.spreadsheetUrl }
    };
  }
  function draftPush(definition, result, context) {
    return {
      emoji: "✉️",
      title: "Koncept připomenutí připraven",
      message: `${context.details ? `Pro ${definition.counterparty}` : "Pro nájemce"} za ${result.periodKey} je v Gmailu koncept připomenutí. Nebyl odeslán: zkontrolujte ho a odešlete sami.`,
      silent: true,
      link: { label: "Otevřít koncept", url: context.draftUrl }
    };
  }
  function problemEmail(text, kind = "check") {
    return { subject: PROBLEMS[kind].subject, body: `${text}

${PROBLEMS[kind].advice}` };
  }
  function problemPush(message, kind = "check") {
    return { emoji: "🚨", title: PROBLEMS[kind].title, message, silent: false };
  }
  function escapeHtml(text) {
    return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function telegramMessage(push, chatId) {
    return {
      chat_id: chatId,
      text: `${push.emoji} <b>${escapeHtml(push.title)}</b>
${escapeHtml(push.message)}`,
      parse_mode: "HTML",
      disable_notification: push.silent,
      link_preview_options: { is_disabled: true },
      ...push.link ? { reply_markup: { inline_keyboard: [[{ text: push.link.label, url: push.link.url }]] } } : {}
    };
  }
  function testEmail() {
    return {
      subject: "Test upozornění: home-finance",
      body: "Toto je zkušební upozornění z Apps Scriptu home-finance. Pokud ho čtete, e-mailová upozornění fungují."
    };
  }
  function testPush() {
    return { emoji: "✅", title: "Test upozornění", message: "Push upozornění z home-finance fungují.", silent: false };
  }

  // packages/rules/src/overview.ts
  function openReceivables(rows, templates, today) {
    const recorded = rows.flatMap((row) => {
      const overdue = row.dueDate !== null && row.dueDate < today;
      if (row.paid || !overdue && row.remaining === void 0) return [];
      return [{ kind: "recorded", row, dueDate: row.dueDate, daysOverdue: overdue ? daysBetween(row.dueDate, today) : null }];
    });
    const missing = alertDefinitions(templates).flatMap((item) => {
      const check = checkOverdue({ ...item, lastAlertedPeriod: "" }, rows, today);
      if (check.status !== "overdue" || check.row !== null) return [];
      return [{ kind: "missing", item, periodKey: check.periodKey, dueDate: check.dueDate, daysOverdue: check.daysOverdue }];
    });
    return [...recorded, ...missing].sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
  }
  function templatesToRecord(templates, items, today) {
    return orderTemplates(templates, items, today).filter((s) => s.template.active && s.next.entryDate <= today);
  }

  // packages/rules/src/repeat.ts
  var DOCUMENT_NUMBER = /^(číslo|č\.) dokladu$/i;
  function shiftDateText(text, months) {
    const value = text.trim();
    const move = (year2, month2, day2) => {
      const index = year2 * 12 + (month2 - 1) + months;
      const y2 = Math.floor(index / 12);
      const m2 = index % 12 + 1;
      return { y: y2, m: m2, d: Math.min(day2, daysInMonth(y2, m2)) };
    };
    if (isIsoDate(value)) {
      const { year: year2, month: month2, day: day2 } = parts(value);
      const { y: y2, m: m2, d: d2 } = move(year2, month2, day2);
      return toIso(y2, m2, d2);
    }
    const local = /^(\d{1,2})(\.\s*)(\d{1,2})(\.\s*)(\d{4})$/.exec(value);
    if (!local) return null;
    const [, dayText, sep1, monthText, sep2, yearText] = local;
    const day = Number(dayText);
    const month = Number(monthText);
    const year = Number(yearText);
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
    const { y, m, d } = move(year, month, day);
    const padded = dayText.startsWith("0") || monthText.startsWith("0");
    const pad = (n) => padded ? String(n).padStart(2, "0") : String(n);
    return `${pad(d)}${sep1}${pad(m)}${sep2}${y}`;
  }
  function repeatRowValues(headers, values, formulas = []) {
    const { paid } = detectExtraColumns(headers);
    const { paidAmount, shortfall } = detectPaymentColumns(headers);
    const cleared = [paid, paidAmount, shortfall];
    return values.map((value, index) => {
      if (formulas[index] === true) return "";
      if (cleared.includes(index) || DOCUMENT_NUMBER.test(normalizeHeader(headers[index]))) return "";
      return shiftDateText(value, 1) ?? value;
    });
  }

  // packages/rules/src/taxOverview.ts
  var FLAT_RATE_RENTAL = { rate: 0.3, cap: 6e5 };
  var TAX_BUCKET_BY_CODE = {
    PD: "taxableIncome",
    PN: "nonTaxableIncome",
    VD: "taxableExpenses",
    // Closing entries ("Závěrkový": depreciation, accruals) are tax expenses too, but only when the
    // actual expenses are claimed; the flat rate covers them.
    VDZ: "closingExpenses",
    VN: "nonTaxableExpenses"
  };
  var TAX_BUCKETS = ["taxableIncome", "nonTaxableIncome", "taxableExpenses", "closingExpenses", "nonTaxableExpenses"];
  var PROPERTY_PATTERN = /nemovit|nehnute/i;
  function detectPropertyColumn(headerRow) {
    const index = headerRow.map(normalizeHeader).findIndex((h) => PROPERTY_PATTERN.test(h));
    return index === -1 ? null : index;
  }
  var INCOME_GROUP_PATTERN = /příj|prij|príj/i;
  var EXPENSE_GROUP_PATTERN = /výda|vyda/i;
  var TOTAL_AMOUNT_PATTERN = /dohromady|celkem|spolu/i;
  var NON_TAXABLE_PATTERN = /nezdaniteln|nedaňov|nedanov/i;
  var TAX_DATE_HEADER = "Datum";
  var TAX_AMOUNT_HEADER = "Částka";
  var TAX_INCOME_GROUP = "Příjem";
  var TAX_EXPENSE_GROUP = "Výdaj";
  var INCOME_BUCKETS = /* @__PURE__ */ new Set(["taxableIncome", "nonTaxableIncome"]);
  var NON_TAXABLE_BUCKETS = /* @__PURE__ */ new Set(["nonTaxableIncome", "nonTaxableExpenses"]);
  function groupOf(label) {
    const income = INCOME_GROUP_PATTERN.test(label);
    const expense = EXPENSE_GROUP_PATTERN.test(label);
    return income === expense ? null : income ? "income" : "expense";
  }
  function labelGroups(row, width) {
    const groups = [];
    let current = null;
    for (let i = 0; i < width; i++) {
      const label = normalizeHeader(row[i]);
      if (label !== "") current = groupOf(label);
      groups.push(current);
    }
    return groups;
  }
  function detectAmountColumns(headerRow, rowsAbove = []) {
    const headers = headerRow.map(normalizeHeader);
    const amountIndexes = headers.flatMap((h, i) => AMOUNT_HEADER_PATTERN.test(h) || TOTAL_AMOUNT_PATTERN.test(h) ? [i] : []);
    const labelRows = [...rowsAbove].reverse().map((row) => labelGroups(row, headers.length));
    const groups = headers.map((h, i) => groupOf(h) ?? labelRows.map((row) => row[i] ?? null).find((g) => g !== null) ?? null);
    const grouped = amountIndexes.filter((i) => groups[i] !== null);
    if (grouped.length > 0) {
      const group = (name) => {
        const indexes = grouped.filter((i) => groups[i] === name);
        const total = indexes.filter((i) => TOTAL_AMOUNT_PATTERN.test(headers[i] ?? ""));
        const rest = indexes.filter((i) => !total.includes(i));
        return {
          total,
          taxable: rest.filter((i) => !NON_TAXABLE_PATTERN.test(headers[i] ?? "")),
          nonTaxable: rest.filter((i) => NON_TAXABLE_PATTERN.test(headers[i] ?? ""))
        };
      };
      const income = group("income");
      const expense = group("expense");
      const empty = (g) => g.total.length + g.taxable.length + g.nonTaxable.length === 0;
      const missingHeaders = [...empty(income) ? [TAX_INCOME_GROUP] : [], ...empty(expense) ? [TAX_EXPENSE_GROUP] : []];
      return missingHeaders.length > 0 ? { ok: false, missingHeaders } : { ok: true, amount: { kind: "split", income, expense } };
    }
    const amountHeaders = amountIndexes.map((i) => (headers[i] ?? "").toLowerCase());
    if (new Set(amountHeaders).size < amountHeaders.length) return { ok: false, missingHeaders: [TAX_INCOME_GROUP, TAX_EXPENSE_GROUP] };
    const { amount } = detectExtraColumns(headerRow);
    return amount === null ? { ok: false, missingHeaders: [TAX_AMOUNT_HEADER] } : { ok: true, amount: { kind: "single", index: amount } };
  }
  function rowAmount(row, amount, bucket) {
    if (amount.kind === "single") return parseAmount(row[amount.index]);
    const group = INCOME_BUCKETS.has(bucket) ? amount.income : amount.expense;
    const nonTaxable = NON_TAXABLE_BUCKETS.has(bucket);
    const order = [...group.total, ...nonTaxable ? group.nonTaxable : group.taxable, ...nonTaxable ? group.taxable : group.nonTaxable];
    for (const index of order) {
      const value = parseAmount(row[index]);
      if (value !== null && value !== 0) return value;
    }
    return null;
  }
  var isBlank = (cell) => cell === 0 || cell === false || normalizeHeader(cell) === "";
  function readTaxRows(headerRow, rows, firstRowNumber, rowsAbove = []) {
    const lookup2 = findColumns(headerRow, { taxCategoryCode: INCOME_EXPENSES.headers.taxCategoryCode });
    const date = detectPaymentDateColumn(headerRow);
    const amount = detectAmountColumns(headerRow, rowsAbove);
    const missingHeaders = [
      ...lookup2.ok ? [] : lookup2.missingHeaders,
      ...date === null ? [TAX_DATE_HEADER] : [],
      ...amount.ok ? [] : amount.missingHeaders
    ];
    if (!lookup2.ok || date === null || !amount.ok) return { ok: false, missingHeaders };
    const property = detectPropertyColumn(headerRow);
    const columns = { taxCategoryCode: lookup2.columns.taxCategoryCode, date, amount: amount.amount, property };
    const entries = [];
    const skipped = [];
    rows.forEach((row, i) => {
      const rowNumber = firstRowNumber + i;
      if (row.every(isBlank)) return;
      const iso = parseDate(row[columns.date]);
      const year = iso === null ? null : parts(iso).year;
      const bucket = TAX_BUCKET_BY_CODE[normalizeHeader(row[columns.taxCategoryCode.index]).toUpperCase()];
      const value = bucket === void 0 ? null : rowAmount(row, columns.amount, bucket);
      if (year === null) skipped.push({ rowNumber, year, reason: "no-date" });
      else if (bucket === void 0) skipped.push({ rowNumber, year, reason: "no-category" });
      else if (value === null) skipped.push({ rowNumber, year, reason: "no-amount" });
      else entries.push({ rowNumber, year, property: property === null ? "" : normalizeHeader(row[property]), bucket, amount: value });
    });
    const expenses = entries.filter((e) => !INCOME_BUCKETS.has(e.bucket));
    const negative = expenses.filter((e) => e.amount < 0).length;
    const expensesNegative = negative > expenses.length - negative;
    return {
      ok: true,
      entries: expensesNegative ? entries.map((e) => INCOME_BUCKETS.has(e.bucket) ? e : { ...e, amount: -e.amount }) : entries,
      skipped,
      hasPropertyColumn: property !== null
    };
  }
  var DEPRECIATION_KIND = /^odpisy$/i;
  var NON_DEDUCTIBLE_KIND = /^odpis.*(nen[ií] možn|nelze|nie je možn|neuplatn)/i;
  var ASSETS_AMOUNT_PATTERN = /pen[ěe]žn[ií] suma|peňažná suma/i;
  var KIND_PATTERN = /^druh$/i;
  var ASSETS_HEADER_SCAN_ROWS = 10;
  function readDepreciationRows(values) {
    const isHeaderRow = (row) => row.map(normalizeHeader).some((h) => ASSETS_AMOUNT_PATTERN.test(h) || KIND_PATTERN.test(h));
    const headerIndex = values.slice(0, ASSETS_HEADER_SCAN_ROWS).findIndex(isHeaderRow);
    if (headerIndex === -1) return { ok: false, missingHeaders: [ASSETS.headers.amount, ASSETS.headers.kind] };
    const headerRow = values[headerIndex] ?? [];
    const headers = headerRow.map(normalizeHeader);
    const kind = headers.findIndex((h) => KIND_PATTERN.test(h));
    const named = headers.findIndex((h) => ASSETS_AMOUNT_PATTERN.test(h));
    const amount = named !== -1 ? named : headers.findIndex((h) => AMOUNT_HEADER_PATTERN.test(h));
    const date = detectPaymentDateColumn(headerRow);
    const missingHeaders = [
      ...date === null ? [TAX_DATE_HEADER] : [],
      ...amount === -1 ? [ASSETS.headers.amount] : [],
      ...kind === -1 ? [ASSETS.headers.kind] : []
    ];
    if (date === null || amount === -1 || kind === -1) return { ok: false, missingHeaders };
    const property = detectPropertyColumn(headerRow);
    const entries = [];
    const skipped = [];
    values.slice(headerIndex + 1).forEach((row, i) => {
      const rowNumber = headerIndex + 2 + i;
      const kindText = normalizeHeader(row[kind]);
      const bucket = NON_DEDUCTIBLE_KIND.test(kindText) ? "nonTaxableExpenses" : DEPRECIATION_KIND.test(kindText) ? "closingExpenses" : null;
      if (bucket === null) return;
      const iso = parseDate(row[date]);
      const year = iso === null ? null : parts(iso).year;
      const value = parseAmount(row[amount]);
      if (year === null) skipped.push({ rowNumber, year, reason: "no-date" });
      else if (value === null || value === 0) skipped.push({ rowNumber, year, reason: "no-amount" });
      else entries.push({ rowNumber, year, property: property === null ? "" : normalizeHeader(row[property]), bucket, amount: value, source: "assets" });
    });
    const negative = entries.filter((e) => e.amount < 0).length;
    const turn = negative > entries.length - negative;
    return {
      ok: true,
      headerRowNumber: headerIndex + 1,
      entries: turn ? entries.map((e) => ({ ...e, amount: -e.amount })) : entries,
      skipped,
      hasPropertyColumn: property !== null
    };
  }
  function taxYears(entries) {
    return [...new Set(entries.map((e) => e.year))].sort((a, b) => b - a);
  }
  var round = (value) => Math.round(value * 100) / 100;
  function emptyTotals() {
    return { taxableIncome: 0, nonTaxableIncome: 0, taxableExpenses: 0, closingExpenses: 0, nonTaxableExpenses: 0, taxResult: 0 };
  }
  function withResult(t) {
    return { ...t, taxResult: round(t.taxableIncome - t.taxableExpenses - t.closingExpenses) };
  }
  function compareWithFlatRate(income, actualExpenses) {
    const uncapped = round(Math.max(0, income) * FLAT_RATE_RENTAL.rate);
    const flatRateExpenses = Math.min(uncapped, FLAT_RATE_RENTAL.cap);
    const actualBase = round(income - actualExpenses);
    const flatRateBase = round(income - flatRateExpenses);
    const better = actualBase < flatRateBase ? "actual" : flatRateBase < actualBase ? "flat-rate" : "equal";
    return {
      income,
      actualExpenses,
      flatRateExpenses,
      capped: uncapped > FLAT_RATE_RENTAL.cap,
      actualBase,
      flatRateBase,
      better,
      difference: round(Math.abs(actualBase - flatRateBase))
    };
  }
  var byPropertyName = (a, b) => a.property === "" !== (b.property === "") ? a.property === "" ? 1 : -1 : a.property.localeCompare(b.property, "cs");
  function depreciationSources(entries) {
    if (!entries.some((e) => e.source === "assets")) return null;
    const empty = (property) => ({ property, closingRows: 0, assets: 0, assetsNonDeductible: 0 });
    const byProperty = /* @__PURE__ */ new Map();
    const total = empty("");
    for (const e of entries) {
      const key = e.source === "assets" ? e.bucket === "closingExpenses" ? "assets" : "assetsNonDeductible" : e.bucket === "closingExpenses" ? "closingRows" : null;
      if (key === null) continue;
      const row = byProperty.get(e.property) ?? empty(e.property);
      row[key] = round(row[key] + e.amount);
      total[key] = round(total[key] + e.amount);
      byProperty.set(e.property, row);
    }
    return { properties: [...byProperty.values()].sort(byPropertyName), total };
  }
  function taxOverview(entries, year) {
    const inYear = entries.filter((e) => e.year === year);
    const byProperty = /* @__PURE__ */ new Map();
    const total = emptyTotals();
    for (const e of inYear) {
      const totals = byProperty.get(e.property) ?? emptyTotals();
      totals[e.bucket] = round(totals[e.bucket] + e.amount);
      total[e.bucket] = round(total[e.bucket] + e.amount);
      byProperty.set(e.property, totals);
    }
    const properties = [...byProperty.entries()].map(([property, totals]) => ({ property, totals: withResult(totals) })).sort(byPropertyName);
    const sum = withResult(total);
    return {
      year,
      properties,
      total: sum,
      comparison: compareWithFlatRate(sum.taxableIncome, round(sum.taxableExpenses + sum.closingExpenses)),
      depreciation: depreciationSources(inYear)
    };
  }

  // packages/rules/src/validation.ts
  function readDueDateExceptions(values) {
    const lookup2 = findColumns(values[0] ?? [], DUE_DATE_EXCEPTIONS.headers);
    if (!lookup2.ok) return [];
    const { documentNumber, dueDate } = lookup2.columns;
    return values.slice(1).map((row) => ({ documentNumber: normalizeHeader(row[documentNumber.index]), dueDate: normalizeHeader(row[dueDate.index]) })).filter((e) => e.documentNumber !== "" && e.dueDate !== "");
  }
  function namedRangesFor(sheet) {
    const { definition } = DEPENDENT_SHEETS[sheet];
    const names = "taxCategoryRangeByDocumentType" in definition ? [...Object.values(definition.taxCategoryRangeByDocumentType), ...Object.values(definition.transactionTypeRangeByTaxCategoryCode)] : definition.dependentColumns.flatMap((c) => Object.values(c.rangeNameByItemType));
    return [...new Set(names)];
  }
  var isEmpty2 = (v) => normalizeHeader(v) === "";
  function validateRows(sheet, headerRow, dataRows, lists, rootValues, firstDataRowNumber, exceptions = []) {
    const { definition, rootKey } = DEPENDENT_SHEETS[sheet];
    const changesFor = DEPENDENT_SHEETS[sheet].changes;
    const headers = definition.headers;
    const lookup2 = findColumns(headerRow, headers);
    if (!lookup2.ok) return lookup2;
    const columns = lookup2.columns;
    const extra = sheet === "receivablesPayables" ? detectExtraColumns(headerRow) : null;
    const numberColumn = findOptionalColumn(headerRow, DUE_DATE_EXCEPTIONS.headers.documentNumber);
    const rows = dataRows.map((row, i) => {
      const issues = [];
      const value = (key) => normalizeHeader(row[columns[key].index]);
      const root = value(rootKey);
      if (root !== "" && rootValues && !rootValues.includes(root)) {
        issues.push({ kind: "not-allowed", columnKey: rootKey, header: headers[rootKey], value: root, allowed: [...rootValues] });
      }
      const queue = [rootKey];
      const seen = /* @__PURE__ */ new Set();
      const checked = /* @__PURE__ */ new Set([rootKey]);
      while (queue.length > 0) {
        const parent = queue.shift();
        if (seen.has(parent)) continue;
        seen.add(parent);
        const parentValue = value(parent);
        for (const change of changesFor(parent, parentValue)) {
          const child = change.columnKey;
          checked.add(child);
          const childValue = value(child);
          if (change.kind === "range") {
            const allowed = lists.get(change.rangeName);
            if (childValue === "") issues.push({ kind: "missing", columnKey: child, header: headers[child] });
            else if (allowed && !allowed.includes(childValue)) {
              issues.push({ kind: "not-allowed", columnKey: child, header: headers[child], value: childValue, allowed: [...allowed] });
            }
          }
          queue.push(child);
        }
      }
      if (root === "") {
        for (const key of Object.keys(headers)) {
          if (key !== rootKey && !isEmpty2(row[columns[key].index])) {
            issues.push({ kind: "missing-parent", columnKey: key, header: headers[key], value: value(key), parentHeader: headers[rootKey] });
          }
        }
      }
      if (extra) {
        const at = (index) => index === null ? null : row[index];
        const due = at(extra.dueDate);
        if (extra.dueDate !== null && !isEmpty2(due) && parseDate(due) === null) {
          const text = normalizeHeader(due);
          const documentNumber = numberColumn === null ? "" : normalizeHeader(row[numberColumn]);
          if (!exceptions.some((e) => e.documentNumber === documentNumber && e.dueDate === text)) {
            issues.push({ kind: "not-a-date", header: normalizeHeader(headerRow[extra.dueDate]), value: text, documentNumber });
          }
        }
        const amount = at(extra.amount);
        if (extra.amount !== null && !isEmpty2(amount) && parseAmount(amount) === null) {
          issues.push({ kind: "not-a-number", header: normalizeHeader(headerRow[extra.amount]), value: normalizeHeader(amount) });
        }
      }
      return { rowNumber: firstDataRowNumber + i, issues };
    });
    return { ok: true, rows };
  }
  return __toCommonJS(index_exports);
})();

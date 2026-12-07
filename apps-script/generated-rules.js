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
    DEFAULT_DUE_DAY: () => DEFAULT_DUE_DAY,
    DEFAULT_GRACE_DAYS: () => DEFAULT_GRACE_DAYS,
    DEFAULT_HEADER_ROW_NUMBER: () => DEFAULT_HEADER_ROW_NUMBER,
    DEPENDENT_SHEETS: () => DEPENDENT_SHEETS,
    DUE_DAY_RANGE: () => DUE_DAY_RANGE,
    DUE_MONTH_RANGE: () => DUE_MONTH_RANGE,
    GRACE_DAYS_RANGE: () => GRACE_DAYS_RANGE,
    INCOME_EXPENSES: () => INCOME_EXPENSES,
    LISTS: () => LISTS,
    PERIODS: () => PERIODS,
    RECEIVABLE: () => RECEIVABLE,
    RECEIVABLES_PAYABLES: () => RECEIVABLES_PAYABLES,
    REJECTED: () => REJECTED,
    addDays: () => addDays,
    canDeleteListItem: () => canDeleteListItem,
    checkOverdue: () => checkOverdue,
    columnNumberToLetter: () => columnNumberToLetter,
    daysBetween: () => daysBetween,
    daysInMonth: () => daysInMonth,
    definitionToRow: () => definitionToRow,
    definitionToSheetRow: () => definitionToSheetRow,
    detectExtraColumns: () => detectExtraColumns,
    draftNotice: () => draftNotice,
    draftPush: () => draftPush,
    dueDateInPeriod: () => dueDateInPeriod,
    finalDependentRanges: () => finalDependentRanges,
    findColumns: () => findColumns,
    formatAmountCs: () => formatAmountCs,
    formatDateCs: () => formatDateCs,
    fromSheetsSerial: () => fromSheetsSerial,
    incomeExpensesChanges: () => incomeExpensesChanges,
    isEmailAddress: () => isEmailAddress,
    isIsoDate: () => isIsoDate,
    isPeriodKey: () => isPeriodKey,
    isRejectedState: () => isRejectedState,
    listItemIssue: () => listItemIssue,
    monthIndex: () => monthIndex,
    namedRangesFor: () => namedRangesFor,
    normalizeHeader: () => normalizeHeader,
    overduePush: () => overduePush,
    ownerAlert: () => ownerAlert,
    parseAmount: () => parseAmount,
    parseDate: () => parseDate,
    parseDefinitionInput: () => parseDefinitionInput,
    parsePaid: () => parsePaid,
    parts: () => parts,
    periodFromText: () => periodFromText,
    periodKey: () => periodKey,
    problemPush: () => problemPush,
    proposeAlerts: () => proposeAlerts,
    proposeRecurring: () => proposeRecurring,
    readDefinitions: () => readDefinitions,
    readReceivables: () => readReceivables,
    receivablesPayablesChanges: () => receivablesPayablesChanges,
    rejectionToSheetRow: () => rejectionToSheetRow,
    repeatRowValues: () => repeatRowValues,
    shiftDateText: () => shiftDateText,
    telegramMessage: () => telegramMessage,
    tenantDraft: () => tenantDraft,
    testEmail: () => testEmail,
    testPush: () => testPush,
    toIso: () => toIso,
    validateRows: () => validateRows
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
  var LISTS = {
    sheetName: "Seznamy",
    headerRowNumber: 1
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
      // The tenant's address for the reminder draft (ADR-0010). May be empty: then no draft is made.
      tenantEmail: "E-mail nájemce",
      itemSubtype: "Typ pohledávky",
      amount: "Částka",
      period: "Opakování",
      dueDay: "Den splatnosti",
      dueMonth: "Měsíc splatnosti",
      graceDays: "Tolerance (dny)",
      lastAlertedPeriod: "Upozorněno za období",
      note: "Poznámka"
    },
    // Optional columns (ADR-0012): a sheet without them still works. "Stav" marks a dismissed
    // proposal ("zamítnuto"); empty means a definition the owner approved.
    optionalHeaders: {
      state: "Stav"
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
  var EXTRA_PATTERNS = {
    dueDate: /splatn/i,
    amount: /částk|castk|suma|kč/i,
    paid: /uhrazen|zaplacen|úhrad|uhrad|platba/i
  };
  function detectExtraColumns(headerRow) {
    const headers = headerRow.map(normalizeHeader);
    const find = (pattern) => {
      const index = headers.findIndex((h) => pattern.test(h));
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
  function readReceivables(headerRow, dataRows, extra, firstDataRowNumber) {
    const lookup2 = findColumns(headerRow, RECEIVABLES_PAYABLES.headers);
    if (!lookup2.ok) return lookup2;
    const c = lookup2.columns;
    const at = (row, index) => index === null ? null : row[index];
    const rows = [];
    dataRows.forEach((row, i) => {
      if (normalizeHeader(row[c.itemType.index]) !== RECEIVABLE) return;
      rows.push({
        rowNumber: firstDataRowNumber + i,
        counterparty: normalizeHeader(row[c.counterparty.index]),
        itemSubtype: normalizeHeader(row[c.itemSubtype.index]),
        amount: parseAmount(at(row, extra.amount)),
        dueDate: parseDate(at(row, extra.dueDate)),
        paid: parsePaid(at(row, extra.paid))
      });
    });
    return { ok: true, rows };
  }
  var DEFAULT_GRACE_DAYS = 5;
  var MIN_OCCURRENCES = 3;
  function mode(values) {
    const counts = /* @__PURE__ */ new Map();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    let best;
    let bestCount = 0;
    for (const [value, count] of counts) if (count >= bestCount) [best, bestCount] = [value, count];
    return best;
  }
  function proposeRecurring(rows) {
    const groups = /* @__PURE__ */ new Map();
    for (const row of rows) {
      if (!row.dueDate || !row.counterparty) continue;
      const key = `${row.counterparty}\0${row.itemSubtype}`;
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
    return proposals.sort((a, b) => a.counterparty.localeCompare(b.counterparty, "cs") || a.itemSubtype.localeCompare(b.itemSubtype, "cs"));
  }
  var DEFAULT_DUE_DAY = 15;
  function itemKey(d) {
    return `${d.counterparty}\0${d.itemSubtype}`;
  }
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
    return [...pending.values()].map((p) => ({ ...p, tenantEmail: emailOf(p.counterparty) })).sort((a, b) => a.counterparty.localeCompare(b.counterparty, "cs") || a.itemSubtype.localeCompare(b.itemSubtype, "cs"));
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
    const inPeriod = rows.filter(
      (r) => r.counterparty === definition.counterparty && r.itemSubtype === definition.itemSubtype && r.dueDate !== null && periodKey(definition.period, r.dueDate) === key
    );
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
    const definitions = [];
    const rejected = [];
    dataRows.forEach((row, i) => {
      const rowNumber = ALERTS.headerRowNumber + 1 + i;
      const counterparty = normalizeHeader(row[c.counterparty.index]);
      if (stateIndex !== -1 && isRejectedState(row[stateIndex])) {
        if (counterparty) rejected.push({ rowNumber, counterparty, itemSubtype: normalizeHeader(row[c.itemSubtype.index]) });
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
  var ALERT_HEADER_ROW = [...ALERT_COLUMN_ORDER.map((k) => ALERTS.headers[k]), ALERTS.optionalHeaders.state];
  function definitionToSheetRow(headerRow, d) {
    const lookup2 = findColumns(headerRow, ALERTS.headers);
    if (!lookup2.ok) return null;
    const values = definitionToRow(d);
    const row = Array.from({ length: Math.max(...ALERT_COLUMN_ORDER.map((k) => lookup2.columns[k].number)) }, () => "");
    ALERT_COLUMN_ORDER.forEach((key, i) => row[lookup2.columns[key].index] = values[i]);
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
  function wholeNumber(text, range) {
    const value = parseAmount(text);
    return value !== null && Number.isInteger(value) && value >= range.min && value <= range.max ? value : null;
  }
  function parseDefinitionInput(input, existing = [], ownRowNumber = null) {
    const errors = {};
    const counterparty = normalizeHeader(input.counterparty);
    const tenantEmail = normalizeHeader(input.tenantEmail);
    const itemSubtype = normalizeHeader(input.itemSubtype);
    const amount = input.amount.trim() === "" ? null : parseAmount(input.amount);
    const dueDay = wholeNumber(input.dueDay, DUE_DAY_RANGE);
    const dueMonth = input.period === "monthly" ? null : wholeNumber(input.dueMonth, DUE_MONTH_RANGE);
    const graceDays = wholeNumber(input.graceDays, GRACE_DAYS_RANGE);
    const lastAlertedPeriod = input.lastAlertedPeriod.trim();
    if (!counterparty) errors.counterparty = { code: "required" };
    if (tenantEmail && !isEmailAddress(tenantEmail)) errors.tenantEmail = { code: "email" };
    if (!itemSubtype) errors.itemSubtype = { code: "required" };
    if (input.amount.trim() !== "" && amount === null) errors.amount = { code: "amount" };
    if (dueDay === null) errors.dueDay = { code: "number", ...DUE_DAY_RANGE };
    if (input.period !== "monthly" && dueMonth === null) errors.dueMonth = { code: "number", ...DUE_MONTH_RANGE };
    if (graceDays === null) errors.graceDays = { code: "number", ...GRACE_DAYS_RANGE };
    if (lastAlertedPeriod && !isPeriodKey(input.period, lastAlertedPeriod)) errors.lastAlertedPeriod = { code: "period-format", period: input.period };
    const duplicate = existing.find((d) => d.counterparty === counterparty && d.itemSubtype === itemSubtype && d.rowNumber !== ownRowNumber);
    if (counterparty && itemSubtype && duplicate) {
      errors.counterparty = { code: duplicate.rejected ? "rejected" : "duplicate", tenant: counterparty, type: itemSubtype };
    }
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    return {
      ok: true,
      definition: {
        active: input.active,
        counterparty,
        tenantEmail,
        itemSubtype,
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
  function describe(definition) {
    const amount = definition.amount === null ? "" : `, ${formatAmountCs(definition.amount)}`;
    return `${definition.itemSubtype} (${PERIODS[definition.period]}${amount})`;
  }
  function ownerAlert(definition, result, context) {
    const recorded = result.row ? `Pohledávka je v listu „Pohledávky a závazky“ na řádku ${result.row.rowNumber} a není označená jako uhrazená.` : `Pohledávka za toto období v listu „Pohledávky a závazky“ chybí, takže úhradu nelze ověřit.`;
    const draft = context.tenantEmail ? `Koncept e-mailu nájemci (${context.tenantEmail}) je připravený v Gmailu; dostanete o něm zvláštní zprávu.` : `Koncept e-mailu nájemci připravený není: v listu „${ALERTS.sheetName}“ ve sloupci „${ALERTS.headers.tenantEmail}“ chybí jeho platná e-mailová adresa.`;
    return {
      subject: `Platba po splatnosti: ${definition.counterparty}, ${definition.itemSubtype} ${result.periodKey}`,
      body: [
        `Nájemce: ${definition.counterparty}`,
        `Platba: ${describe(definition)}`,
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
    const amount = definition.amount === null ? "" : ` ve výši ${formatAmountCs(definition.amount)}`;
    return {
      subject: `Připomenutí platby: ${definition.itemSubtype} za ${result.periodKey}`,
      body: [
        "Dobrý den,",
        "",
        `dovoluji si připomenout platbu ${definition.itemSubtype.toLocaleLowerCase("cs")} za období ${result.periodKey}${amount}, která byla splatná ${formatDateCs(result.dueDate)}. K dnešnímu dni ji neevidujeme.`,
        "",
        "Prosím o její úhradu. Pokud jste platbu již odeslali, dejte mi prosím vědět a tuto zprávu považujte za bezpředmětnou.",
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
  function overduePush(definition, result, context) {
    const what = context.details ? `${definition.counterparty}: ${describe(definition)}` : "Jedna z hlídaných plateb";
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
  function problemPush(message) {
    return { emoji: "🚨", title: "Kontrola plateb neproběhla", message, silent: false };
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
    return values.map((value, index) => {
      if (formulas[index] === true) return "";
      if (index === paid || DOCUMENT_NUMBER.test(normalizeHeader(headers[index]))) return "";
      return shiftDateText(value, 1) ?? value;
    });
  }

  // packages/rules/src/validation.ts
  function namedRangesFor(sheet) {
    const { definition } = DEPENDENT_SHEETS[sheet];
    const names = "taxCategoryRangeByDocumentType" in definition ? [...Object.values(definition.taxCategoryRangeByDocumentType), ...Object.values(definition.transactionTypeRangeByTaxCategoryCode)] : definition.dependentColumns.flatMap((c) => Object.values(c.rangeNameByItemType));
    return [...new Set(names)];
  }
  var isEmpty2 = (v) => normalizeHeader(v) === "";
  function validateRows(sheet, headerRow, dataRows, lists, rootValues, firstDataRowNumber) {
    const { definition, rootKey } = DEPENDENT_SHEETS[sheet];
    const changesFor = DEPENDENT_SHEETS[sheet].changes;
    const headers = definition.headers;
    const lookup2 = findColumns(headerRow, headers);
    if (!lookup2.ok) return lookup2;
    const columns = lookup2.columns;
    const extra = sheet === "receivablesPayables" ? detectExtraColumns(headerRow) : null;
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
          issues.push({ kind: "not-a-date", header: normalizeHeader(headerRow[extra.dueDate]), value: normalizeHeader(due) });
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

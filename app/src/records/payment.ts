// "Uhrazeno" (SCN-TEMPLATE-PAID, SCN-PAY-FORM): the payment of a receivable or liability goes into
// "Příjmy a výdaje", then its row is marked as paid, or partly paid.
import {
  INCOME_EXPENSES,
  type RecordedItem,
  type SavedTemplate,
  TEMPLATES,
  amountDue,
  amountText,
  columnNumberToLetter,
  detectExtraColumns,
  detectPaymentDateColumn,
  formatAmountCs,
  guessPaymentMapping,
  lastPaymentAccount,
  paidRowCells,
  parseDate,
  paymentAmountOf,
  paymentRowValues,
  sheetDate,
  templateOf,
} from "@home-finance/rules";
import { type Ref, computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import type { Prefill } from "../components/RowForm.vue";
import { sameRow } from "../google/rows";
import { a1Range, getRowFormulas, getValues, updateCells } from "../google/sheets";
import { useSession } from "../session";
import { type SavedTemplates, loadItems, loadPayments, loadTemplateLists, loadTemplates, updateTemplate } from "../templates/templatesData";
import type { RecordList, Row } from "./recordList";

// `enabled`: whether the list is "Pohledávky a závazky"; only its rows can be paid.
export function usePayment(
  { sheetName, headers, rows, status, stale, load, closeForms }: RecordList,
  options: { enabled: Readonly<Ref<boolean>>; itemOf: (row: Row) => RecordedItem | null; warnOfDropdowns: (sheet: string, row: number) => void },
) {
  const { itemOf, warnOfDropdowns } = options;
  const { t } = useI18n();
  const { spreadsheet, run, withToken } = useSession();

  // A payment written into "Příjmy a výdaje" whose receivable or liability is not marked: shown until the
  // next action, also after loading, so the owner does not enter the payment again.
  const unmarked = ref<string | null>(null);
  // "Uhrazeno": the receivable or liability being paid, and the "Příjmy a výdaje" form for its payment.
  const paying = ref<{ row: Row; headers: string[]; prefill: Prefill; saved: SavedTemplates; template: SavedTemplate | null } | null>(null);

  const paidColumn = computed(() => (options.enabled.value ? detectExtraColumns(headers.value).paid : null));
  // Also on a partly paid row, for the rest.
  const canPay = (row: Row) => paidColumn.value !== null && itemOf(row)?.paid === false;

  // "Uhrazeno": opens the add form of "Příjmy a výdaje" prefilled with the payment (paymentRowValues):
  // today's date, the amount due, and the income or expense side from the item's template, or guessed
  // from the lists without one. Saving it also writes the payment to this row (onPaid).
  function startPay(row: Row) {
    const item = itemOf(row);
    if (!spreadsheet.value || !item) return;
    closeForms();
    status.value = null;
    const id = spreadsheet.value.id;
    void run(async () => {
      const payments = await loadPayments(withToken, id);
      const saved = await loadTemplates(withToken, id);
      const template = templateOf(item, saved.templates);
      const mapping = template ?? guessPaymentMapping(item.itemType, item.itemSubtype, await loadTemplateLists(withToken, id));
      const all = await loadItems(withToken, id);
      const account = template?.account || lastPaymentAccount(payments.header, payments.rows, "items" in all ? all.items : [], item);
      paying.value = {
        row,
        headers: payments.header,
        saved,
        template,
        prefill: {
          title: t("pay.title", { row: row.rowNumber }),
          hint: t("pay.hint", { sheet: INCOME_EXPENSES.sheetName }),
          values: paymentRowValues(payments.header, item, mapping, parseDate(new Date())!, account),
          payment: { amount: amountText(amountDue(item)) },
        },
      };
    });
  }

  // After the payment row is saved: the paid column of the receivable gets the payment's date, if
  // the row still holds what was shown.
  function onPaid(incomeRowNumber: number, values: string[], dropdownsSet: boolean) {
    const target = paying.value;
    if (!target || !spreadsheet.value || paidColumn.value === null) return;
    const id = spreadsheet.value.id;
    const dateIndex = detectPaymentDateColumn(target.headers);
    const paidOn = (dateIndex === null ? "" : values[dateIndex]) || sheetDate(parseDate(new Date())!);
    closeForms();
    // The row may be written before the sign-in expires.
    stale.value = true;
    void run(async () => {
      // Until the row is marked, any error leaves a payment without its receivable or liability.
      unmarked.value = t("pay.unmarked", { row: target.row.rowNumber, incomeRow: incomeRowNumber });
      const [current = []] = await withToken((accessToken) =>
        getValues(accessToken, id, a1Range(sheetName.value, `A${target.row.rowNumber}:ZZ${target.row.rowNumber}`)),
      );
      if (!sameRow(current, target.row.cells)) {
        unmarked.value = t("pay.conflict", { row: target.row.rowNumber, incomeRow: incomeRowNumber });
        await load();
        return;
      }
      const formulas = await withToken((accessToken) => getRowFormulas(accessToken, id, sheetName.value, target.row.rowNumber));
      const isFormula = headers.value.map((_, i) => (formulas[i] ?? "").startsWith("="));
      const cells = paidRowCells(headers.value, target.row.cells, paidOn, paymentAmountOf(target.headers, values), isFormula).map(({ index, value }) => ({
        range: a1Range(sheetName.value, `${columnNumberToLetter(index + 1)}${target.row.rowNumber}`),
        value,
      }));
      await withToken((accessToken) => updateCells(accessToken, id, cells));
      unmarked.value = null;
      // The template remembers the account used, for the next payment. Only a convenience: when it
      // fails, the payment is complete all the same.
      const account = values[target.headers.indexOf(TEMPLATES.extraHeaders.account)] ?? "";
      const { template, saved } = target;
      if (template && account && account !== template.account) {
        await updateTemplate(withToken, id, saved.header, template, { ...template, account }).catch(() => {});
      }
      await load();
      // Read from the sheet again, as the shortfall may be a formula.
      const paidRow = rows.value.find((row) => row.rowNumber === target.row.rowNumber);
      const remaining = paidRow && itemOf(paidRow)?.remaining;
      const params = { row: target.row.rowNumber, incomeRow: incomeRowNumber, date: paidOn };
      status.value = remaining === undefined ? t("pay.done", params) : t("pay.donePartly", { ...params, remaining: formatAmountCs(remaining) });
      if (!dropdownsSet) warnOfDropdowns(INCOME_EXPENSES.sheetName, incomeRowNumber);
    });
  }

  function close() {
    paying.value = null;
    unmarked.value = null;
  }

  return { paying, unmarked, canPay, startPay, onPaid, close };
}

// Deleting records after a confirmation: one (SCN-DELETE-ROW), or all selected at once (SCN-BULK-DELETE).
import { type Ref, ref } from "vue";
import { useI18n } from "vue-i18n";
import { a1Range, deleteRow, deleteRows, getValues } from "../google/sheets";
import { sameRow } from "../google/rows";
import { useSession } from "../session";
import type { RecordList, Row } from "./recordList";

// `selected`: the row numbers of the selected records.
export function useDeletion({ sheetName, rows, sheetId, status, problem, load, closeForms }: RecordList, selected: Readonly<Ref<readonly number[]>>) {
  const { t } = useI18n();
  const { spreadsheet, run, withToken } = useSession();

  const confirmDelete = ref<Row | null>(null);
  // The selected rows to delete, in the order of the list, while their deletion awaits confirmation.
  const confirmBulk = ref<Row[] | null>(null);

  function startDelete(row: Row) {
    closeForms();
    status.value = null;
    confirmDelete.value = row;
  }

  function doDelete() {
    const row = confirmDelete.value;
    if (!row || !spreadsheet.value || sheetId.value === null) return;
    const id = spreadsheet.value.id;
    const targetSheetId = sheetId.value;
    void run(async () => {
      // Delete only if the row still holds what the user saw; otherwise it may be another row by now.
      const [current = []] = await withToken((accessToken) => getValues(accessToken, id, a1Range(sheetName.value, `A${row.rowNumber}:ZZ${row.rowNumber}`)));
      if (!sameRow(current, row.cells)) {
        status.value = null;
        problem.value = t("form.conflict", { row: row.rowNumber });
        confirmDelete.value = null;
        return;
      }
      await withToken((accessToken) => deleteRow(accessToken, id, targetSheetId, row.rowNumber));
      confirmDelete.value = null;
      await load();
      status.value = t("list.deleted", { row: row.rowNumber });
    });
  }

  function startBulkDelete() {
    closeForms();
    status.value = null;
    const chosen = new Set(selected.value);
    confirmBulk.value = rows.value.filter((row) => chosen.has(row.rowNumber));
  }

  // Deletes the selected rows in one request, only if every one of them still holds what the user
  // saw; otherwise nothing is deleted and the list is loaded again.
  function doBulkDelete() {
    const chosen = confirmBulk.value;
    if (!chosen || chosen.length === 0 || !spreadsheet.value || sheetId.value === null) return;
    const id = spreadsheet.value.id;
    const targetSheetId = sheetId.value;
    const numbers = chosen.map((row) => row.rowNumber);
    const first = Math.min(...numbers);
    const last = Math.max(...numbers);
    void run(async () => {
      const current = await withToken((accessToken) => getValues(accessToken, id, a1Range(sheetName.value, `A${first}:ZZ${last}`)));
      const changed = chosen.filter((row) => !sameRow(current[row.rowNumber - first] ?? [], row.cells)).map((row) => row.rowNumber);
      confirmBulk.value = null;
      if (changed.length > 0) {
        await load();
        problem.value = t("list.bulkConflict", { rows: changed.join(", ") });
        return;
      }
      await withToken((accessToken) => deleteRows(accessToken, id, targetSheetId, numbers));
      await load();
      status.value = t("list.bulkDeleted", { rows: numbers.join(", ") });
    });
  }

  function close() {
    confirmDelete.value = null;
    confirmBulk.value = null;
  }

  return { confirmDelete, confirmBulk, startDelete, doDelete, startBulkDelete, doBulkDelete, close };
}

// What the operations on a list of records share (views/SheetListView.vue): the list as it was loaded,
// where to say what happened, and how to load it again.
import type { Ref } from "vue";

export type Row = { rowNumber: number; cells: string[] };

export type RecordList = {
  sheetName: Readonly<Ref<string>>;
  headers: Readonly<Ref<string[]>>;
  rows: Readonly<Ref<Row[]>>;
  // Null until it is read: rows are deleted by it.
  sheetId: Readonly<Ref<number | null>>;
  status: Ref<string | null>;
  // Cleared by loading.
  problem: Ref<string | null>;
  // Set when the sheet may change before the sign-in expires (session.ts, useReloadAfterSignIn).
  stale: Ref<boolean>;
  load: () => Promise<void> | undefined;
  // Closes every form and confirmation of the page, so only one is open.
  closeForms: () => void;
};

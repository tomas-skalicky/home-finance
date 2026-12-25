// @vitest-environment happy-dom
// The row form on its own, with the calls to Google replaced: which requests it sends, and what it does
// when one of them fails. The end-to-end tests check it together with the sheet.
import { INCOME_EXPENSES } from "@home-finance/rules";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { SheetsApiError } from "../errors";
import { i18n, setLocale } from "../i18n";
import RowForm, { type EditTarget } from "./RowForm.vue";

const google = vi.hoisted(() => ({
  appendRow: vi.fn(),
  batchUpdate: vi.fn(),
  getRangeLists: vi.fn(),
  getSheetInfo: vi.fn(),
  getValues: vi.fn(),
  updateCells: vi.fn(),
}));
vi.mock("../google/sheets", async (original) => ({ ...(await original<object>()), ...google }));

const session = vi.hoisted(() => ({ errors: [] as unknown[] }));
vi.mock("../session", () => ({
  useSession: () => ({
    spreadsheet: ref({ id: "sheet", name: "Demo" }),
    busy: ref(false),
    ready: ref(true),
    run: async (action: () => Promise<void>) => {
      try {
        await action();
      } catch (e) {
        session.errors.push(e);
      }
    },
    withToken: (call: (token: string) => Promise<unknown>) => call("token"),
  }),
}));

const HEADERS = ["Datum", "Druh dokladu", "Daňový / Nedaňový", "Popis transakce", "Částka"];
const LISTS: Record<string, string[]> = {
  bereich__danovy_alebo_nedanovy_prijem: ["PD", "PN"],
  bereich__danovy_alebo_nedanovy_vydaj: ["VD", "VN"],
  bereich__druhy_danovych_prijmov: ["Nájemné"],
  bereich__druhy_danovych_vydavkov: ["Opravy", "Poplatek správci"],
};

async function open(edit?: EditTarget) {
  const form = mount(RowForm, {
    props: { sheet: "incomeExpenses", sheetName: INCOME_EXPENSES.sheetName, headerRowNumber: 3, headers: HEADERS, edit },
    global: { plugins: [i18n] },
  });
  await flushPromises();
  // The field under a header.
  const field = (header: string) =>
    form
      .findAll("label")
      .find((label) => label.find("span").text() === header)!
      .find<HTMLInputElement | HTMLSelectElement>("input, select");
  return {
    form,
    field,
    async fill(values: Record<string, string>) {
      for (const [header, value] of Object.entries(values)) {
        await field(header).setValue(value);
        await flushPromises();
      }
    },
    async save() {
      await form.trigger("submit");
      await flushPromises();
    },
  };
}

const EXPENSE = { Datum: "15. 3. 2026", "Druh dokladu": "Výdaj", "Daňový / Nedaňový": "VD", "Popis transakce": "Opravy", Částka: "1 200,50" };

beforeEach(() => {
  setLocale("cs");
  session.errors = [];
  for (const mock of Object.values(google)) mock.mockReset().mockResolvedValue(undefined);
  google.getSheetInfo.mockResolvedValue({ sheetId: 1, validations: [] });
  google.getRangeLists.mockImplementation((_token: string, _id: string, ranges: string[]) => Promise.resolve(ranges.map((range) => LISTS[range] ?? [])));
  google.appendRow.mockResolvedValue(10);
});

// covers: SCN-ADD-ROW
describe("a new row", () => {
  it("unlocks each dropdown with the one before it, and clears the later ones on a change", async () => {
    const { field, fill } = await open();
    expect(field("Daňový / Nedaňový").element.disabled).toBe(true);
    await fill({ "Druh dokladu": "Výdaj", "Daňový / Nedaňový": "VD", "Popis transakce": "Opravy" });
    await fill({ "Druh dokladu": "Příjem" });
    expect(
      field("Daňový / Nedaňový")
        .findAll("option")
        .map((o) => o.element.value),
    ).toEqual(["", "PD", "PN"]);
    expect(field("Daňový / Nedaňový").element.value).toBe("");
    expect(field("Popis transakce").element.disabled).toBe(true);
  });

  it("writes nothing while a required choice is missing", async () => {
    const { form, fill, save } = await open();
    await fill({ "Druh dokladu": "Výdaj" });
    await save();
    expect(form.find("small.error").text()).toBe("Vyberte hodnotu.");
    expect(google.appendRow).not.toHaveBeenCalled();
  });

  it("writes the values as typed, then sets the dropdowns of the new row", async () => {
    const { form, fill, save } = await open();
    await fill(EXPENSE);
    await save();
    expect(google.appendRow).toHaveBeenCalledWith("token", "sheet", INCOME_EXPENSES.sheetName, 3, Object.values(EXPENSE));
    const [, , requests] = google.batchUpdate.mock.calls[0]!;
    expect(requests.map((r: { setDataValidation: { range: object } }) => r.setDataValidation.range)).toMatchObject([
      { startRowIndex: 9, startColumnIndex: 2 },
      { startRowIndex: 9, startColumnIndex: 3 },
    ]);
    expect(form.emitted("saved")).toEqual([[10, Object.values(EXPENSE), true]]);
  });

  it("counts as saved when only its dropdowns fail; an expired sign-in is still reported", async () => {
    for (const [status, reported] of [
      [429, 0],
      [401, 1],
    ] as const) {
      session.errors = [];
      google.batchUpdate.mockRejectedValue(new SheetsApiError(status, "no", true));
      const { form, fill, save } = await open();
      await fill(EXPENSE);
      await save();
      expect(form.emitted("saved")).toEqual([[10, Object.values(EXPENSE), false]]);
      expect(session.errors).toHaveLength(reported);
    }
  });

  it("stays open when the row could not be written", async () => {
    google.appendRow.mockRejectedValue(new SheetsApiError(503, "no", true));
    const { form, field, fill, save } = await open();
    await fill(EXPENSE);
    await save();
    expect(form.emitted("saved")).toBeUndefined();
    expect(session.errors).toHaveLength(1);
    expect(field("Částka").element.value).toBe("1 200,50");
  });
});

// covers: SCN-EDIT-ROW
describe("an edited row", () => {
  const values = ["15. 3. 2026", "Výdaj", "VD", "Opravy", "1 200,50"];
  const edit = { rowNumber: 7, values, formulas: [false, false, false, false, true] };

  it("writes only the changed cells, never a formula", async () => {
    google.getValues.mockResolvedValue([values]);
    const { form, field, fill, save } = await open(edit);
    expect(field("Částka").element.disabled).toBe(true);
    await fill({ "Popis transakce": "Poplatek správci" });
    await save();
    expect(google.updateCells).toHaveBeenCalledWith("token", "sheet", [{ range: `'${INCOME_EXPENSES.sheetName}'!D7`, value: "Poplatek správci" }]);
    expect(form.emitted("saved")).toHaveLength(1);
  });

  it("writes nothing when the row changed meanwhile", async () => {
    google.getValues.mockResolvedValue([["1. 1. 2026", "Příjem"]]);
    const { form, fill, save } = await open(edit);
    await fill({ "Popis transakce": "Poplatek správci" });
    await save();
    expect(form.find('[role="alert"]').text()).toContain("Řádek 7 se mezitím změnil");
    expect(google.updateCells).not.toHaveBeenCalled();
    expect(form.emitted("saved")).toBeUndefined();
  });
});

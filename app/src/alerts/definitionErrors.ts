// Texts for the problems parseDefinitionInput (@home-finance/rules) finds in an alert definition.
import type { DefinitionError } from "@home-finance/rules";

type Translate = (key: string, params?: Record<string, unknown>) => string;

export function definitionErrorText(t: Translate, error: DefinitionError): string {
  switch (error.code) {
    case "required":
      return t("alerts.form.required");
    case "number":
      return t("alerts.invalidNumber", { min: error.min, max: error.max });
    case "amount":
      return t("alerts.invalidAmount");
    case "email":
      return t("alerts.form.invalidEmail");
    case "period-format":
      return t(`alerts.form.periodFormat.${error.period}`);
    case "duplicate":
      return t("alerts.form.duplicate", { tenant: error.tenant, type: error.type });
    case "rejected":
      return t("alerts.form.rejected", { tenant: error.tenant, type: error.type });
  }
}

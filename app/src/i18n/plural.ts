// Czech and Slovak plurals have three forms: 1, 2–4, and 0 or 5+. Messages with four choices
// read "none | one | few | many".
export function slavicPlural(choice: number, choicesLength: number): number {
  if (choicesLength < 4) return Math.min(Math.abs(choice), choicesLength - 1);
  const n = Math.abs(choice);
  if (n === 0) return 0;
  if (n === 1) return 1;
  if (n >= 2 && n <= 4) return 2;
  return 3;
}

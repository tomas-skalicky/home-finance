import { googleConfigEntries, isSet } from "./config";

export function App() {
  const missing = googleConfigEntries.filter((entry) => !isSet(entry));

  return (
    <main>
      <h1>Domácí finance</h1>
      <p>Daňová evidence pronajímaných nemovitostí. Aplikace je zatím ve vývoji.</p>

      <section aria-labelledby="google-config">
        <h2 id="google-config">Nastavení Google</h2>
        {/* Shows only whether each value is set, never the value itself. */}
        <ul className="config">
          {googleConfigEntries.map((entry) => (
            <li key={entry.key}>
              <span>{entry.label}</span>
              <span className={isSet(entry) ? "ok" : "missing"}>
                {isSet(entry) ? "nastaveno" : "chybí"}
              </span>
            </li>
          ))}
        </ul>
        {missing.length > 0 && (
          <p className="hint">
            Chybějící hodnoty doplňte do souboru <code>app/.env</code> (lokálně) nebo do proměnných
            GitHub Actions (nasazení): {missing.map((entry) => entry.envName).join(", ")}.
          </p>
        )}
      </section>
    </main>
  );
}

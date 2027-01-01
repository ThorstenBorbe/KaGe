import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase/supabaseConfig";
import { useAuth } from "../context/useAuth";
import { MITGLIEDER_GRUPPEN } from "../config/mitgliederGruppen";

const NEU = "neu";

function fullName(person) {
  return [person.vorname, person.nachname].filter(Boolean).join(" ") || "Ohne Namen";
}

// Zusatzangaben helfen, gleichnamige Mitglieder zu unterscheiden
function eintragLabel(m) {
  const datum = m.geburtsdatum ? `geb. ${m.geburtsdatum.slice(0, 10).split("-").reverse().join(".")}` : "";
  const details = [datum, m.wohnort, m.email].filter(Boolean).join(", ");
  return details ? `${fullName(m)} (${details})` : fullName(m);
}

function errorText(error) {
  if (error.code === "PGRST202") {
    return "Die Datenbank ist noch nicht vorbereitet. Bitte supabase_mitglieder_zuordnung.sql im Supabase SQL Editor ausführen.";
  }
  return error.message;
}

export default function FreigabenPage() {
  const { hasRole } = useAuth();
  const [accounts, setAccounts] = useState([]);
  const [mitglieder, setMitglieder] = useState([]);
  const [auswahl, setAuswahl] = useState({}); // uid -> key des Eintrags, NEU oder ""
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyUid, setBusyUid] = useState("");

  const load = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc("mitglieder_zuordnung_liste");
    if (loadError) {
      setError(`Registrierungen konnten nicht geladen werden: ${errorText(loadError)}`);
    } else {
      setAccounts(data?.accounts ?? []);
      setMitglieder(data?.mitglieder ?? []);
      setAuswahl({});
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Vorauswahl nur bei genau einem Treffer; bei mehreren gleichen Namen muss bewusst gewählt werden
  function selectedFor(account) {
    if (auswahl[account.uid] !== undefined) return auswahl[account.uid];
    if (account.vorschlaege.length === 1) return account.vorschlaege[0];
    return account.vorschlaege.length === 0 ? NEU : "";
  }

  async function approve(account) {
    const selected = selectedFor(account);
    const eintrag = mitglieder.find((m) => m.key === selected);
    if (eintrag && !window.confirm(
      `Account ${account.email} mit dem Eintrag "${eintragLabel(eintrag)}" verbinden?\n\n`
      + "Die Person erhält Zugriff auf die dort gespeicherten Daten."
    )) return;

    setBusyUid(account.uid);
    setError("");
    const { error: saveError } = await supabase.rpc("mitglied_freigeben", {
      p_uid: account.uid,
      p_key: eintrag ? eintrag.key : null,
    });
    if (saveError) setError(errorText(saveError));
    else await load();
    setBusyUid("");
  }

  if (!hasRole("praesidium")) {
    return <div style={{ padding: 24 }}>Keine Berechtigung.</div>;
  }

  return (
    <div style={{ padding: 24, maxWidth: 900 }}>
      <h2 style={{ marginTop: 0 }}>Freigaben</h2>
      <p style={{ color: "#6b7280", fontSize: 14 }}>
        Registrierungen, die noch nicht freigegeben oder noch nicht mit ihrem Eintrag in der Mitgliederliste
        verbunden sind. Erst nach der Freigabe sehen Mitglieder Daten in der App.
      </p>
      {error && <p role="alert" style={{ color: "#b91c1c" }}>{error}</p>}
      {loading ? (
        <p>Lade …</p>
      ) : accounts.length === 0 ? (
        !error && <p>Keine offenen Registrierungen.</p>
      ) : (
        accounts.map((account) => {
          const gruppen = MITGLIEDER_GRUPPEN
            .filter((g) => account.eintrag?.[g.column] === true)
            .map((g) => g.label);
          const selected = selectedFor(account);
          const verbinden = selected !== "" && selected !== NEU;
          const disabled = busyUid !== "" || selected === "" || (account.freigabe && !verbinden);
          const vorschlaege = mitglieder.filter((m) => account.vorschlaege.includes(m.key));
          const weitere = mitglieder.filter((m) => !account.vorschlaege.includes(m.key));
          return (
            <div
              key={account.uid}
              style={{
                display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12,
                flexWrap: "wrap", padding: "12px 16px", marginBottom: 10,
                border: "1px solid #e5e7eb", borderRadius: 10, background: "#fff",
              }}
            >
              <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                <div style={{ fontWeight: 700 }}>{fullName(account)}</div>
                <div style={{ fontSize: 13, color: "#4b5563", overflowWrap: "anywhere" }}>{account.email}</div>
                <div style={{ fontSize: 12, color: "#6b7280" }}>
                  Gruppen: {gruppen.length ? gruppen.join(", ") : "keine angegeben"}
                </div>
                {!account.bestaetigt && (
                  <div style={{ fontSize: 12, color: "#b45309" }}>E-Mail-Adresse noch nicht bestätigt</div>
                )}
                {account.freigabe && (
                  <div style={{ fontSize: 12, color: "#b45309" }}>
                    Bereits freigegeben, in der Mitgliederliste gibt es aber einen weiteren Eintrag mit diesem Namen.
                  </div>
                )}
                <label style={{ display: "block", marginTop: 8, fontSize: 13, color: "#374151" }}>
                  Eintrag in der Mitgliederliste
                  <select
                    value={selected}
                    disabled={busyUid !== ""}
                    onChange={(e) => setAuswahl((prev) => ({ ...prev, [account.uid]: e.target.value }))}
                    style={{
                      display: "block", width: "100%", marginTop: 4, padding: "8px 10px", fontSize: 14,
                      border: "1px solid #d1d5db", borderRadius: 8, background: "#fff", color: "#111827",
                    }}
                  >
                    {selected === "" && <option value="">Bitte wählen …</option>}
                    <option value={NEU}>
                      {account.freigabe ? "Nicht verbinden" : "Kein vorhandener Eintrag (neues Mitglied)"}
                    </option>
                    {vorschlaege.length > 0 && (
                      <optgroup label="Gleicher Name">
                        {vorschlaege.map((m) => <option key={m.key} value={m.key}>{eintragLabel(m)}</option>)}
                      </optgroup>
                    )}
                    {weitere.length > 0 && (
                      <optgroup label="Weitere Einträge ohne Account">
                        {weitere.map((m) => <option key={m.key} value={m.key}>{eintragLabel(m)}</option>)}
                      </optgroup>
                    )}
                  </select>
                </label>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() => approve(account)}
                style={{
                  padding: "8px 16px", background: disabled ? "#9ca3af" : "#16a34a", color: "#fff", border: "none",
                  borderRadius: 8, fontWeight: 600, cursor: disabled ? "default" : "pointer",
                }}
              >
                {account.freigabe ? "Verbinden" : verbinden ? "✓ Verbinden und freigeben" : "✓ Freigeben"}
              </button>
            </div>
          );
        })
      )}
      {!loading && mitglieder.length > 0 && (
        <details style={{ marginTop: 20 }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>
            Mitglieder ohne Account ({mitglieder.length})
          </summary>
          <ul style={{ fontSize: 14, color: "#374151" }}>
            {mitglieder.map((m) => <li key={m.key}>{eintragLabel(m)}</li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

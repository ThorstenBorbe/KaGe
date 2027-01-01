import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { supabase } from "../supabase/supabaseConfig";
import { getEigeneTeilnahme, getFahrerHinweis, getFreieVeranstaltungsplaetze } from "../utils/teilnahme";

const MAX_PLAETZE = 50;
const MAX_EXTERNE = 10;
const MAX_NAME = 80;

const overlayStyle = {
  position: "fixed",
  inset: 0,
  background: "rgba(17, 24, 39, 0.6)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "16px",
  zIndex: 1000,
};

const cardStyle = {
  background: "white",
  borderRadius: "16px",
  padding: "24px",
  width: "100%",
  maxWidth: "460px",
  maxHeight: "85vh",
  overflowY: "auto",
  boxSizing: "border-box",
  boxShadow: "0 18px 60px rgba(0,0,0,0.25)",
  textAlign: "left",
};

const optionStyle = {
  display: "flex",
  alignItems: "center",
  gap: "10px",
  minHeight: "44px",
  fontSize: "16px",
  color: "#111827",
  cursor: "pointer",
};

const labelStyle = { display: "block", fontSize: "14px", color: "#374151", fontWeight: 600 };

const inputStyle = {
  display: "block",
  width: "100%",
  marginTop: "6px",
  padding: "10px 12px",
  fontSize: "16px",
  border: "1px solid #d1d5db",
  borderRadius: "8px",
  boxSizing: "border-box",
};

const loeschenStyle = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flex: "0 0 44px",
  height: "44px",
  background: "#fef2f2",
  color: "#b91c1c",
  border: "1px solid #fecaca",
  borderRadius: "8px",
  cursor: "pointer",
};

const abschnittStyle = { borderTop: "1px solid #e5e7eb", marginTop: "8px", paddingTop: "8px" };

const buttonStyle = (primary, disabled) => ({
  background: disabled ? "#e5e7eb" : primary ? "#b91c1c" : "#f3f4f6",
  color: disabled ? "#9ca3af" : primary ? "white" : "#111827",
  border: "none",
  borderRadius: "10px",
  padding: "10px 16px",
  minHeight: "44px",
  fontSize: "14px",
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: disabled ? "not-allowed" : "pointer",
});

function toErrorText(error) {
  // PGRST202: Funktion existiert in Supabase (noch) nicht
  if (error?.code === "PGRST202") {
    return "Die Anmeldung ist in der Datenbank noch nicht eingerichtet. Bitte wende dich an den Admin.";
  }
  return `Speichern fehlgeschlagen: ${error?.message ?? "Unbekannter Fehler"}`;
}

// Komma, Semikolon und Klammern trennen in der Datenbank die Einträge und gehören nicht in Namen
function cleanName(name) {
  return String(name ?? "").replace(/[,;()\s]+/g, " ").trim();
}

const isAnzahl = (wert, max) => Number.isInteger(wert) && wert >= 1 && wert <= max;
const gleicheListe = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function getExterneMeldung(externe) {
  if (externe.length === 0) return "Deine externen Personen sind abgemeldet.";
  return `Von Dir ${externe.length === 1 ? "ist 1 externe Person" : `sind ${externe.length} externe Personen`} angemeldet: ${externe.join(", ")}.`;
}

function getErfolgsmeldung(nimmtTeil, anzahl, warFahrer) {
  if (!nimmtTeil) {
    return warFahrer
      ? "Du hast Dich gerade erfolgreich als Teilnehmer und als Fahrer abgemeldet"
      : "Du hast Dich gerade erfolgreich abgemeldet";
  }
  return anzahl === null
    ? "Du hast Dich gerade erfolgreich als Teilnehmer an der Veranstaltung angemeldet"
    : `Du hast Dich gerade erfolgreich angemeldet und bist auch Fahrer von ${anzahl} ${anzahl === 1 ? "Person" : "Personen"}`;
}

export default function TerminAnmeldungDialog({ termin, untertitel, tableName, teilnahme, ownName, onSaved, onClose }) {
  // Wer nur externe Personen gemeldet hat, nimmt selbst nicht teil
  const startAuswahl = teilnahme.nimmtTeil ? "ja" : teilnahme.externe.length > 0 ? "nein" : "";
  const [auswahl, setAuswahl] = useState(startAuswahl);
  const [faehrt, setFaehrt] = useState(teilnahme.faehrt);
  const [plaetze, setPlaetze] = useState(teilnahme.plaetze);
  const [buergerbus, setBuergerbus] = useState(teilnahme.buergerbus);
  const [mitExternen, setMitExternen] = useState(teilnahme.externe.length > 0);
  const [externAnzahl, setExternAnzahl] = useState(teilnahme.externe.length > 0 ? String(teilnahme.externe.length) : "");
  const [externNamen, setExternNamen] = useState(teilnahme.externe);
  const [erfolg, setErfolg] = useState("");
  const [fahrerHinweis, setFahrerHinweis] = useState("");
  const [kontrolle, setKontrolle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [aktuell, setAktuell] = useState(termin);

  // Belegung beim Öffnen frisch laden: Seit dem Laden des Kalenders können Plätze frei oder belegt worden sein.
  // Die verbindliche Prüfung macht die Datenbank beim Speichern.
  useEffect(() => {
    let mounted = true;
    supabase.from(tableName).select("*").eq("id", termin.id).maybeSingle()
      .then(({ data }) => { if (mounted && data) setAktuell(data); });
    return () => { mounted = false; };
  }, [tableName, termin.id]);

  const anzahlExterne = isAnzahl(Number(externAnzahl), MAX_EXTERNE) ? Number(externAnzahl) : 0;
  const externe = mitExternen
    ? Array.from({ length: anzahlExterne }, (_, index) => cleanName(externNamen[index]))
    : [];
  const externeGeaendert = !gleicheListe(externe, teilnahme.externe) || (mitExternen && anzahlExterne === 0);

  const geloescht = teilnahme.externe.filter((name) => !externe.includes(name));

  function removeExterne(index) {
    const rest = Array.from({ length: anzahlExterne }, (_, i) => externNamen[i] ?? "").filter((_, i) => i !== index);
    setExternNamen(rest);
    setExternAnzahl(rest.length > 0 ? String(rest.length) : "");
    if (rest.length === 0) setMitExternen(false);
    setError("");
  }

  // Bereits angemeldet und nichts umgestellt: Speichern sperren, sonst wuerde man sich
  // statt der gewuenschten Abmeldung unbemerkt noch einmal anmelden.
  const unveraendert = startAuswahl !== ""
    && auswahl === startAuswahl
    && !externeGeaendert
    && (auswahl === "nein" || (faehrt === teilnahme.faehrt
      && (!faehrt || (plaetze === teilnahme.plaetze && buergerbus === teilnahme.buergerbus))));

  // Zusätzliche Personen gegenüber dem gespeicherten Stand; Abmelden geht auch bei voller Veranstaltung
  const frei = getFreieVeranstaltungsplaetze(aktuell);
  const gespeichert = getEigeneTeilnahme(aktuell, ownName);
  const zusaetzlich = (auswahl === "ja" ? 1 : 0) + externe.length
    - (gespeichert.nimmtTeil ? 1 : 0) - gespeichert.externe.length;
  const zuVoll = frei !== null && zusaetzlich > 0 && zusaetzlich > frei;
  const gesperrt = !auswahl || unveraendert || zuVoll || busy;
  const speichernText = auswahl === "nein"
    ? (teilnahme.nimmtTeil || !(mitExternen || externeGeaendert) ? "Jetzt abmelden" : "Speichern")
    : auswahl === "ja" && !teilnahme.nimmtTeil ? "Jetzt anmelden" : "Änderung speichern";

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onClose]);

  async function handleSubmit(event) {
    event.preventDefault();
    const nimmtTeil = auswahl === "ja";
    const anzahl = nimmtTeil && faehrt ? Number(plaetze) : null;
    if (anzahl !== null && !isAnzahl(anzahl, MAX_PLAETZE)) {
      setError(`Bitte gib an, wie viele Leute du mitnehmen kannst (1 bis ${MAX_PLAETZE}).`);
      return;
    }
    if (mitExternen && anzahlExterne === 0) {
      setError(`Bitte gib an, wie viele externe Personen du anmelden möchtest (1 bis ${MAX_EXTERNE}).`);
      return;
    }
    const ohneName = externe.findIndex((name) => /^[-–—\s]*$/.test(name));
    if (ohneName !== -1) {
      setError(`Bitte gib den Namen der ${ohneName + 1}. externen Person ein.`);
      return;
    }

    setBusy(true);
    setError("");
    try {
      const { data, error: saveError } = await supabase.rpc("termin_teilnahme_setzen", {
        p_tabelle: tableName,
        p_termin_id: String(termin.id),
        p_teilnahme: nimmtTeil,
        p_plaetze: anzahl,
        p_buergerbus: anzahl !== null && buergerbus,
        // Ohne Angabe bleiben die gemeldeten externen Personen in der Datenbank unverändert
        ...(externeGeaendert && { p_externe: externe }),
      });
      if (saveError) throw saveError;

      // Kontrolle: Zeile neu aus der Datenbank lesen, statt sich auf die Antwort zu verlassen
      const { data: row, error: readError } = await supabase
        .from(tableName)
        .select("*")
        .eq("id", termin.id)
        .maybeSingle();
      if (readError || !row) {
        const spalten = { Teilnehmer: data.Teilnehmer, Fahrer: data.Fahrer, Externe: data.Externe };
        onSaved(termin.id, spalten);
        setFahrerHinweis(getFahrerHinweis({ ...termin, ...spalten }));
        setKontrolle("Der Stand in der Datenbank konnte nicht kontrolliert werden.");
      } else {
        onSaved(termin.id, row);
        setFahrerHinweis(getFahrerHinweis(row));
        const stand = getEigeneTeilnahme(row, ownName);
        const externeFehlen = externeGeaendert && !gleicheListe(stand.externe, externe);
        if (ownName && (stand.nimmtTeil !== nimmtTeil || stand.faehrt !== (anzahl !== null) || externeFehlen)) {
          console.error("[Terminanmeldung] Abweichung", { termin: termin.id, tableName, ownName, antwort: data, datenbank: row });
          setError(
            `Die Änderung steht nicht in der Datenbank (Termin-Nr. ${termin.id}, Name „${ownName}“). `
            + `Teilnehmer: ${row.Teilnehmer || "–"} | Fahrer: ${row.Fahrer || "–"} | Externe: ${row.Externe || "–"}`
          );
          return;
        }
        setKontrolle(`In der Datenbank geprüft um ${new Date().toLocaleTimeString("de-DE")} Uhr (Termin-Nr. ${termin.id})`);
      }
      const nurExterne = !nimmtTeil && !teilnahme.nimmtTeil && !data.warFahrer && externeGeaendert;
      setErfolg([
        !nurExterne && getErfolgsmeldung(nimmtTeil, anzahl, data.warFahrer),
        (externeGeaendert || externe.length > 0) && getExterneMeldung(externe),
      ].filter(Boolean).join("\n"));
    } catch (err) {
      setError(toErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (erfolg) {
    return (
      <div style={overlayStyle} onClick={onClose}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="anmeldung-erfolg"
          style={{ ...cardStyle, textAlign: "center" }}
          onClick={(event) => event.stopPropagation()}
        >
          <div aria-hidden="true" style={{ color: "#15803d", fontSize: "40px", lineHeight: 1 }}>✓</div>
          <p id="anmeldung-erfolg" role="status" style={{ margin: "12px 0 20px", color: "#111827", fontSize: "16px", lineHeight: 1.5, whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
            {erfolg}
          </p>
          {fahrerHinweis && (
            <p style={{ margin: "0 0 20px", padding: "10px 12px", borderRadius: "8px", background: "#fef3c7", color: "#92400e", fontSize: "14px", fontWeight: 600, lineHeight: 1.5 }}>
              ⚠️ {fahrerHinweis}
            </p>
          )}
          <p style={{ margin: "0 0 20px", color: "#6b7280", fontSize: "13px" }}>{kontrolle}</p>
          <button type="button" autoFocus onClick={onClose} style={buttonStyle(true, false)}>Schließen</button>
        </div>
      </div>
    );
  }

  return (
    <div style={overlayStyle} onClick={() => !busy && onClose()}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="anmeldung-title"
        noValidate
        style={cardStyle}
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <h2 id="anmeldung-title" style={{ margin: "0 0 4px", color: "#b91c1c", fontSize: "20px" }}>
          {termin.Veranstaltung || "Termin"}
        </h2>
        <p style={{ margin: "0 0 16px", color: "#6b7280", fontSize: "14px" }}>{untertitel}</p>
        {frei !== null && (
          <p style={{ margin: "0 0 12px", color: frei > 0 ? "#374151" : "#b91c1c", fontSize: "14px", fontWeight: 600 }}>
            {frei > 0 ? `Noch ${frei} ${frei === 1 ? "Platz" : "Plätze"} frei` : "Die Veranstaltung ist ausgebucht."}
          </p>
        )}
        {teilnahme.nimmtTeil && (
          <p style={{ margin: "0 0 12px", padding: "10px 12px", borderRadius: "8px", background: "#ecfdf5", color: "#065f46", fontSize: "14px", lineHeight: 1.5 }}>
            Du bist angemeldet. Zum Abmelden wähle „Ich nehme nicht teil“.
          </p>
        )}

        <label style={optionStyle}>
          <input type="radio" name="teilnahme" checked={auswahl === "ja"} onChange={() => setAuswahl("ja")} />
          Ich nehme teil
        </label>
        <label style={optionStyle}>
          <input type="radio" name="teilnahme" checked={auswahl === "nein"} onChange={() => setAuswahl("nein")} />
          Ich nehme nicht teil
        </label>

        {auswahl === "ja" && (
          <div style={abschnittStyle}>
            <label style={optionStyle}>
              <input type="checkbox" checked={faehrt} onChange={(event) => setFaehrt(event.target.checked)} />
              Ich würde fahren
            </label>
            {faehrt && (
              <>
                <label style={labelStyle}>
                  Wie viele Leute kannst du mitnehmen?
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max={MAX_PLAETZE}
                    value={plaetze}
                    onChange={(event) => setPlaetze(event.target.value)}
                    style={inputStyle}
                  />
                </label>
                <label style={optionStyle}>
                  <input type="checkbox" checked={buergerbus} onChange={(event) => setBuergerbus(event.target.checked)} />
                  Bürgerbus
                </label>
              </>
            )}
          </div>
        )}

        <div style={abschnittStyle}>
          <label style={optionStyle}>
            <input
              type="checkbox"
              checked={mitExternen}
              disabled={!ownName}
              onChange={(event) => setMitExternen(event.target.checked)}
            />
            Externe Person hinzufügen
          </label>
          {mitExternen && (
            <>
              <label style={labelStyle}>
                Anzahl der externen Personen
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max={MAX_EXTERNE}
                  value={externAnzahl}
                  onChange={(event) => setExternAnzahl(event.target.value)}
                  style={inputStyle}
                />
              </label>
              {externe.map((_, index) => (
                <div key={index} style={{ display: "flex", alignItems: "flex-end", gap: "8px", marginTop: "12px" }}>
                  <label style={{ ...labelStyle, flex: 1, minWidth: 0 }}>
                    {index + 1}. externe Person
                    <input
                      type="text"
                      autoComplete="off"
                      placeholder="Vorname Nachname"
                      maxLength={MAX_NAME}
                      value={externNamen[index] ?? ""}
                      onChange={(event) => {
                        const { value } = event.target;
                        setExternNamen((prev) => {
                          const next = [...prev];
                          next[index] = value;
                          return next;
                        });
                      }}
                      style={inputStyle}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeExterne(index)}
                    aria-label={`${cleanName(externNamen[index]) || `${index + 1}. externe Person`} löschen`}
                    title="Löschen"
                    style={loeschenStyle}
                  >
                    <Trash2 size={20} aria-hidden="true" />
                  </button>
                </div>
              ))}
              {!auswahl && (
                <p style={{ margin: "12px 0 0", color: "#6b7280", fontSize: "14px" }}>
                  Bitte wähle oben noch aus, ob du selbst teilnimmst.
                </p>
              )}
            </>
          )}
        </div>

        {geloescht.length > 0 && (
          <p role="status" style={{ margin: "12px 0 0", color: "#92400e", fontSize: "14px", overflowWrap: "anywhere" }}>
            Wird beim Speichern gelöscht: {geloescht.join(", ")}
          </p>
        )}
        {zuVoll && (
          <p role="alert" style={{ color: "#b91c1c", fontSize: "14px", margin: "12px 0 0" }}>
            {frei > 0
              ? `Anmeldung nicht möglich: Du meldest ${zusaetzlich} weitere Personen an, es ${frei === 1 ? "ist nur noch 1 Platz" : `sind nur noch ${frei} Plätze`} frei.`
              : "Anmeldung nicht möglich: Die Veranstaltung ist voll."}
          </p>
        )}
        {error && <p role="alert" style={{ color: "#b91c1c", fontSize: "14px", margin: "12px 0 0" }}>{error}</p>}

        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "20px" }}>
          <button type="submit" disabled={gesperrt} style={buttonStyle(true, gesperrt)}>
            {busy ? "Speichern …" : speichernText}
          </button>
          <button type="button" disabled={busy} onClick={onClose} style={buttonStyle(false, busy)}>
            Abbrechen
          </button>
        </div>
      </form>
    </div>
  );
}

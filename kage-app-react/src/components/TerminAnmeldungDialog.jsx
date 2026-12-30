import { useEffect, useState } from "react";
import { supabase } from "../supabase/supabaseConfig";
import { getEigeneTeilnahme } from "../utils/teilnahme";

const MAX_PLAETZE = 50;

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
  const [auswahl, setAuswahl] = useState(teilnahme.nimmtTeil ? "ja" : "");
  const [faehrt, setFaehrt] = useState(teilnahme.faehrt);
  const [plaetze, setPlaetze] = useState(teilnahme.plaetze);
  const [buergerbus, setBuergerbus] = useState(teilnahme.buergerbus);
  const [erfolg, setErfolg] = useState("");
  const [kontrolle, setKontrolle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Bereits angemeldet und nichts umgestellt: Speichern sperren, sonst wuerde man sich
  // statt der gewuenschten Abmeldung unbemerkt noch einmal anmelden.
  const unveraendert = teilnahme.nimmtTeil
    && auswahl === "ja"
    && faehrt === teilnahme.faehrt
    && (!faehrt || (plaetze === teilnahme.plaetze && buergerbus === teilnahme.buergerbus));
  const gesperrt = !auswahl || unveraendert || busy;
  const speichernText = auswahl === "nein"
    ? "Jetzt abmelden"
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
    if (anzahl !== null && (!Number.isInteger(anzahl) || anzahl < 1 || anzahl > MAX_PLAETZE)) {
      setError(`Bitte gib an, wie viele Leute du mitnehmen kannst (1 bis ${MAX_PLAETZE}).`);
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
      });
      if (saveError) throw saveError;

      // Kontrolle: Zeile neu aus der Datenbank lesen, statt sich auf die Antwort zu verlassen
      const { data: row, error: readError } = await supabase
        .from(tableName)
        .select("Teilnehmer, Fahrer")
        .eq("id", termin.id)
        .maybeSingle();
      if (readError || !row) {
        onSaved(termin.id, { Teilnehmer: data.Teilnehmer, Fahrer: data.Fahrer });
        setKontrolle("Der Stand in der Datenbank konnte nicht kontrolliert werden.");
      } else {
        onSaved(termin.id, { Teilnehmer: row.Teilnehmer, Fahrer: row.Fahrer });
        const stand = getEigeneTeilnahme(row, ownName);
        if (ownName && (stand.nimmtTeil !== nimmtTeil || stand.faehrt !== (anzahl !== null))) {
          console.error("[Terminanmeldung] Abweichung", { termin: termin.id, tableName, ownName, antwort: data, datenbank: row });
          setError(
            `Die Änderung steht nicht in der Datenbank (Termin-Nr. ${termin.id}, Name „${ownName}“). `
            + `Teilnehmer: ${row.Teilnehmer || "–"} | Fahrer: ${row.Fahrer || "–"}`
          );
          return;
        }
        setKontrolle(`In der Datenbank geprüft um ${new Date().toLocaleTimeString("de-DE")} Uhr (Termin-Nr. ${termin.id})`);
      }
      setErfolg(getErfolgsmeldung(nimmtTeil, anzahl, data.warFahrer));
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
          <p id="anmeldung-erfolg" role="status" style={{ margin: "12px 0 20px", color: "#111827", fontSize: "16px", lineHeight: 1.5 }}>
            {erfolg}
          </p>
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
          <div style={{ borderTop: "1px solid #e5e7eb", marginTop: "8px", paddingTop: "8px" }}>
            <label style={optionStyle}>
              <input type="checkbox" checked={faehrt} onChange={(event) => setFaehrt(event.target.checked)} />
              Ich würde fahren
            </label>
            {faehrt && (
              <>
                <label style={{ display: "block", fontSize: "14px", color: "#374151", fontWeight: 600 }}>
                  Wie viele Leute kannst du mitnehmen?
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max={MAX_PLAETZE}
                    value={plaetze}
                    onChange={(event) => setPlaetze(event.target.value)}
                    style={{
                      display: "block", width: "100%", marginTop: "6px", padding: "10px 12px", fontSize: "16px",
                      border: "1px solid #d1d5db", borderRadius: "8px", boxSizing: "border-box",
                    }}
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

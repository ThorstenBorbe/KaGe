import { useState, useEffect } from "react";
import { supabase } from "../supabase/supabaseConfig";
import { useIsMobile } from "../hooks/useIsMobile";
import { useAuth } from "../context/useAuth";
import { getMemberName } from "../utils/memberName";
import {
  MAX_TEILNEHMER,
  getEigeneTeilnahme,
  getFahrerHinweis,
  getFahrtenplanung,
  getFreieVeranstaltungsplaetze,
  getMaxTeilnehmer,
  isAusgebucht,
  isExternerTermin,
} from "../utils/teilnahme";
import TerminAnmeldungDialog from "./TerminAnmeldungDialog";

// "Session 2026/2027" → Tabelle "Session_26_27"
function sessionToTable(session) {
  const m = session.match(/(\d{2})(\d{2})\s*\/\s*(\d{2})(\d{2})/);
  return m ? `Session_${m[2]}_${m[4]}` : session;
}

const pageContainerStyle = (isMobile) => ({
  padding: isMobile ? "12px" : "24px",
});

const calendarCardStyle = (isMobile) => ({
  background: "white",
  borderRadius: "16px", // Hauptkartenform: "0px" = eckig, "8px" = sachlich, "16px" = freundlich
  padding: isMobile ? "14px" : "24px",
  boxShadow: "0 4px 10px rgba(0,0,0,0.08)",
  maxWidth: "900px",
  width: "100%",
  boxSizing: "border-box",
  marginBottom: "60px",
});

const appointmentListStyle = {
  display: "grid",
  gap: "12px",
};

const appointmentItemStyle = (isMobile) => ({
  border: "1px solid #e5e7eb",
  borderRadius: "12px", // Einzelkartenform: "6px" = kompakter, "12px" = ausgewogen, "20px" = weicher
  padding: isMobile ? "12px" : "14px 16px",
  background: "#f9fafb", // Leicht getoenter Hintergrund zur Trennung der Termine
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  flexWrap: "wrap",
  gap: "12px",
});

const hinweisStyle = {
  marginTop: "8px",
  padding: "8px 12px",
  borderRadius: "8px",
  background: "#fef3c7",
  color: "#92400e",
  fontSize: "13px",
  fontWeight: 600,
  lineHeight: 1.5,
};

const primaryButtonStyle = {
  background: "#b91c1c",
  color: "white",
  border: "none",
  borderRadius: "10px",
  padding: "10px 16px",
  minHeight: "44px",
  fontSize: "14px",
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
};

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

const detailsCardStyle = (isMobile) => ({
  background: "white",
  borderRadius: "16px",
  padding: isMobile ? "18px" : "28px",
  width: "100%",
  maxWidth: "600px",
  maxHeight: "85vh",
  overflowY: "auto",
  boxSizing: "border-box",
  boxShadow: "0 18px 60px rgba(0,0,0,0.25)",
  textAlign: "left",
});

const detailsRowStyle = (isMobile) => ({
  display: "grid",
  gridTemplateColumns: isMobile ? "1fr" : "180px minmax(0, 1fr)",
  gap: isMobile ? "2px" : "12px",
  padding: "10px 0",
  borderBottom: "1px solid #e5e7eb",
  fontSize: isMobile ? "14px" : "15px",
});

function KalenderPage({ sessionValue = "Session 2026/2027" }) {
  const isMobile = useIsMobile(960);
  const [termine, setTermine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedTermin, setSelectedTermin] = useState(null);
  const [anmeldungTermin, setAnmeldungTermin] = useState(null);
  const { currentUser, loadMitgliedDetails } = useAuth();
  const [ownName, setOwnName] = useState("");

  // Eigenen Namen laden, um den Anmeldestand in "Teilnehmer" und "Fahrer" zu erkennen
  useEffect(() => {
    let mounted = true;
    loadMitgliedDetails()
      .then((member) => { if (mounted) setOwnName(getMemberName(member, currentUser)); })
      .catch((err) => console.warn("Name des Mitglieds konnte nicht geladen werden:", err));
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, currentUser?.email]);

  function handleAnmeldungSaved(terminId, spalten) {
    setTermine((prev) => prev.map((termin) => (termin.id === terminId ? { ...termin, ...spalten } : termin)));
  }

  useEffect(() => {
    let mounted = true;

    async function load() {
      setLoading(true);
      setError(null);
      setTermine([]); // keine Termine der vorherigen Session stehen lassen
      setSelectedTermin(null);
      setAnmeldungTermin(null);
      try {
        const tableName = sessionToTable(sessionValue);

        // Alle Spalten laden, damit die Detailansicht die komplette Tabellenzeile zeigen kann
        const { data, error: termineErr } = await supabase
          .from(tableName)
          .select("*")
          .gte("Datum", getLocalToday())
          .order("Datum", { ascending: true })
          .order("Uhrzeit", { ascending: true });
        if (termineErr) throw termineErr;

        if (mounted) setTermine(data ?? []);
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    load();
    return () => { mounted = false; };
  }, [sessionValue]); // neu laden wenn Session wechselt

  return (
    <div style={pageContainerStyle(isMobile)}>
      <div style={calendarCardStyle(isMobile)}>
        <h2 style={{ marginTop: 0, fontSize: isMobile ? "20px" : undefined }}>
          Kommende Termine
          {sessionValue && (
            <span style={{ fontWeight: 400, fontSize: "14px", color: "#6b7280", marginLeft: "10px" }}>
              {sessionValue}
            </span>
          )}
        </h2>

        {loading && (
          <p style={{ color: "#6b7280", fontSize: "14px" }}>Termine werden geladen…</p>
        )}
        {error && (
          <p style={{ color: "#b91c1c", fontSize: "14px" }}>
            Fehler beim Laden der Termine: {error}
          </p>
        )}
        {!loading && !error && termine.length === 0 && (
          <p style={{ color: "#6b7280", fontSize: "14px" }}>Für die {sessionValue} sind keine kommenden Termine eingetragen.</p>
        )}

        <div style={appointmentListStyle}>
          {termine.map((termin) => (
            <div key={termin.id} style={appointmentItemStyle(isMobile)}>
              <div style={{ minWidth: 0, flex: "1 1 200px", textAlign: "left" }}>
                <div style={{ fontWeight: 700, color: "#111827", fontSize: isMobile ? "15px" : "16px" }}>
                  {termin.Veranstaltung || "Ohne Bezeichnung"}
                </div>
                <div style={{ marginTop: "4px", color: "#6b7280", fontSize: isMobile ? "12px" : "13px", fontWeight: 700 }}>
                  {[termin.Wochentag, formatDate(termin.Datum)].filter(Boolean).join(", ")}
                </div>
                {termin.Ort && (
                  <div style={{ marginTop: "8px", color: "#374151", fontSize: isMobile ? "12px" : "13px" }}>
                    📍 {termin.Ort}
                  </div>
                )}
                {isExternerTermin(termin) && <TeilnahmeStatus teilnahme={getEigeneTeilnahme(termin, ownName)} />}
                {isAusgebucht(termin) && (
                  <div style={{ marginTop: "8px", color: "#b91c1c", fontSize: "13px", fontWeight: 700 }}>
                    Ausgebucht – keine weiteren Anmeldungen möglich
                  </div>
                )}
                <FahrerHinweis termin={termin} />
              </div>
              {/* Eigene Zeile: Anmelden/Abmelden links, Details rechts */}
              <div style={{ display: "flex", flex: "1 0 100%", flexWrap: "wrap", justifyContent: "space-between", gap: "8px" }}>
                {isExternerTermin(termin) && (
                  <button
                    type="button"
                    onClick={() => setAnmeldungTermin(termin)}
                    aria-label={`An- oder abmelden: ${termin.Veranstaltung || "Termin"} am ${formatDate(termin.Datum)}`}
                    style={{ ...primaryButtonStyle, background: "#15803d" }}
                  >
                    Anmelden/Abmelden
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedTermin(termin)}
                  aria-label={`Details zu ${termin.Veranstaltung || "Termin"} am ${formatDate(termin.Datum)}`}
                  style={{ ...primaryButtonStyle, marginLeft: "auto" }}
                >
                  Details
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedTermin && (
        <TerminDetails termin={selectedTermin} isMobile={isMobile} onClose={() => setSelectedTermin(null)} />
      )}
      {anmeldungTermin && (
        <TerminAnmeldungDialog
          key={ownName} // Formular neu aufbauen, falls der Name erst nach dem Öffnen geladen ist
          termin={anmeldungTermin}
          untertitel={[anmeldungTermin.Wochentag, formatDate(anmeldungTermin.Datum), anmeldungTermin.Ort].filter(Boolean).join(", ")}
          tableName={sessionToTable(sessionValue)}
          teilnahme={getEigeneTeilnahme(anmeldungTermin, ownName)}
          ownName={ownName}
          onSaved={handleAnmeldungSaved}
          onClose={() => setAnmeldungTermin(null)}
        />
      )}
    </div>
  );
}

function TeilnahmeStatus({ teilnahme }) {
  const angemeldet = teilnahme.nimmtTeil || teilnahme.faehrt;
  if (!angemeldet && teilnahme.externe.length === 0) return null;
  return (
    <div style={{ marginTop: "8px", color: "#15803d", fontSize: "13px", fontWeight: 600 }}>
      {angemeldet && `✓ ${teilnahme.nimmtTeil ? "Du nimmst teil" : "Du bist als Fahrer eingetragen"}`}
      {teilnahme.nimmtTeil && teilnahme.faehrt && ` und fährst${teilnahme.plaetze ? ` (${teilnahme.plaetze} ${teilnahme.plaetze === "1" ? "Platz" : "Plätze"}${teilnahme.buergerbus ? ", Bürgerbus" : ""})` : ""}`}
      {teilnahme.externe.length > 0 && <div>✓ Von dir gemeldet: {teilnahme.externe.join(", ")}</div>}
    </div>
  );
}

function FahrerHinweis({ termin }) {
  const hinweis = getFahrerHinweis(termin);
  return hinweis ? <div style={hinweisStyle}>⚠️ {hinweis}</div> : null;
}

// Zusätzliche Zeilen der Detailansicht, aus Teilnehmern, Externen und Fahrern berechnet
function getBerechneteZeilen(termin) {
  const { gesamt, externe, fahrer, plaetze, mitfahrer, fehlend, frei } = getFahrtenplanung(termin);
  if (!isExternerTermin(termin)) return gesamt > 0 ? [["Anzahl Teilnehmer", gesamt]] : [];
  return [
    ["Anzahl Teilnehmer", externe > 0 ? `${gesamt} (davon ${externe} extern)` : gesamt],
    ["Mitfahrplätze", `${plaetze} bei ${fahrer} ${fahrer === 1 ? "Fahrer" : "Fahrern"} (ohne Fahrer)`],
    ["Zu befördern", `${mitfahrer} (ohne Fahrer)`],
    ["Noch ohne Platz", fehlend],
    ["Freie Plätze", frei],
  ];
}

// Höchstzahl und freie Plätze der Veranstaltung
function getVeranstaltungsZeilen(termin) {
  if (!(MAX_TEILNEHMER in termin)) return []; // Spalte in Supabase noch nicht angelegt
  const frei = getFreieVeranstaltungsplaetze(termin);
  if (frei === null) return [[MAX_TEILNEHMER, "Unbegrenzt"], ["Freie Plätze Veranstaltung", "Unbegrenzt"]];
  return [
    [MAX_TEILNEHMER, getMaxTeilnehmer(termin)],
    ["Freie Plätze Veranstaltung", frei < 0 ? `0 (${-frei} zu viel angemeldet)` : frei],
  ];
}

// Diese Spalten erscheinen nicht in der Detailansicht
const AUSGEBLENDETE_SPALTEN = ["id", "intern", "aufgaben"];

// Zeigt die übrigen Spalten der Tabellenzeile; neue Spalten in Supabase erscheinen automatisch
function TerminDetails({ termin, isMobile, onClose }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Reihenfolge: Treffpunkt, Plätze der Veranstaltung, … berechnete Zeilen, Teilnehmer, Externe Personen
  const veranstaltungsZeilen = getVeranstaltungsZeilen(termin);
  const fields = Object.entries(termin)
    .filter(([column]) => column !== "Externe" && column !== MAX_TEILNEHMER && !AUSGEBLENDETE_SPALTEN.includes(column.trim().toLowerCase()))
    .flatMap(([column, value]) => (column === "Teilnehmer"
      ? [...getBerechneteZeilen(termin), [column, value], ["Externe Personen", termin.Externe]]
      : [[column, value]]));
  const treffpunktIndex = fields.findIndex(([column]) => column.trim().toLowerCase() === "treffpunkt");
  fields.splice(treffpunktIndex === -1 ? fields.length : treffpunktIndex + 1, 0, ...veranstaltungsZeilen);

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="termin-details-title"
        style={detailsCardStyle(isMobile)}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="termin-details-title" style={{ margin: "0 0 16px", color: "#b91c1c", fontSize: isMobile ? "18px" : "22px" }}>
          {termin.Veranstaltung || "Termindetails"}
        </h2>
        <FahrerHinweis termin={termin} />
        <dl style={{ margin: "0 0 20px" }}>
          {fields.map(([column, value]) => (
            <div key={column} style={detailsRowStyle(isMobile)}>
              <dt style={{ color: "#6b7280", fontWeight: 600 }}>{column}</dt>
              <dd style={{ margin: 0, color: "#111827", overflowWrap: "anywhere", whiteSpace: "pre-line" }}>
                {formatValue(value)}
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" autoFocus onClick={onClose} style={primaryButtonStyle}>
          Schließen
        </button>
      </div>
    </div>
  );
}

// Heutiges Datum in Ortszeit (YYYY-MM-DD)
function getLocalToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function formatValue(value) {
  if (value === null || value === undefined || String(value).trim() === "") return "–";
  if (typeof value === "boolean") return value ? "Ja" : "Nein";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  if (/^\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) return `${text.split(":").slice(0, 2).join(":")} Uhr`;
  return text;
}

function formatDate(dateString) {
  if (!dateString) return "";
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(`${dateString}T00:00:00`));
}

export default KalenderPage;

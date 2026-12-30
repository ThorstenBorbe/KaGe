import { useState } from "react";
import { supabase } from "../supabase/supabaseConfig";
import { useAuth } from "../context/useAuth";
import { useIsMobile } from "../hooks/useIsMobile";
import { isoToDisplay, displayToIso } from "../utils/geburtsdatum";

export default function EinstellungenPage() {
  const isMobile = useIsMobile(960);
  const { currentUser, updatePhone, loadMitgliedDetails, updateMitglied } = useAuth();
  const user = currentUser;

  const [section, setSection] = useState(null); // "name" | "anschrift" | "email" | "telefon" | "ansprechpartner" | "passwort"

  // Felder
  const [geburtsdatum, setGeburtsdatum] = useState("");
  const [strasse, setStrasse] = useState("");
  const [plz, setPlz] = useState("");
  const [wohnort, setWohnort] = useState("");
  const [ansprechpartner, setAnsprechpartner] = useState("");
  const [telefonAnsprechpartner, setTelefonAnsprechpartner] = useState("");
  const [currentPw, setCurrentPw] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [telefon, setTelefon] = useState(currentUser?.telefon ?? "");
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");
  const [vorname, setVorname] = useState(currentUser?.vorname ?? "");
  const [nachname, setNachname] = useState(currentUser?.nachname ?? "");

  const [msg, setMsg] = useState({ text: "", error: false });
  const [busy, setBusy] = useState(false);

  function reset() {
    setCurrentPw(""); setNewEmail("");
    setNewPw(""); setNewPw2("");
    setMsg({ text: "", error: false });
  }

  function open(s) {
    reset();
    setSection(s);
    if (s === "name" || s === "anschrift" || s === "ansprechpartner" || s === "telefon" || s === "email") {
      loadMitgliedDetails()
        .then((row) => {
          setGeburtsdatum(isoToDisplay(row?.Geburtsdatum));
          if (row?.Vorname) setVorname(row.Vorname);
          if (row?.Nachname) setNachname(row.Nachname);
          setStrasse(row?.Strasse ?? "");
          setPlz(row?.Postleitzahl ?? "");
          setWohnort(row?.Wohnort ?? "");
          setAnsprechpartner(row?.Ansprechpartner ?? "");
          setTelefonAnsprechpartner(row?.["Telefonnummer Ansprechpartner"] ?? "");
          if (row?.Telefonnummer) setTelefon(row.Telefonnummer);
          if (s === "email" && row?.Email) setNewEmail(row.Email);
        })
        .catch((error) => setMsg({ text: `Daten konnten nicht geladen werden: ${error?.message ?? "Unbekannter Fehler"}`, error: true }));
    }
  }

  async function handleAnschrift(e) {
    e.preventDefault();
    if (!strasse.trim() || !plz.trim() || !wohnort.trim()) {
      setMsg({ text: "Bitte Straße, Postleitzahl und Wohnort eingeben.", error: true }); return;
    }
    setBusy(true);
    try {
      await updateMitglied({ Strasse: strasse.trim(), Postleitzahl: plz.trim(), Wohnort: wohnort.trim() });
      setMsg({ text: "Anschrift erfolgreich gespeichert.", error: false });
    } catch (error) {
      setMsg({ text: `Anschrift konnte nicht gespeichert werden: ${error?.message ?? "Unbekannter Fehler"}`, error: true });
    } finally { setBusy(false); }
  }

  async function handleAnsprechpartner(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await updateMitglied({
        Ansprechpartner: ansprechpartner.trim() || null,
        "Telefonnummer Ansprechpartner": telefonAnsprechpartner.trim() || null,
      });
      setMsg({ text: "Ansprechpartner erfolgreich gespeichert.", error: false });
    } catch (error) {
      setMsg({ text: `Ansprechpartner konnte nicht gespeichert werden: ${error?.message ?? "Unbekannter Fehler"}`, error: true });
    } finally { setBusy(false); }
  }

  async function reauth() {
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: currentPw,
    });
    if (error) throw error;
  }

  async function handleName(e) {
    e.preventDefault();
    let iso = null;
    if (geburtsdatum.trim()) {
      iso = displayToIso(geburtsdatum);
      if (!iso) {
        setMsg({ text: "Bitte das Geburtsdatum im Format TT.MM.JJJJ eingeben.", error: true });
        return;
      }
    }
    setBusy(true);
    try {
      await updateMitglied({ Geburtsdatum: iso });
      setMsg({ text: "Geburtsdatum erfolgreich gespeichert.", error: false });
    } catch (error) {
      setMsg({ text: `Fehler beim Speichern: ${error?.message ?? "Unbekannter Fehler"}`, error: true });
    } finally { setBusy(false); }
  }

  async function handleEmail(e) {
    e.preventDefault();
    if (!newEmail.trim() || !currentPw.trim()) {
      setMsg({ text: "Bitte alle Felder ausfüllen.", error: true }); return;
    }
    setBusy(true);
    try {
      await reauth();

      // 1. Auth-E-Mail ändern (Bestätigungs-Mail wird verschickt)
      const { error: authError } = await supabase.auth.updateUser({ email: newEmail.trim() });
      if (authError) throw authError;

      // 2. Profil-Tabelle (users) aktualisieren
      const { error: profileError } = await supabase
        .from("users")
        .update({ email: newEmail.trim() })
        .eq("id", user.uid);
      if (profileError) throw profileError;

      // 3. Mitgliederliste aktualisieren – Zeile mit aktueller E-Mail suchen und neue setzen
      const { error: mitgliederError } = await supabase
        .from("Mitglieder")
        .update({ Email: newEmail.trim() })
        .eq("Email", user.email);
      // Kein harter Fehler wenn kein Mitglieder-Eintrag gefunden wurde (z.B. Admin-Account)
      if (mitgliederError) {
        console.warn("Mitglieder-E-Mail konnte nicht aktualisiert werden:", mitgliederError.message);
      }

      setMsg({ text: "E-Mail-Änderung gestartet. Bitte Postfach bestätigen.", error: false });
      setCurrentPw(""); setNewEmail("");
    } catch (err) {
      setMsg({ text: supabaseAuthError(err), error: true });
    } finally { setBusy(false); }
  }

  async function handleTelefon(e) {
    e.preventDefault();
    if (!telefon.trim()) {
      setMsg({ text: "Bitte Telefonnummer eingeben.", error: true }); return;
    }
    setBusy(true);
    try {
      await updatePhone(telefon.trim());
      setMsg({ text: "Telefonnummer erfolgreich gespeichert.", error: false });
    } catch (error) {
      setMsg({
        text: `Telefonnummer konnte nicht gespeichert werden: ${error?.message ?? "Unbekannter Fehler"}`,
        error: true,
      });
    } finally { setBusy(false); }
  }

  async function handlePasswort(e) {
    e.preventDefault();
    if (!currentPw.trim() || !newPw.trim()) {
      setMsg({ text: "Bitte alle Felder ausfüllen.", error: true }); return;
    }
    if (newPw !== newPw2) {
      setMsg({ text: "Neue Passwörter stimmen nicht überein.", error: true }); return;
    }
    if (newPw.length < 6) {
      setMsg({ text: "Passwort muss mindestens 6 Zeichen haben.", error: true }); return;
    }
    setBusy(true);
    try {
      await reauth();
      const { error } = await supabase.auth.updateUser({ password: newPw });
      if (error) throw error;
      setMsg({ text: "Passwort erfolgreich geändert.", error: false });
      setCurrentPw(""); setNewPw(""); setNewPw2("");
    } catch (err) {
      setMsg({ text: supabaseAuthError(err), error: true });
    } finally { setBusy(false); }
  }

  return (
    <div style={{ padding: isMobile ? "12px" : "24px" }}>
      <div style={{ background: "white", borderRadius: 16, padding: isMobile ? 14 : 28, boxShadow: "0 4px 12px rgba(0,0,0,0.08)", marginBottom: "60px" }}>
        <p style={{ color: "#6b7280", fontSize: isMobile ? 14 : 18, marginTop: 0 }}>
          Angemeldet als: <strong>{user?.email}</strong>
        </p>

        {/* Kacheln */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <SettingsCard
            title="Name ändern"
            desc="Lege deinen Namen und optional dein Geburtsdatum fest"
            open={section === "name"}
            onToggle={() => open(section === "name" ? null : "name")}
            isMobile={isMobile}
          >
            <form onSubmit={handleName}>
              <Field id="s-vorname" label="Vorname" value={vorname || user?.vorname || (user?.name ?? "").split(" ")[0] || ""} readOnly isMobile={isMobile} />
              <Field id="s-nachname" label="Nachname" value={nachname || user?.nachname || (user?.name ?? "").split(" ").slice(1).join(" ")} readOnly isMobile={isMobile} />
              <Field id="s-geburtsdatum" label="Geburtsdatum (optional)" placeholder="TT.MM.JJJJ" value={geburtsdatum} onChange={setGeburtsdatum} inputMode="text" last isMobile={isMobile} />
              <Feedback msg={msg} isMobile={isMobile} />
              <Btn busy={busy} isMobile={isMobile}>Speichern</Btn>
            </form>
          </SettingsCard>
          <SettingsCard
            title="Anschrift ändern"
            desc="Straße, Postleitzahl und Wohnort"
            open={section === "anschrift"}
            onToggle={() => open(section === "anschrift" ? null : "anschrift")}
            isMobile={isMobile}
          >
            <form onSubmit={handleAnschrift}>
              <Field id="s-strasse" label="Straße" value={strasse} onChange={setStrasse} isMobile={isMobile} />
              <Field id="s-plz" label="Postleitzahl" value={plz} onChange={setPlz} isMobile={isMobile} />
              <Field id="s-wohnort" label="Wohnort" value={wohnort} onChange={setWohnort} last isMobile={isMobile} />
              <Feedback msg={msg} isMobile={isMobile} />
              <Btn busy={busy} isMobile={isMobile}>Speichern</Btn>
            </form>
          </SettingsCard>
          <SettingsCard
            title="E-Mail-Adresse ändern"
            desc="Ändere deine Anmelde-E-Mail"
            open={section === "email"}
            onToggle={() => open(section === "email" ? null : "email")}
            isMobile={isMobile}
          >
            <form onSubmit={handleEmail}>
              <Field id="s-email-cur-pw" label="Aktuelles Passwort" type="password" value={currentPw} onChange={setCurrentPw} isMobile={isMobile} />
              <Field id="s-new-email" label="Neue E-Mail-Adresse" type="email" value={newEmail} onChange={setNewEmail} last isMobile={isMobile} />
              <Feedback msg={msg} isMobile={isMobile} />
              <Btn busy={busy} isMobile={isMobile}>Speichern</Btn>
            </form>
          </SettingsCard>

          <SettingsCard
            title="Telefonnummer ändern"
            desc="Hinterlege oder aktualisiere deine Nummer"
            open={section === "telefon"}
            onToggle={() => open(section === "telefon" ? null : "telefon")}
            isMobile={isMobile}
          >
            <form onSubmit={handleTelefon}>
              <Field id="s-tel" label="Telefonnummer" type="tel" value={telefon} onChange={setTelefon} placeholder="+49 123 456789" last isMobile={isMobile} />
              <Feedback msg={msg} isMobile={isMobile} />
              <Btn busy={busy} isMobile={isMobile}>Speichern</Btn>
            </form>
          </SettingsCard>

          <SettingsCard
            title="Ansprechpartner ändern"
            desc="Ansprechpartner bei Notfällen (optional)"
            open={section === "ansprechpartner"}
            onToggle={() => open(section === "ansprechpartner" ? null : "ansprechpartner")}
            isMobile={isMobile}
          >
            <form onSubmit={handleAnsprechpartner}>
              <Field id="s-ansprechpartner" label="Ansprechpartner" value={ansprechpartner} onChange={setAnsprechpartner} placeholder="Name" isMobile={isMobile} />
              <Field id="s-ansprechpartner-tel" label="Telefonnummer Ansprechpartner" value={telefonAnsprechpartner} onChange={setTelefonAnsprechpartner} placeholder="Telefonnummer" last isMobile={isMobile} />
              <Feedback msg={msg} isMobile={isMobile} />
              <Btn busy={busy} isMobile={isMobile}>Speichern</Btn>
            </form>
          </SettingsCard>

          <SettingsCard
            title="Passwort ändern"
            desc="Lege ein neues Passwort fest"
            open={section === "passwort"}
            onToggle={() => open(section === "passwort" ? null : "passwort")}
            isMobile={isMobile}
          >
            <form onSubmit={handlePasswort}>
              <Field id="s-cur-pw" label="Aktuelles Passwort" type="password" value={currentPw} onChange={setCurrentPw} isMobile={isMobile} />
              <Field id="s-new-pw" label="Neues Passwort" type="password" value={newPw} onChange={setNewPw} isMobile={isMobile} />
              <Field id="s-new-pw2" label="Neues Passwort wiederholen" type="password" value={newPw2} onChange={setNewPw2} last isMobile={isMobile} />
              <Feedback msg={msg} isMobile={isMobile} />
              <Btn busy={busy} isMobile={isMobile}>Speichern</Btn>
            </form>
          </SettingsCard>
        </div>
      </div>
    </div>
  );
}

// ── Hilfs-Komponenten ──────────────────────────────

function SettingsCard({ title, desc, open, onToggle, children, isMobile }) {
  return (
    <div style={{ border: "1px solid #e5e7eb", borderRadius: 10, overflow: "hidden" }}>
      <button
        type="button"
        onClick={onToggle}
        style={{
          width: "100%", padding: isMobile ? "11px 12px" : "14px 16px", background: open ? "#fef2f2" : "white", // Aufgeklapptes Hellrot als dezente Rueckmeldung; alternativ neutrales Grau
          border: "none", textAlign: "left", cursor: "pointer",
          display: "flex", justifyContent: "space-between", alignItems: "center",
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: isMobile ? 15 : 18, color: "#111827" }}>{title}</div>
          <div style={{ fontSize: isMobile ? 13 : 18, color: "#6b7280", marginTop: 2 }}>{desc}</div>
        </div>
        <span style={{ color: "#b91c1c", fontSize: isMobile ? 16 : 18 }}>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div style={{ padding: isMobile ? "12px" : "16px", borderTop: "1px solid #f3f4f6", background: "#fafafa" }}>
          {children}
        </div>
      )}
    </div>
  );
}

function Field({ id, label, type = "text", value, onChange, placeholder, inputMode, last, isMobile, readOnly }) {
  return (
    <div style={{ marginBottom: last ? "16px" : "12px" }}>
      <label htmlFor={id} style={{ display: "block", marginBottom: 5, fontSize: isMobile ? 14 : 18, color: "#374151", fontWeight: 600 }}>
        {label}
      </label>
      <input
        id={id} type={type} value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder ?? ""}
        inputMode={inputMode}
        readOnly={readOnly}
        style={{
          ...(readOnly ? { background: "#f3f4f6", color: "#6b7280", cursor: "not-allowed" } : {}),
          width: "100%", padding: isMobile ? "8px 10px" : "9px 11px", borderRadius: 7, // Feldform: 0 = kantig, 7 = unaufdringlich, 14 = weicher
          border: "1px solid #d1d5db", fontSize: isMobile ? 14 : 18, outline: "none", boxSizing: "border-box",
        }}
      />
    </div>
  );
}

function Btn({ children, busy, isMobile }) {
  return (
    <button
      type="submit"
      disabled={busy}
      style={{
        padding: isMobile ? "8px 14px" : "9px 20px", background: busy ? "#e5e7eb" : "#b91c1c", // Rot = Primaeraktion; Grau = deaktiviert
        color: busy ? "#9ca3af" : "white", border: "none", borderRadius: 7, // Schaltflaechenform: 4 = sachlicher, 7 = Standard, 999 = pillenartig
        fontSize: isMobile ? 14 : 18, fontWeight: 700, cursor: busy ? "not-allowed" : "pointer",
      }}
    >
      {busy ? "…" : children}
    </button>
  );
}

function Feedback({ msg, isMobile }) {
  if (!msg.text) return null;
  return (
    <p style={{ color: msg.error ? "#b91c1c" : "#16a34a", fontSize: isMobile ? 13 : 18, marginBottom: 10, marginTop: -4 }}>
      {msg.text}
    </p>
  );
}

function supabaseAuthError(err) {
  const code = err?.code ?? "";
  const message = String(err?.message ?? "").toLowerCase();
  const map = {
    invalid_credentials: "Aktuelles Passwort falsch.",
    email_exists: "Diese E-Mail wird bereits verwendet.",
  };
  if (map[code]) return map[code];
  if (message.includes("invalid login credentials")) return "Aktuelles Passwort falsch.";
  if (message.includes("password should be")) return "Passwort muss mindestens 6 Zeichen haben.";
  if (message.includes("already registered") || message.includes("already exists")) return "Diese E-Mail wird bereits verwendet.";
  if (message.includes("invalid email")) return "Ungültige E-Mail-Adresse.";
  if (message.includes("rate limit")) return "Zu viele Versuche. Bitte später erneut versuchen.";
  return "Ein Fehler ist aufgetreten.";
}

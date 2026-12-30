import { useState } from "react";
import { useAuth } from "../context/useAuth";
import { DatenschutzInhalt } from "./DatenschutzPage";

export default function PrivacyConsentPage({ onAccept, busy, stand }) {
  const { logout } = useAuth();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (!checked || busy) return;
    setError("");
    try {
      await onAccept();
    } catch (err) {
      console.error("[Datenschutz Fehler]", err);
      setError("Fehler beim Speichern: " + (err?.message ?? "Unbekannter Fehler"));
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f3f4f6",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "860px",
          background: "white",
          borderRadius: "16px",
          boxShadow: "0 6px 20px rgba(0,0,0,0.1)",
          padding: "28px",
          textAlign: "left",
          marginBottom: "60px",
        }}
      >
        <h1 style={{ marginTop: 0, marginBottom: 10, color: "#b91c1c", fontSize: "18px" }}>
          Datenschutzhinweise
        </h1>
        <p style={{ marginTop: 0, marginBottom: "18px", color: "#6b7280", fontSize: "18px" }}>Stand: {stand}</p>

        <div style={{ maxHeight: "56vh", overflowY: "auto", paddingRight: "8px" }}>
          <DatenschutzInhalt />
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: "18px" }}>
          <label style={{ display: "flex", alignItems: "flex-start", gap: "10px", fontSize: "18px", color: "#111827" }}>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              style={{ marginTop: "3px" }}
            />
            <span>Ich habe die Datenschutzhinweise gelesen und akzeptiere die Verarbeitung meiner personenbezogenen Daten gemäß diesen Hinweisen.</span>
          </label>

          <button
            type="submit"
            disabled={!checked || busy}
            style={{
              marginTop: "14px",
              background: !checked || busy ? "#e5e7eb" : "#b91c1c",
              color: !checked || busy ? "#9ca3af" : "white",
              border: "none",
              borderRadius: "8px",
              padding: "11px 16px",
              fontWeight: 700,
              fontSize: "18px",
              cursor: !checked || busy ? "not-allowed" : "pointer",
            }}
          >
            {busy ? "Speichern..." : "Akzeptieren und fortfahren"}
          </button>
          {error && (
            <p style={{ marginTop: "10px", color: "#b91c1c", fontSize: "14px" }}>{error}</p>
          )}
          <button
            type="button"
            onClick={() => logout().catch(() => {})}
            style={{
              marginTop: "12px",
              background: "none",
              border: "none",
              color: "#b91c1c",
              textDecoration: "underline",
              cursor: "pointer",
              fontSize: "15px",
            }}
          >
            Abmelden
          </button>
        </form>
      </div>
    </div>
  );
}

import { PRIVACY_POLICY_STAND } from "../config/datenschutz";

const pageContainerStyle = {
  padding: "24px",
  paddingBottom: "80px",
};

const privacyCardStyle = {
  background: "white",
  borderRadius: 16, // Kartenform: 0 = eckig, 12 = klassisch, 24 = weicher
  padding: 28, // Mehr Innenabstand fuer lange Rechtstexte
  boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
  maxWidth: 900,
  textAlign: "left",
  marginBottom: "60px",
};

const pageTitleStyle = {
  marginTop: 0,
  marginBottom: 10,
  color: "#b91c1c", // Rot markiert wichtige Ueberschriften; neutral waere z. B. "#111827"
  fontSize: "18px",
};

const metaTextStyle = {
  marginTop: 0,
  marginBottom: "18px",
  color: "#6b7280",
  fontSize: "18px",
};

const dataListStyle = {
  margin: "6px 0 0 18px",
  padding: 0,
};

const sectionStyle = {
  marginBottom: 14,
  fontSize: 18,
  color: "#111827",
  lineHeight: 1.5,
};

const sectionTitleStyle = {
  fontSize: 18,
  color: "#b91c1c",
  margin: "0 0 6px 0",
};

export default function DatenschutzPage() {
  return (
    <div style={pageContainerStyle}>
      <div style={privacyCardStyle}>
        <h1 style={pageTitleStyle}>
          Datenschutz
        </h1>
        <p style={metaTextStyle}>Stand: {PRIVACY_POLICY_STAND}</p>

        <DatenschutzInhalt />
      </div>
    </div>
  );
}

// Gemeinsamer Text fuer Datenschutzseite und Zustimmungsseite
export function DatenschutzInhalt() {
  return (
    <>
      <Section title="1. Verantwortlicher">
        <p>Turngemeinde Zell von 1862 e.V. (Abteilung Karnevallsgesellschaft)</p>
        <p>Hauptstraße 134</p>
        <p>97299 Zell am Main</p><br />
        <p>E-Mail: t.borbe@tgzell.de</p>
        <p>Telefon: +49 (0)178/8844357</p><br />
        <p>Vertreten durch: 1. Gesellschaftspräsident Thorsten Borbe</p>
      </Section>

      <Section title="2. Zweck der Verarbeitung">
        <p>Wir verarbeiten personenbezogene Daten, soweit dies für die 
          Bereitstellung und Nutzung der vereinsinternen Webapp erforderlich 
          ist.</p><br />
        <p>Die Verarbeitung erfolgt insbesondere zur Benutzerverwaltung und 
          Anmeldung, Bereitstellung vereinsinterner Informationen, 
          Organisation von Veranstaltungen und Terminen, Verwaltung von 
          Aufgaben, Gruppen, Teilnehmer- und Einsatzlisten sowie zur 
          Gewährleistung der Sicherheit und Funktionsfähigkeit der 
          Anwendung.</p>
      </Section>

      <Section title="3. Verarbeitete Daten">
        <p>Je nach Nutzung der App verarbeiten wir insbesondere:</p>
        <ul style={dataListStyle}>
         <li>Stammdaten: Name, E-Mail-Adresse, Rolle/Funktion im Verein</li>
         <li>Nutzungsdaten: Login-Zeitpunkte, technische Protokolldaten</li>
         <li>Organisationsdaten: Zuordnungen zu Gruppen, Teilnahme- und Einsatzlisten</li>
         <li>Inhaltsdaten: Einträge zu Veranstaltungen (z. B. Fahrer, Auftritte, Treffpunkte)</li>
         <li>Daten externer Personen: Name von Personen, die nicht in der Mitgliederdatenbank stehen
          und von einem Mitglied zu einem Termin angemeldet werden, sowie der Name des anmeldenden
          Mitglieds</li>
        </ul><br />
        <p>Die Namen externer Personen erhalten wir nicht von diesen selbst, sondern von dem Mitglied,
          das sie anmeldet. Sie dienen nur der Planung von Teilnahme und Fahrgelegenheiten und sind
          für die angemeldeten Nutzer der App beim jeweiligen Termin sichtbar. Wer externe Personen
          anmeldet, informiert diese bitte vorher darüber und trägt nur Personen ein, die damit
          einverstanden sind.</p>
      </Section>

      <Section title="4. Rechtsgrundlagen">
        <p>Die Verarbeitung personenbezogener Daten erfolgt – abhängig vom jeweiligen 
          Verarbeitungszweck – insbesondere auf Grundlage von Art. 6 Abs. 1 lit. b DSGVO, 
          soweit die Verarbeitung für die Durchführung der Vereinsmitgliedschaft oder die 
          Nutzung der vereinsinternen Angebote erforderlich ist.</p><br />
        <p>Soweit Daten zur Gewährleistung eines sicheren, zuverlässigen und funktionsfähigen 
          Betriebs der Anwendung verarbeitet werden, erfolgt die Verarbeitung auf Grundlage 
          von Art. 6 Abs. 1 lit. f DSGVO. Unser berechtigtes Interesse besteht im sicheren 
          und störungsfreien Betrieb der vereinsinternen Webapp.</p><br />
        <p>Die Verarbeitung der Namen externer Personen erfolgt auf Grundlage von Art. 6 Abs. 1
          lit. f DSGVO. Unser berechtigtes Interesse besteht in der Planung der Teilnehmerzahl und
          der Fahrgelegenheiten. Externe Personen können der Verarbeitung jederzeit über den unten
          genannten Kontakt widersprechen.</p><br />
        <p>Soweit für einzelne Funktionen eine Einwilligung erforderlich ist, erfolgt die 
          Verarbeitung auf Grundlage von Art. 6 Abs. 1 lit. a DSGVO. Eine erteilte 
          Einwilligung kann jederzeit mit Wirkung für die Zukunft widerrufen werden.</p>
      </Section>

      <Section title="5. Empfänger und Dienstleister">
        <p>Zur Bereitstellung der App nutzen wir Supabase (Authentication, PostgreSQL, Storage), Anbieter: Supabase, Inc., Delaware, USA.</p>
        <p>Soweit eine Übermittlung in Drittländer erfolgt (z. B. USA), geschieht dies auf Basis geeigneter Garantien gemäß Art. 44 ff. DSGVO (z. B. EU-Standardvertragsklauseln).</p>
      </Section>

      <Section title="6. Speicherdauer">
        <p>Personenbezogene Daten werden nur so lange gespeichert, wie es für die genannten Zwecke erforderlich ist oder gesetzliche Aufbewahrungspflichten bestehen.</p>
      </Section>

      <Section title="7. Rechte der betroffenen Personen">
        <p>Betroffene Personen haben insbesondere folgende Rechte: Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit, Widerspruch, Widerruf von Einwilligungen sowie Beschwerde bei einer Datenschutzaufsichtsbehörde.</p>
      </Section>

      <Section title="8. Kontakt Datenschutz">
        <p>t.borbe@tgzell.de</p>
        <p>Turngemeinde Zell von 1862 e.V. (Abteilung Karnevallsgesellschaft), Hauptstraße 134</p>
      </Section>
    </>
  );
}

function Section({ title, children }) {
  return (
    <section style={sectionStyle}>
      <h2 style={sectionTitleStyle}>{title}</h2>
      <div>{children}</div>
    </section>
  );
}

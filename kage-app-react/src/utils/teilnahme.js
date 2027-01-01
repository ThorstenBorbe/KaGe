import { normalizeMemberName } from "./memberName";

// Nur Termine mit Intern = FALSE haben eine Anmeldung (leere Werte zählen nicht dazu)
export function isExternerTermin(termin) {
  return String(termin?.Intern ?? "").trim().toLowerCase() === "false";
}

// Einträge einer Namensliste; getrennt wird wie in der Datenbank, aber nicht innerhalb von Klammern
function splitList(list) {
  return String(list ?? "")
    .split(/[,;\r\n](?![^(]*\))/)
    .map((entry) => entry.trim())
    .filter((entry) => !/^[-–—]*$/.test(entry));
}

const ohneKlammer = (entry) => entry.replace(/\([^)]*\)\s*$/, "").trim();

function findEntry(list, name) {
  const ownName = normalizeMemberName(name);
  if (!ownName) return undefined;
  return splitList(list).find((entry) => normalizeMemberName(ohneKlammer(entry)) === ownName);
}

const getPlaetze = (fahrerEintrag) => fahrerEintrag?.match(/\((\d+)[^)]*\)\s*$/)?.[1] ?? "";

// Spalte "Externe": "Anna Gast (von Max Muster)". In der Klammer steht, wer die Person gemeldet hat.
function getEigeneExterne(list, name) {
  const ownName = normalizeMemberName(String(name ?? "").replace(/[()]/g, ""));
  if (!ownName) return [];
  return splitList(list)
    .filter((entry) => normalizeMemberName(entry.match(/\(von\s([^()]*)\)$/)?.[1]) === ownName)
    .map(ohneKlammer);
}

// Eigener Stand aus den Spalten "Teilnehmer" ("Max Muster"), "Fahrer" ("Max Muster (3)" bzw.
// "Max Muster (3 - Bürgerbus)") und "Externe"
export function getEigeneTeilnahme(termin, name) {
  const fahrerEintrag = findEntry(termin?.Fahrer, name);
  return {
    nimmtTeil: findEntry(termin?.Teilnehmer, name) !== undefined,
    faehrt: fahrerEintrag !== undefined,
    plaetze: getPlaetze(fahrerEintrag),
    buergerbus: /\([^)]*Bürgerbus[^)]*\)\s*$/i.test(fahrerEintrag ?? ""),
    externe: getEigeneExterne(termin?.Externe, name),
  };
}

export const MAX_TEILNEHMER = "Max Anzahl Teilnehmer";

// Höchstzahl der Veranstaltung, null = keine Begrenzung eingetragen
export function getMaxTeilnehmer(termin) {
  const eintrag = String(termin?.[MAX_TEILNEHMER] ?? "").trim();
  return eintrag === "" || Number.isNaN(Number(eintrag)) ? null : Number(eintrag);
}

// Freie Plätze der Veranstaltung (negativ = überbucht), null = keine Begrenzung.
// Die Gesamtzahl enthält die Externen bereits.
export function getFreieVeranstaltungsplaetze(termin) {
  const max = getMaxTeilnehmer(termin);
  return max === null ? null : max - getFahrtenplanung(termin).gesamt;
}

export function isAusgebucht(termin) {
  const frei = getFreieVeranstaltungsplaetze(termin);
  return isExternerTermin(termin) && frei !== null && frei <= 0;
}

// Teilnehmerzahl und Mitfahrplätze eines Termins.
// Die Zahl beim Fahrer sind die Personen, die er zusätzlich zu sich selbst mitnimmt. Fahrer, die
// selbst teilnehmen, brauchen keinen Platz und werden deshalb abgezogen.
export function getFahrtenplanung(termin) {
  const teilnehmer = splitList(termin?.Teilnehmer);
  const externe = splitList(termin?.Externe).length;
  const fahrer = splitList(termin?.Fahrer);
  const gesamt = teilnehmer.length + externe;
  const teilnehmendeFahrer = fahrer.filter((entry) => findEntry(termin?.Teilnehmer, ohneKlammer(entry)) !== undefined).length;
  const plaetze = fahrer.reduce((summe, entry) => summe + Number(getPlaetze(entry)), 0);
  const mitfahrer = gesamt - teilnehmendeFahrer;
  return {
    gesamt,
    externe,
    fahrer: fahrer.length,
    plaetze,
    mitfahrer,
    fehlend: Math.max(0, mitfahrer - plaetze),
    frei: Math.max(0, plaetze - mitfahrer),
  };
}

// Hinweistext, wenn die Plätze nicht reichen, sonst ""
export function getFahrerHinweis(termin) {
  const { fehlend } = getFahrtenplanung(termin);
  if (!isExternerTermin(termin) || fehlend === 0) return "";
  return `Zu wenig Fahrer vorhanden: ${fehlend} ${fehlend === 1 ? "Person muss" : "Personen müssen"} noch befördert werden.`;
}

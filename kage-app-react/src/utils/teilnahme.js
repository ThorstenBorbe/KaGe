import { normalizeMemberName } from "./memberName";

// Nur Termine mit Intern = FALSE haben eine Anmeldung (leere Werte zählen nicht dazu)
export function isExternerTermin(termin) {
  return String(termin?.Intern ?? "").trim().toLowerCase() === "false";
}

function findEntry(list, name) {
  const ownName = normalizeMemberName(name);
  if (!ownName) return undefined;
  return String(list ?? "")
    .split(/[,;\r\n](?![^(]*\))/)
    .find((entry) => normalizeMemberName(entry.replace(/\([^)]*\)\s*$/, "")) === ownName);
}

// Eigener Stand aus den Spalten "Teilnehmer" ("Max Muster") und "Fahrer" ("Max Muster (3)" bzw. "Max Muster (3 - Bürgerbus)")
export function getEigeneTeilnahme(termin, name) {
  const fahrerEintrag = findEntry(termin?.Fahrer, name);
  return {
    nimmtTeil: findEntry(termin?.Teilnehmer, name) !== undefined,
    faehrt: fahrerEintrag !== undefined,
    plaetze: fahrerEintrag?.match(/\((\d+)[^)]*\)\s*$/)?.[1] ?? "",
    buergerbus: /\([^)]*Bürgerbus[^)]*\)\s*$/i.test(fahrerEintrag ?? ""),
  };
}

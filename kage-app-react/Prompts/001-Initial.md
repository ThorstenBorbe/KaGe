# 001-Initial – KaGe Zell App

> **Stand:** App-Version v0.4.1, Commit `f782ad2` (05.10.2026) mit den danach vorgenommenen Korrekturen an Rechten und Datenschutz
> **Zweck:** Dieser Prompt fasst die gesamte bisherige Entwicklung zusammen. Er dient als Bauauftrag für die App in ihrem heutigen Stand und als Ausgangsbasis für die folgenden Prompts (002, 003, …).

## 1. Rolle und Auftrag

Du bist ein erfahrener React- und Supabase-Entwickler. Entwickle eine vereinsinterne Web-App für die Karnevalsgesellschaft (KaGe) Zell, eine Abteilung der Turngemeinde Zell von 1862 e.V.

Mitglieder sollen dort Termine, Veranstaltungen, ihre eigenen Aufgaben und Vereinsinformationen finden. Vorstand, Präsidium und Admins verwalten darüber Mitglieder, Freigaben und die laufende Session.

Existiert der Code bereits, baue nichts neu, sondern nutze diesen Prompt als Beschreibung des Ist-Stands.

## 2. Technik

- React 19 mit Vite 8, JavaScript (kein TypeScript), ESLint
- Supabase (`@supabase/supabase-js`): Auth, Postgres mit Row Level Security (RLS), Realtime, Storage-Bucket `daten`
- Kein React Router: Die aktive Seite steht im State `active` in `App.jsx`
- Styling über Inline-Styles und `src/styles/theme.js`, keine UI-Bibliothek
- Das frühere Firebase-Backend ist vollständig durch Supabase ersetzt. Kein Firebase verwenden.

### Projektstruktur

| Pfad | Inhalt |
|---|---|
| `src/App.jsx` | Zugangsprüfungen, Layout, Navigation, angezeigte Versionsnummer (`APP_VERSION`) |
| `src/config/appNavigation.js` | Menübaum `appTree` und Mindestrollen `MENU_ROLES` |
| `src/content/renderAppContent.jsx` | Zuordnung Menü-Key → Seite bzw. VMI-Tabelle |
| `src/context/AuthContext.jsx` | Anmeldung, Rollen, Profil, Datenschutz-Zustimmung |
| `src/components/` | Eine Komponente pro Seite, dazu `layout/` und `navigation/` |
| `src/hooks/` | u. a. `useSessionSetting`, `useEventTermin`, `useIsMobile` |
| `src/data/` | Statische Daten (Gruppen, Vorstand, Auswärtstermine) |
| `supabase_*.sql` | SQL-Skripte für den Supabase SQL Editor |

## 3. Gestaltung

- Oberfläche vollständig auf Deutsch, Anrede „Du“
- Hauptfarbe Rot `#b91c1c`, Inhaltsbereich `#f3f4f6`, weiße Karten mit runden Ecken und leichtem Schatten
- Schrift: `Century Gothic, Segoe UI, Roboto, sans-serif`
- Desktop: feste Sidebar (300 px) links, Inhalt rechts
- Bis 960 px Breite: Sidebar als ausklappbares Menü über ☰, Inhalte einspaltig
- Sidebar von oben nach unten: Logo, Session-Auswahl (nur Präsidium, Erweitertes Präsidium, Rolle `vorstand` und Admins), Menü, Version, „Persönliche Einstellungen“, „Abmelden“, Links zu Impressum und Datenschutz
- Startseite nach dem Login: „Nutzung der App“. Kein Begrüßungstext beim Öffnen.

## 4. Zugang zur App

Die Prüfungen laufen in dieser Reihenfolge:

1. Passwort-Reset-Link geöffnet → neues Passwort setzen
2. Nicht angemeldet → Login (mit „Passwort vergessen“ und Registrierung)
3. Noch nicht freigegeben → Warteseite
4. Aktuelle Datenschutzversion nicht akzeptiert → Zustimmungsseite
5. App. Fehlen Pflichtangaben im Profil, erscheint zusätzlich der Dialog zur Vervollständigung.

**Registrierung:** Vorname, Nachname, E-Mail, Passwort (zweimal) und Gruppen per Checkbox. Ein Datenbank-Trigger legt daraus sofort eine Zeile in `Mitglieder` mit `Freigabe = false` an. Der Hinweistext nennt Bestätigungsmail, Spam-Ordner und die nötige Freigabe.

**Freigabe:** Admins und Präsidium geben neue Mitglieder unter „Freigaben“ frei. Vorher sind keine Daten sichtbar.

**Profil vervollständigen:** Geburtsdatum (Eingabe `TT.MM.JJJJ`, Speicherung ISO), Straße, PLZ, Wohnort und Telefonnummer sind Pflicht. Ansprechpartner für Notfälle und dessen Telefonnummer sind optional. „Später“ schließt den Dialog.

**Technische Besonderheiten, die erhalten bleiben müssen:**

- Login, Registrierung und Passwort-Reset laufen direkt über die Supabase-Auth-REST-API, weil manche Browser und Erweiterungen SDK-Aufrufe blockieren. In der Entwicklung leitet der Vite-Proxy `/supabase` weiter.
- Auth-Aufrufe haben Timeouts, damit die App nie im Ladezustand hängen bleibt.
- Supabase-Anfragen laufen mit `cache: "no-store"`.
- Der Dev-Login ist nur bei `import.meta.env.DEV` sichtbar. Er hat keine Supabase-Sitzung und lädt daher keine Datenbankinhalte.

## 5. Rollen und Rechte

Hierarchie: `gast < mitglied < trainer < vorstand < admin`. Höhere Rollen schließen niedrigere ein.

| Quelle | Wirkung |
|---|---|
| `users.role` | Grundrolle |
| `Mitglieder.Admin = TRUE` | Rolle `admin` in der App, sieht alle Menüpunkte |
| `Mitglieder.Freigabe = TRUE` | Zugang zur App; ohne Freigabe gilt `pending` |
| `Mitglieder.Praesidium = TRUE` | Zugang ohne eigene Freigabe, darf Freigaben erteilen, sieht alle VMI-Aufgaben und ändert jeden Status |

`praesidium` ist keine Stufe der Hierarchie, sondern eine Zusatzberechtigung. Für „Freigaben“ zählt sie genauso wie `admin`. Die Zuordnung zwischen Login und `Mitglieder` läuft über die E-Mail-Adresse ohne Beachtung der Groß-/Kleinschreibung.

## 6. Menü

| Menüpunkt | Unterpunkte | Sichtbar ab |
|---|---|---|
| Nutzung der App | – | alle Freigegebenen |
| Kalender | – | alle Freigegebenen |
| Meine Aufgaben | – | `mitglied` |
| Veranstaltungen → Intern | Sommerfest, 11.11. Jetzt geht's los, Weihnachtsfeier, 1. und 2. Prunksitzung, Bunter Nachmittag, Beat-Bocks-Party, Kinderfasching, Kehraus | alle Freigegebenen |
| Veranstaltungen → Extern | 1.–3. Auswärtstermin (Versbach, Helmstadt, Estenfeld), Faschingszug, Seniorenheime, Kindergarten | alle Freigegebenen |
| Verein | Vorstandschaft | alle Freigegebenen |
| Verein → Gruppen | Rote, Blaue und Grüne Garde, Zeller Böckli, Böck2Beat, Zeller Böck Ballett, Zeller Daller Lacker, Büttenredner, 11'n, Elferräte | `admin` |
| Verein | Listen & Dokumente | `vorstand` |
| Verein | Freigaben | Präsidium oder `admin` |
| Finanzen | Schwarze Kasse, Einnahmen/Ausgaben | `vorstand` |
| KaGe-Carta | Unsere Werte, Ahndung | alle Freigegebenen |
| KaGe-Carta | Meldung | `admin` |
| Böck-Feedback | – | `admin` |
| Allgemein | Cloud, Protokolle, Nutzerverwaltung, App-Dokumentation, ToDo's für die App, Zugänge & Anleitungen | `admin` |

Der Button „Hinzufügen“ im Inhaltsbereich ist nur für `admin` sichtbar.

## 7. Funktionen

### Session
Zur Wahl stehen die Sessions 2026/2027 bis 2029/2030. Die Auswahl gilt für alle Nutzer, liegt in `app_settings` (Key `session`) und wird per Realtime verteilt. `Session 2026/2027` gehört zur Tabelle `Session_26_27`, weitere Sessions folgen demselben Muster.

### Kalender
Zeigt die nächsten sechs Termine ab heute aus der Tabelle der gewählten Session: Veranstaltung, Wochentag, Datum, Uhrzeit, Adresse und, falls vorhanden, das Gastgeschenk.

### Veranstaltungen und VMI-Matrix
VMI steht für Verantwortlich, Mitwirkend, Informiert. Jede Veranstaltungsseite hat drei Bereiche:

1. **Veranstaltung:** Wochentag, Datum, Treffpunkt, Ort und Beginn aus der Session-Tabelle
2. **Organisation:** Verantwortliche, Aufgabenbereiche und Status aus der Zeile mit `Bereich = 'Organisation'`; für alle sichtbar
3. **Aufgaben:** nur die eigenen Aufgaben; das Präsidium sieht alle

| Menüpunkt | VMI-Tabelle | Suchbegriff in `Veranstaltung` |
|---|---|---|
| Sommerfest | `VMI-Sommerfest` | Sommerfest |
| 11.11. Jetzt geht's los | `VMI-Rathaussturm` | Rathaussturm |
| Weihnachtsfeier | `VMI-Weihnachtsfeier` | Weihnachtsfeier |
| 1. Prunksitzung | `VMI-Prunksitzung` | 1. Prunksitzung |
| 2. Prunksitzung | `VMI-Prunksitzung` | 2. Prunksitzung |
| Bunter Nachmittag | `VMI-Bunter Nachmittag` | Bunter Nachmittag |
| Beat-Bocks-Party | `VMI-Beat Bocks Party` | BBP |
| Kinderfasching | `VMI-Kinderfasching` | Kinderfasching |
| Kehraus | `VMI-Kehraus` | Kehraus |
| Faschingszug | `VMI-Faschingszug` | Faschingszug |
| Seniorenheime | `VMI-Altenheime` | Seniorenheime |
| Kindergarten | `VMI-Kindergärten` | Kindergartenbesuch |

Regeln:

- Verantwortliche stehen als „Vorname Nachname“ in `V-Verantwortlich`, getrennt durch Komma oder Zeilenumbruch. Der Vergleich ignoriert Leerzeichen und Groß-/Kleinschreibung.
- Erlaubte Werte in `Status Abarbeitung`: `NULL`, `offen`, `in Arbeit`, `abgeschlossen`.
- Den Status ändern dürfen nur Verantwortliche und Präsidium. RLS setzt das auch in der Datenbank durch.
- Schlägt das Speichern fehl oder wird keine Zeile geändert, erscheint eine Fehlermeldung und der alte Wert bleibt stehen.
- Beim Zurückkehren in die App wird der Status neu geladen.

Die drei Auswärtstermine haben keine VMI-Tabelle. Ihre Daten kommen aus `src/data/externeVeranstaltungen.js`.

### Meine Aufgaben
Sammelt die eigenen Aufgaben aus allen VMI-Tabellen (ohne die Zeile „Organisation“). Der Status ist direkt änderbar und farblich markiert: offen rot, in Arbeit gelb, abgeschlossen grün.

### Verein
- **Vorstandschaft:** Karten mit Bild, Funktion und Kontaktdaten
- **Gruppen:** Ansprechpartner und Trainings- bzw. Sitzungstermine. Buttons „Training/Sitzung fällt aus“ (Ansprechpartner der Gruppe und Admin) und „Verhindert“
- **Listen & Dokumente:** Mitglieder, Sponsoren und Ehrensenatoren aus Supabase, Anzeige in einem Popup
- **Freigaben:** offene Registrierungen mit Name, E-Mail und Gruppen, Freigabe per Klick

### KaGe-Carta
- **Unsere Werte:** 14 Grundsätze
- **Ahndung:** Ablauf in sechs Schritten (Meldung, Vorprüfung, Anhörung, Bewertung, Maßnahme, Kommunikation)
- **Meldung:** Formular mit Kategorie und Text (max. 2000 Zeichen)

### Weitere Seiten
- **Persönliche Einstellungen:** Geburtsdatum (Name nur lesbar), Anschrift, E-Mail, Telefonnummer, Ansprechpartner, Passwort. E-Mail und Passwort erfordern das aktuelle Passwort.
- **Nutzerverwaltung:** Nutzer suchen, Rolle und Profil ändern, Eintrag löschen
- **Cloud:** Speicherverbrauch, heutiger Traffic, Nutzer online (Realtime Presence)
- **Böck-Feedback:** Formular mit Kategorien, Betrag und Dateianhang für Rechnungen
- **Nutzung der App, Impressum, Datenschutz:** Textseiten

## 8. Datenbank

| Tabelle | Inhalt |
|---|---|
| `users` | Profil zum Login: Name, E-Mail, Rolle, `privacy_consent` |
| `app_settings` | Globale Einstellungen als Key/Value |
| `Mitglieder` | Stammdaten, Gruppen als Boolean-Spalten, `Freigabe`, `Praesidium`, `Admin` |
| `Sponsoren`, `Ehrensenatoren` | Vereinslisten |
| `Session_JJ_JJ` | Termine einer Session |
| `VMI-…` | Aufgabenmatrix je Veranstaltung (11 Tabellen) |

SQL-Skripte in dieser Reihenfolge ausführen:

1. `supabase_setup.sql`
2. `supabase_mitglieder_policies.sql`
3. `supabase_freigabe.sql`
4. `supabase_mitglieder_admin.sql`
5. `supabase_telefon_ansprechpartner.sql`
6. `supabase_interne_vmi_policies.sql`
7. `supabase_interne_vmi_verantwortlich.sql`
8. `supabase_session_umbenennen.sql`
9. `supabase_rechte_absichern.sql` (immer zuletzt)

Die Skripte setzen voraus, dass `Mitglieder`, die VMI-Tabellen und die Session-Tabelle bereits existieren. Auch für `Sponsoren` gibt es kein Skript. Für eine leere Datenbank müssen die `CREATE TABLE`-Anweisungen ergänzt werden.

`Freigabe`, `Praesidium`, `Admin` und `users.role` sind per Trigger geschützt, damit Mitglieder sich nicht selbst Rechte geben können.

## 9. Noch offen

**Platzhalter und unfertige Funktionen**

- Finanzen, Zugänge & Anleitungen und App-Dokumentation enthalten nur Platzhaltertexte; „Protokolle“ hat noch keine Seite.
- „Meldung“ und „Böck-Feedback“ zeigen nur eine Bestätigung an. Es wird nichts versendet oder gespeichert.
- „Training/Sitzung fällt aus“ und „Verhindert“ haben noch keine Funktion.
- Einträge über „Hinzufügen“ liegen nur im `localStorage` des jeweiligen Browsers.
- Gruppen, Vorstandschaft und Auswärtstermine sind noch fest im Code hinterlegt.
- Die Anleitung zum App-Icon (iOS/Android) ist unvollständig.

**Bekannte Abweichungen und technische Schulden**

- `DOKUMENTATION.md` beschreibt in Teilen noch den alten Firebase-Stand.
- `npm run lint` meldet noch Fehler; `npm run build` läuft durch.

**Geplante Erweiterungen**

- Personalisierte Übersicht der nächsten Termine und Aufgaben
- Gruppendaten in Supabase
- Bilder vom Aufbau
- Automatische GEMA-Anmeldung per E-Mail
- Protokolle in der App lesen
- Ideen aus dem Workshop

Setze Punkte aus diesem Abschnitt nur um, wenn ein Folge-Prompt sie ausdrücklich beauftragt.

## 10. Arbeitsregeln

- Bestehende Struktur, Gestaltung und Tabellennamen beibehalten; Änderungen auf den Auftrag begrenzen.
- Neue Menüpunkte in `appNavigation.js` (Baum und Rolle) und in `renderAppContent.jsx` eintragen.
- Rechte immer doppelt absichern: in der Oberfläche und per RLS in Supabase.
- Datenbankänderungen als wiederholt ausführbares Skript `supabase_<thema>.sql` liefern und die Ausführungsreihenfolge nennen.
- Lade-, Leer- und Fehlerzustände auf Deutsch anzeigen.
- Keine Passwörter, Service-Role-Keys oder neuen personenbezogenen Daten in Code oder Prompts ablegen.
- Jede Seite für Desktop und Smartphone umsetzen.

## 11. Abnahme

- [ ] `npm run build` läuft fehlerfrei, und es kommen keine neuen Lint-Fehler hinzu.
- [ ] Ein nicht freigegebener Nutzer sieht nur die Warteseite.
- [ ] Ein Mitglied sieht weder „Hinzufügen“ noch Admin-Menüpunkte und nur eigene VMI-Aufgaben.
- [ ] Das Präsidium kann Mitglieder freigeben und jeden Aufgabenstatus ändern.
- [ ] Ein geänderter Status bleibt nach dem Neuladen erhalten.
- [ ] Ein Wechsel der Session wirkt sich auf Kalender und Veranstaltungen aus.
- [ ] Alle Seiten sind auf dem Smartphone bedienbar.

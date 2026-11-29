# Einkaufsroute – Ideen

## Offen
- [x] Geschäft nach Standort wählen (st.loc, Schalter unter Einstellungen → Geschäfte, automatisch mit „Rückgängig“)
- [ ] `supabase/komplett.sql` einmal an einem leeren Test-Projekt prüfen

## Bewusst nicht
- Eigener Mikrofon-Knopf oder KI-Kategorien: Siri-Kurzbefehl und Tastatur-Mikrofon reichen.
- Drehen sperren: Web-Apps auf dem iPhone können die Drehung nicht sperren; stattdessen ist das Querformat-Layout angepasst.
- Eigener Mailversand: Registrieren ohne Bestätigungsmail, vergessene Passwörter setzt der Betreiber (`supabase/passwort_setzen.sql`).
- Vorschaubild eines Rezept-Links automatisch als Foto vom Essen: Der Browser darf fremde Seiten nicht auslesen, dafür bräuchte es einen Helfer im Netz (z. B. Supabase Edge Function oder fremder Dienst). Foto lieber von Hand hinzufügen.

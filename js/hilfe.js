'use strict';
// Hilfe: Erklärungen zum Aufklappen (Einstellungen → Hilfe) und der Schalter „Hinweise anzeigen“.

// ---------- Hinweise anzeigen (gilt nur für dieses Gerät, wie die Darstellung) ----------
// Aus: alle kleinen Bedienhinweise (Klasse „bedien“) verschwinden. Ein: sie erscheinen wieder,
// auch der Hinweis unter der Liste, der sonst nach dem ersten Bearbeiten von selbst verschwindet (S.tipSeen).
function tipsOn() {
  try { return localStorage.getItem('ek_tips') !== 'off'; } catch (_) { return true; }
}
function applyTips() {
  document.documentElement.classList.toggle('notips', !tipsOn());
}
applyTips();
document.addEventListener('change', (e) => {
  if (e.target.id !== 'tipsSwitch') return;
  const on = e.target.checked;
  try { localStorage.setItem('ek_tips', on ? 'on' : 'off'); } catch (_) { /* privat: gilt nur bis zum Schließen */ }
  if (on && S.tipSeen) { S.tipSeen = false; save(); }
  applyTips();
  render();
});

// ---------- Einführung: Willkommens-Hinweise in Liste, Essen und Geschäfte ----------
// Jeder Hinweis erscheint, bis man „Verstanden“ tippt. Gemerkt wird das nur auf diesem Gerät (ek_intro).
// In der Hilfe holt „Einführung nochmal zeigen“ alle zurück.
const INTRO = {
  list: [T('Willkommen! 👋'), T('Schreib oben, was du brauchst, z. B. „Milch, 2 Butter und 500g Pasta“. Die App sortiert alles nach Kategorien. <b>Tippen</b> hakt ab, <b>gedrückt halten</b> bearbeitet.</p><p>Unter Einstellungen → <b>Geschäfte</b> kannst du dein Geschäft anlegen. Dann sortiert sich die Liste nach deinem Weg durch den Laden. Mehr steht unter Einstellungen → Hilfe.')],
  meals: [T('Eure Essen'), T('Sammle hier Gerichte mit ihren Zutaten. Antippen setzt die Zutaten auf die Einkaufsliste, passend zur Personenanzahl. Leg dein erstes Essen mit „+ Neues Essen“ an.')],
  stores: [T('Geschäfte (optional)'), T('Leg dein Geschäft an und teile es in <b>Bereiche</b> ein, in der Reihenfolge deines Laufwegs (z. B. Obst, Brot, Kühlregal). Jedem Bereich ordnest du <b>Kategorien</b> zu. Dann sortiert sich die Liste genau so, wie du durch den Laden gehst.</p><p>Liegt ein einzelnes <b>Produkt</b> woanders als seine Kategorie, zieh es in der Liste in den richtigen Bereich oder trag es hier beim Bereich unter „Produkte“ ein. Das gilt dann nur für dieses Geschäft.</p><p>Brauchst du keine Geschäfte, schalte „In der Liste verwenden“ aus.')]
};
function introSeen() {
  try { return JSON.parse(localStorage.getItem('ek_intro') || '{}') || {}; } catch (_) { return {}; }
}
function setIntroSeen(v) {
  try { localStorage.setItem('ek_intro', JSON.stringify(v)); } catch (_) { /* privat: Hinweis kommt beim nächsten Start wieder */ }
}
function introCard(key) {
  if (introSeen()[key] || !INTRO[key]) return '';
  const [title, text] = INTRO[key];
  return `<div class="intro" role="note"><strong>${title}</strong><p>${text}</p><button type="button" class="link" data-act="introok" data-key="${key}">${T('Verstanden')}</button></div>`;
}
function introDismiss(key) { setIntroSeen({ ...introSeen(), [key]: 1 }); }
// Bisherige Nutzer (Daten schon da): alle Hinweise als gesehen markieren, aber nur beim allerersten Mal
function introSkipAll() {
  try { if (localStorage.getItem('ek_intro') !== null) return; } catch (_) { return; }
  setIntroSeen(Object.fromEntries(Object.keys(INTRO).map((k) => [k, 1])));
}

// ---------- Über diese App ----------
// Der Text steht nur in ueber.html (englisch: about.html; die Gast-Ansicht verlinkt die Datei direkt). In der App erscheint er als normale
// Unterseite (Zurück-Pfeil, Wisch vom Rand): Die Abschnitte (.abox) werden aus der Datei übernommen, offline aus dem Cache.
async function aboutPage() {
  openPage('about', T('Über diese App'), `<p class="sheetnote">${T('Wird geladen …')}</p>`);
  let html;
  try {
    const doc = new DOMParser().parseFromString(await (await fetch(LANG === 'en' ? 'about.html' : 'ueber.html')).text(), 'text/html');
    html = [...doc.querySelectorAll('.abox')].map((b) => b.outerHTML).join('');
  } catch (_) { /* unten: Hinweis */ }
  if (pageTop() !== 'about') return; // inzwischen zurückgegangen
  openPage('about', T('Über diese App'), html ? `<div class="about">${html}</div>` : `<p class="sheetnote">${T('Konnte gerade nicht geladen werden. Bitte später nochmal versuchen.')}</p>`);
}

// ---------- Hilfe-Seite ----------
// Ein Thema zum Aufklappen. Inhalt: Absätze und Aufzählungen als HTML (feste Texte, keine Nutzerdaten).
const helpTopic = (title, html, icon = '') => `<details class="helpsec"><summary>${icon}<span>${title}</span></summary><div class="helpbody">${html}</div></details>`;
const ICON_SHARE = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" class="inl"><path d="M12 3v12M7.5 7.5L12 3l4.5 4.5M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function helpPage() {
  const en = LANG === 'en' ? HELP_EN() : null; // englische Fassung der Themen: js/en.js (bei Änderungen dort nachziehen)
  const topics = [
    helpTopic(T('Die App aufs iPhone holen'), en ? en.iphone : `
      <ol>
        <li>Die Adresse der App in <b>Safari</b> öffnen.</li>
        <li>Unten auf <b>Teilen</b> ${ICON_SHARE} tippen.</li>
        <li><b>„Zum Home-Bildschirm“</b> wählen.</li>
      </ol>
      <p>Danach kannst du die App über das neue Symbol auf dem Home-Bildschirm öffnen.</p>
      <p>Sie hat dort einen eigenen Speicher. Wenn du dich anmeldest, werden deine Listen, Kategorien, Essen und Geschäfte synchronisiert.</p>`),
    helpTopic(T('Die Liste bedienen'), en ? en.list : `
      <ul>
        <li><b>Liste wählen oder anlegen:</b> unten ein zweites Mal auf ${TAB_ICONS.list} „Liste“ tippen.</li>
        <li><b>Hinzufügen:</b> oben eintippen und mit + bestätigen. Mehrere Dinge auf einmal gehen auch: einfach durch Komma trennen, z. B. „Milch, Brot, 2 Butter“. Eine Zahl am Anfang wird zur Menge.<br>
          Du kannst auch <b>sprechen</b>: ins Feld tippen und auf der Tastatur das Mikrofon drücken, z. B. „Ich brauche noch Milch, Brot und zwei Butter“.</li>
        <li><b>Gedrückt halten:</b> Eintrag bearbeiten (Name, Menge, Notiz, Foto). Im Sheet <b>nach oben wischen</b> zeigt Kategorie und Bereich.</li>
        <li><b>Halten und ziehen:</b> umsortieren, zum Beispiel nach Wichtigkeit. Ziehst du einen Eintrag zu einer anderen Kategorie oder einem anderen Bereich, merkt sich die App das. Mit „Rückgängig“ lässt es sich zurücknehmen.</li>
        <li><b>Mehrere auf einmal:</b> Nach dem Ziehen wackelt die Liste. Jetzt wählt Antippen Einträge aus. Unter „Aktionen“ kannst du sie auf eine andere Liste verschieben, zu einem Essen hinzufügen, als neues Essen anlegen oder löschen. „Fertig“ beendet das.</li>
        <li><b>Wischen</b> nach links oder rechts: was dann passiert, stellst du unter Einstellungen → Wischen ein.</li>
        <li><b>Tippen:</b> abhaken. Der Eintrag rutscht kurz danach nach „Erledigt“. Nochmal tippen macht es rückgängig.</li>
        <li><b>Vielleicht fällig:</b> Kaufst du etwas regelmäßig (mindestens dreimal), schlägt die App es über der Liste vor, sobald es wieder Zeit dafür ist. Antippen setzt es auf die Liste, × blendet den Vorschlag eine Weile aus. Unter Einstellungen → Vorschläge siehst du, was erkannt wurde, kannst den Rhythmus ändern und eigene Vorschläge anlegen.</li>
      </ul>`),
    helpTopic(T('Mit Siri hinzufügen'), en ? en.siri : `
      <p>Mit einem <b>Kurzbefehl</b> sagst du „Hey Siri, Einkauf“ und dann einfach, was fehlt, z. B. „Milch und zwei Butter“. Das klappt auch bei gesperrtem iPhone.</p>
      <p>Einrichten unter Einstellungen → Konto und Gruppen → <b>Siri</b> (dafür musst du angemeldet sein). Dort wählst du die Liste und bekommst eine Schritt-für-Schritt-Anleitung mit allem zum Kopieren.</p>
      <p>Die Einträge erscheinen auf der Liste, sobald jemand aus der Gruppe die App offen hat.</p>`),
    helpTopic(T('Einkaufsliste und einfache Liste'), en ? en.types : `
      <p>Beim Anlegen (oder unter „Liste bearbeiten“) wählst du die <b>Art</b>:</p>
      <ul>
        <li><b>Einkaufsliste:</b> sortiert sich nach dem Laufweg im gewählten Geschäft und nach Kategorien.</li>
        <li><b>Einfache Liste:</b> für Filme, Packlisten, Ideen. Keine Kategorien, du bestimmst die Reihenfolge.
          Unten in der Liste legst du <b>Abschnitte</b> an. Abschnitt antippen: Neues kommt dorthin. Abschnitt gedrückt halten: umbenennen, verschieben, löschen.</li>
        <li>Bei einfachen Listen wählst du auch, ob Abgehaktes nach unten rutscht oder durchgestrichen stehen bleibt (praktisch für Packlisten).</li>
        <li><b>Mit jemandem ohne Konto teilen:</b> Liste bearbeiten → „Per Link teilen“. Wer den Link hat, sieht nur diese Liste im Browser, kann abhaken und etwas hinzufügen, aber nichts löschen. „Teilen beenden“ macht den Link ungültig.</li>
      </ul>`),
    helpTopic(T('Geschäfte und Grundriss'), en ? en.stores : `
      <ul>
        <li>Brauchst du keine Geschäfte, schalte sie unter Einstellungen → Geschäfte → <b>„In der Liste verwenden“</b> aus. Die Liste sortiert dann nur nach Kategorien. Das gilt nur für dein Gerät, die anderen in der Gruppe sehen weiter ihr Geschäft.</li>
        <li>Lege für jedes Geschäft seine <b>Bereiche</b> in der Reihenfolge deines Laufwegs an und wähle, welche Kategorien dort liegen. Die Liste sortiert sich dann genau so.</li>
        <li>Der <b>Grundriss</b> ist optional: Bereiche einzeichnen hilft beim Wiederfinden, für die Sortierung reicht die Reihenfolge.</li>
        <li><b>Geschäft nach Standort:</b> Stehst du im Laden, tippe beim Geschäft im Menü (…) auf „Standort hier merken“. Öffnest du die App später dort, sortiert die Liste automatisch nach diesem Geschäft („Rückgängig“ nimmt es zurück). Bist du nicht in der Nähe eines gemerkten Geschäfts, sortiert sie nach Kategorien. Abschalten kannst du das unter Einstellungen → Geschäfte. Dein eigener Standort wird dabei nicht gespeichert.</li>
        <li>Liegt ein Produkt woanders als seine Kategorie, ziehe es in der Liste in den richtigen Bereich, wähle im Eintrag den „Bereich“ oder trag es beim Geschäft im Bereich unter „Produkte“ ein. Das gilt dann nur für dieses Geschäft.</li>
        <li>Liegt eine Kategorie in mehreren Bereichen, markiert der <b>★</b>, welcher Bereich hauptsächlich für diese Kategorie verwendet werden soll.</li>
      </ul>`),
    helpTopic(T('Kategorien und Stichwörter'), en ? en.cats : `
      <ul>
        <li>Die App ordnet neue Einträge anhand von <b>Stichwörtern</b> einer Kategorie zu („Tomaten“ → Obst & Gemüse).</li>
        <li>Ordnest du einen Eintrag selbst um, <b>lernt</b> sie das für das nächste Mal.</li>
        <li><b>Stichwörter mit Stern</b> gelten für ganze Wortgruppen: „tk*“ erkennt alles, was mit TK beginnt (TK Erbsen, TK-Spinat), „*saft“ alles, was auf saft endet (Orangensaft, Apfelsaft).</li>
        <li>Unter Einstellungen → Kategorien siehst du alle Stichwörter, legst eigene Kategorien an und bestimmst die Reihenfolge, wenn kein Geschäft gewählt ist (gedrückt halten zum Sortieren).</li>
      </ul>`),
    helpTopic(T('Essen'), en ? en.meals : `
      <ul>
        <li><b>Antippen:</b> Zutaten auswählen, Personenanzahl anpassen und mit einem Tipp auf die Liste setzen. Die Mengen rechnen sich mit.</li>
        <li><b>Basis</b>-Zutaten (z. B. Salz, Öl) hast du meist da: sie sind nicht vorausgewählt.</li>
        <li><b>Tags</b> sind kurze Merkmale wie „schnell“ oder „Nudeln“.<br>
          Du vergibst sie beim Bearbeiten eines Essens.<br>
          Tippst du oben auf einen Tag, siehst du nur Essen mit diesem Tag (bei mehreren nur die, die alle haben). Mit + legst du neue Tags an.</li>
        <li><b>★</b> ist der Tag für deine <b>Favoriten</b>. Favoriten stehen in der Übersicht immer oben.</li>
        <li><b>Zufälliges Essen</b> wählt eins aus, passend zu den gewählten Tags. Der Würfel würfelt neu.</li>
        <li><b>Gedrückt halten:</b> Essen bearbeiten (Zutaten, Tags, Bilder, Kochanleitung).</li>
        <li><b>Bilder:</b> Jedes Essen kann ein <b>Foto vom Essen</b> (erscheint in der Übersicht) und ein Bild vom <b>Rezept</b> haben, z. B. einen Screenshot (nur im Essen). Antippen zeigt ein Bild groß, im Vollbild wischst du zum anderen. Steht in der Kochanleitung ein Link zu einem Rezept im Netz, erscheint er als Knopf „Rezept öffnen“.</li>
      </ul>`),
    helpTopic(T('Gruppen'), en ? en.groups : `
      <ul>
        <li>Du siehst immer <b>alles</b> aus allen deinen Gruppen. Die Gruppe regelt nur, <b>wer etwas mitsieht</b>.</li>
        <li><b>Persönlich</b> siehst nur du. Weitere Gruppen (z. B. „Einkauf“) kannst du mit anderen teilen.</li>
        <li>Das Symbol ${ICON_GROUP} zeigt, zu welcher Gruppe eine Liste oder ein Geschäft gehört.</li>
        <li>Gruppe ändern: Liste oder Geschäft bearbeiten → „Gruppe“. Beim Essen ganz unten beim ${ICON_GROUP}.</li>
        <li>Wählst du für eine Liste ein Geschäft aus einer anderen Gruppe, fragt die App, ob es mit umziehen soll, damit alle danach sortieren können.</li>
        <li><b>Kategorien und Stichwörter</b> gehören zu einer Gruppe und werden mit ihr geteilt. Was die App dazulernt, lernt sie für alle in der Gruppe.<br>
          Unter Kategorien wählst du bei „Stichwörter von“, welche Gruppe deine Listen zum Einordnen verwenden.<br>
          Mit „Von anderer Gruppe übernehmen“ (ganz unten bei den Kategorien) holst du Kategorien und Stichwörter aus einer anderen Gruppe dazu.</li>
        <li>Unter Einstellungen → Konto und Gruppen kannst du neue Gruppen anlegen, einer Gruppe beitreten oder sie wieder verlassen.</li>
        <li><b>Einladen und Mitglieder entfernen</b> kann nur, wer die Gruppe angelegt hat (steht bei den Mitgliedern als „verwaltet“). Verlässt diese Person die Gruppe, übernimmt das Mitglied, das am längsten dabei ist. Umbenennen dürfen alle.</li>
      </ul>`, ICON_GROUP),
    helpTopic(T('Konto, Abgleich und Sicherung'), en ? en.account : `
      <ul>
        <li>Wenn du angemeldet bist, gleicht die App deine Daten automatisch ab: jedes Mal, wenn du sie öffnest, und danach alle paar Sekunden, solange sie geöffnet ist. Änderungen der anderen in deinen Gruppen siehst du so nach kurzer Zeit auch bei dir.</li>
        <li><b>Ohne Netz</b> kannst du die App ganz normal weiter benutzen, zum Beispiel im Laden ohne Empfang. Deine Änderungen werden abgeglichen, sobald du wieder Netz hast.</li>
        <li>Ändern zwei Personen gleichzeitig denselben Eintrag, bleibt die Änderung erhalten, die zuletzt abgeglichen wurde.</li>
        <li><b>Passwort ändern:</b> unter Einstellungen → Konto und Gruppen. Hast du es vergessen, frag die Person, die die App betreut. Sie kann dir ein neues setzen.</li>
        <li><b>Abmelden:</b> Wenn du dich abmeldest, bleiben deine Daten auf diesem Gerät erhalten. Sie werden dann nur nicht mehr abgeglichen.</li>
        <li><b>Sicherung:</b> Unter Einstellungen → Konto und Gruppen → Daten sichern und übertragen kannst du alles als Datei oder als Text sichern. So nimmst du deine Daten auch auf ein anderes Gerät mit.</li>
      </ul>`),
    helpTopic(T('Neue Version'), en ? en.version : `
      <p>Die App aktualisiert sich von selbst, sobald es eine neue Version gibt. Wenn du sofort nachsehen möchtest, öffne die Einstellungen und ziehe die Seite <b>ganz oben nach unten</b>. Welche Version du gerade hast, steht ganz unten in den Einstellungen.</p>`),
  ];
  openPage('help', T('Hilfe'), `
    <div class="group"><label class="sheetbtn swrow"><span>${T('Hinweise anzeigen')}<small>${T('Kleine Bedienhinweise unter Listen und Essen')}</small></span><input type="checkbox" switch id="tipsSwitch"${tipsOn() ? ' checked' : ''}></label><label class="sheetbtn swrow"><span class="funicon" aria-label="${T('Kleine Späße')}">🎉</span><input type="checkbox" switch id="funSwitch"${funOn() ? ' checked' : ''}></label><button type="button" class="sheetbtn swrow" data-act="introreset"><span>${T('Einführung nochmal zeigen')}<small>${T('Willkommens-Hinweise in Liste, Essen und Geschäfte')}</small></span><span class="swicon" aria-hidden="true">↺</span></button></div>
    <div class="helplist">${topics.join('')}</div>`); // ohne Neuaufbau beim Abgleich: aufgeklappte Themen bleiben offen
}

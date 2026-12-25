import { getAll, putItem, deleteItem, getPrefs, savePrefs, getActiveProgram, setActiveProgram, calculateProgram as calc, createProgramFromGoal, saveSessionHistory, exportData, importData, uid, EXERCISE_LIBRARY as LIB } from "./storage.js";
import { navHTML } from "./nav.js";
import { esc } from "./escape.js";
import { speak } from "./sound.js";
import { toast } from "./notifications.js";
import { initMusicGlobal } from "./music.js";

const $ = (s) => document.querySelector(s);
const view = $("#view");
const day = (d = new Date()) => new Date(d).toLocaleDateString("sv");
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const BELTS = [["blanche", "#f4f4f0"], ["jaune", "#f5d033"], ["orange", "#f08a24"], ["verte", "#2f9e57"], ["bleue", "#2b6fd6"], ["marron", "#7a4a2b"], ["noire", "#08080a"]];
let draft = null, run = null, lock = null, installer = null;
const download = (name, text, type) => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type })); link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
const cell = (v) => `"${String(v ?? "").replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;

function stats(history) {
  const xp = history.reduce((n, h) => n + (h.xp || 0), 0);
  const days = new Set(history.map((h) => day(h.date)));
  const d = new Date(); let streak = 0;
  if (!days.has(day(d))) d.setDate(d.getDate() - 1);
  while (days.has(day(d))) { streak++; d.setDate(d.getDate() - 1); }
  const today = history.filter((h) => day(h.date) === day()).reduce((n, h) => n + (h.duration || 0), 0);
  return { xp, streak, today: Math.round(today / 60), belt: Math.min(6, Math.floor(xp / 500)) };
}

const card = (p) => `<div class="card" data-name="${esc(String(p.name).toLowerCase())}"><div class="row"><div class="grow"><strong>${esc(p.name)}</strong><p>exercices : ${calc(p).exerciseCount},  ${calc(p).totalMinutes} min, ${calc(p).difficulty.toLowerCase()}</p></div>
  <button class="primary" data-a="start" data-id="${esc(p.id)}">Lancer</button><button data-a="edit" data-id="${esc(p.id)}">Modifier</button><button data-a="copy" data-id="${esc(p.id)}">Dupliquer</button><button data-a="fav" data-id="${esc(p.id)}" aria-pressed="${Boolean(p.favorite)}" aria-label="Favori">${p.favorite ? "★" : "☆"}</button></div></div>`;

const views = {
  async accueil() {
    const [history, programs, plans] = await Promise.all(["history", "programs", "plans"].map(getAll));
    const s = stats(history), [name, color] = BELTS[s.belt];
    const todo = plans.filter((x) => String(x.date).slice(0, 10) === day());
    const p = getPrefs(), goal = Math.max(1, Number(p.dailyGoal) || 20);
    return `<h1>${p.name ? `Bonjour, ${esc(p.name)}` : "Wistoria Training"}</h1>
    ${p.onboarded ? "" : `<div class="card welcome"><strong>Bienvenue</strong><p>Deux réglages pour commencer. Échauffe-toi avant d’étirer et arrête en cas de douleur.</p>
      <label>Ton prénom (facultatif)<input id="wName" maxlength="30"></label><label>Objectif par jour (min)<input id="wGoal" type="number" min="1" value="20"></label><h2></h2><button class="primary" data-a="welcome">C’est parti</button></div>`}
    <label>Objectif du jour : ${s.today} sur ${goal} min<progress max="${goal}" value="${Math.min(goal, s.today)}"></progress></label>
    <div class="card" style="--belt:${color}"><strong>Ceinture ${name}</strong><div class="belt"></div><p>${s.belt < 6 ? `${500 - (s.xp % 500)} XP avant la ceinture ${BELTS[s.belt + 1][0]}` : `${s.xp} XP`}</p></div>
    <div class="three"><div class="card"><div class="big">${s.streak}</div>jours d’affilée</div><div class="card"><div class="big">${s.today}</div>min aujourd’hui</div><div class="card"><div class="big">${Number(getPrefs().dailyGoal) || 20}</div>min d’objectif</div></div>
    <button class="primary" data-a="quick">Démarrer une séance rapide</button>
    ${todo.length ? `<h2>Prévu aujourd’hui</h2>${todo.map((x) => `<div class="card">${esc(x.title)}</div>`).join("")}` : ""}
    <h2>Tes programmes</h2>${programs.slice(-3).reverse().map(card).join("") || "<p>Aucun programme. Crée le premier dans l’onglet Programmes.</p>"}
    <p><a class="btn" href="privacy.html">Confidentialité</a></p><p>Créateur : Dr Birame Laye</p>`;
  },
  async programmes() {
    if (draft) return `<h1>Modifier le programme</h1><label>Nom<input data-f="name" value="${esc(draft.name)}"></label>
      ${draft.exercises.map((e, i) => `<div class="card"><label>Exercice<input data-i="${i}" data-f="name" value="${esc(e.name)}"></label><div class="three">
      ${[["duration", "Durée (s)"], ["sets", "Séries"], ["rest", "Repos (s)"]].map(([f, l]) => `<label>${l}<input type="number" min="0" data-i="${i}" data-f="${f}" value="${Number(e[f]) || 0}"></label>`).join("")}</div>
      <div class="row"><button data-a="up" data-id="${i}">Monter</button><button data-a="drop" data-id="${i}">Retirer</button></div></div>`).join("")}
      <label>Ajouter un exercice<select data-add><option value="">Choisir…</option>${LIB.map((e, i) => `<option value="${i}">${esc(e.name)}</option>`).join("")}<option value="x">Exercice libre</option></select></label>
      <h2></h2><div class="row"><button class="primary" data-a="save">Enregistrer</button><button data-a="cancel">Annuler</button><button data-a="del">Supprimer</button></div>`;
    const programs = await getAll("programs");
    return `<h1>Programmes</h1><button class="primary" data-a="new">Nouveau programme</button><h2>Créer selon un objectif</h2><div class="row">${["Grand écart", "High kicks", "Mobilité", "Récupération", "Combat"].map((g) => `<button data-a="gen" data-id="${g}">${g}</button>`).join("")}</div>
    <h2>Mes programmes</h2><input type="search" data-search placeholder="Rechercher un programme" aria-label="Rechercher">${programs.sort((a, b) => Boolean(b.favorite) - Boolean(a.favorite)).map(card).join("") || "<p>Choisis un objectif pour créer ton premier programme.</p>"}`;
  },
  async seance() {
    if (!run) return `<h1>Séance</h1><p>Choisis un programme à lancer.</p><h2></h2>${(await getAll("programs")).map(card).join("")}<button data-a="quick">Séance rapide</button>`;
    const s = run.steps[run.i];
    return `<div class="${s.rest ? "rest" : ""}"><h1>${s.prep ? "Prépare-toi" : s.rest ? "Repos" : esc(s.ex.name)}</h1>${!s.rest && String(s.ex.media).startsWith("assets/") ? `<img class="pose" src="${esc(s.ex.media)}" alt="">` : ""}<div class="steps">${run.steps.map((_, i) => `<i class="${i < run.i ? "on" : ""}"></i>`).join("")}</div>
    <div class="big clock" id="clock">${mmss(run.left)}</div><p>${s.rest ? `Ensuite : ${esc(s.ex.name)}` : `Série ${s.set} sur ${s.sets}. ${esc(s.ex.cues)}`}</p><h2></h2>
    <div class="row"><button class="primary grow" data-a="pause">${run.end ? "Pause" : run.i || run.left < s.sec ? "Reprendre" : "Démarrer"}</button><button data-a="skip">Passer</button><button data-a="stop">Terminer</button><button data-a="full">Plein écran</button></div></div>`;
  },
  async suivi() {
    const [history, plans, programs] = await Promise.all(["history", "plans", "programs"].map(getAll));
    const week = [...Array(7)].map((_, k) => { const d = new Date(); d.setDate(d.getDate() - 6 + k); return [d.toLocaleDateString("fr-FR", { weekday: "short" }), Math.round(history.filter((h) => day(h.date) === day(d)).reduce((n, h) => n + h.duration, 0) / 60)]; });
    const max = Math.max(1, ...week.map((w) => w[1]));
    const done = new Set(history.map((h) => day(h.date)));
    const heat = [...Array(35)].map((_, k) => { const d = new Date(); d.setDate(d.getDate() - 34 + k); return `<i class="${done.has(day(d)) ? "on" : ""}" title="${d.toLocaleDateString("fr-FR")}"></i>`; }).join("");
    return `<h1>Suivi</h1><div class="three"><div class="card"><div class="big">${history.length}</div>séances</div><div class="card"><div class="big">${Math.round(history.reduce((n, h) => n + (h.duration || 0), 0) / 60)}</div>minutes</div><div class="card"><div class="big">${stats(history).xp}</div>XP</div></div>
    <div class="card"><p>Régularité sur 5 semaines</p><div class="heat">${heat}</div></div><div class="card">${week.map(([l, m]) => `<div class="row"><span style="width:42px">${l}</span><span style="height:12px;width:${m / max * 65}%;background:var(--teal)"></span>${m} min</div>`).join("")}</div>
    <h2>Planifier</h2><div class="card"><label>Date<input type="date" id="pDate" value="${day()}"></label><label>Programme<select id="pProg">${programs.map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("")}</select></label><h2></h2><button data-a="plan">Ajouter au planning</button></div>
    ${plans.filter((x) => String(x.date).slice(0, 10) >= day()).sort((a, b) => String(a.date).localeCompare(b.date)).map((x) => `<div class="card row"><span class="grow">${esc(x.date)} : ${esc(x.title)}</span><button data-a="unplan" data-id="${esc(x.id)}">Retirer</button></div>`).join("")}
    <h2>Historique</h2>${history.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20).map((h) => `<div class="card"><strong>${esc(h.programName)}</strong><p>${new Date(h.date).toLocaleDateString("fr-FR")}, ${mmss(Math.round(h.duration))}, ${Number(h.xp) || 0} XP</p></div>`).join("") || "<p>Termine une séance pour la voir ici.</p>"}`;
  },
  async plus() {
    const p = getPrefs();
    return `<h1>Plus</h1><div class="row"><a class="btn grow" href="music.html">Musique</a><a class="btn grow" href="activity.html">Activité GPS</a></div>
    <h2>Réglages</h2><label>Objectif par jour (min)<input type="number" data-p="dailyGoal" value="${Number(p.dailyGoal) || 20}"></label>
    <label>Thème<select data-p="theme"><option value="dark">Sombre</option><option value="light" ${p.theme === "light" ? "selected" : ""}>Clair</option></select></label>
    <label>Annonces vocales<select data-p="voiceEnabled"><option value="true">Oui</option><option value="false" ${p.voiceEnabled ? "" : "selected"}>Non</option></select></label>
    <label>Volume de la voix<input type="range" min="0" max="1" step="0.05" data-p="soundVolume" value="${Number(p.soundVolume)}"></label>
    <label>Vibration<select data-p="vibrationEnabled"><option value="true">Oui</option><option value="false" ${p.vibrationEnabled ? "" : "selected"}>Non</option></select></label>
    <label>Poids (kg), pour les calories<input type="number" min="20" data-p="weight" value="${Number(p.weight) || 70}"></label>
    <h2>Aide</h2>${[["Comment créer une séance ?", "Dans Programmes, choisis un objectif ou crée un programme, puis ajoute tes exercices."], ["Que signifient les ceintures ?", "Tu gagnes des XP à chaque séance. Tous les 500 XP, tu passes à la ceinture suivante."], ["Comment garder mes données ?", "Elles restent sur cet appareil. Exporte une sauvegarde avant de changer de téléphone."], ["Un conseil de sécurité ?", "Échauffe-toi avant d’étirer et arrête en cas de douleur."]].map(([q, r]) => `<details class="card"><summary>${q}</summary><p>${r}</p></details>`).join("")}
    <p><a class="btn" href="privacy.html">Confidentialité</a></p>
    <h2>Application</h2><div class="row">${installer ? '<button class="primary" data-a="install">Installer l’application</button>' : "<p>Pour l’installer, utilise « Ajouter à l’écran d’accueil » dans le menu du navigateur.</p>"}</div>
    <h2>Sauvegarde</h2><div class="row"><button data-a="csv">Historique en tableur (CSV)</button><button data-a="export">Exporter mes données</button></div><p><label>Importer une sauvegarde<input type="file" accept=".json" data-import></label></p>
    <h2>Zone sensible</h2><button class="danger" data-a="wipe">Effacer toutes mes données</button>
    <h2>À propos</h2><p>Wistoria Training, version 3.1. Créateur : Dr Birame Laye.</p>`;
  }
};

const route = () => (views[location.hash.slice(1)] ? location.hash.slice(1) : "accueil");
async function render() {
  document.documentElement.dataset.theme = getPrefs().theme;
  view.innerHTML = await views[route()]();
  $("#nav").innerHTML = navHTML(route());
}
const go = (h) => (route() === h ? render() : (location.hash = h));

function start(p) {
  const steps = [];
  p.exercises.forEach((ex) => {
    const sets = Math.max(1, Number(ex.sets) || 1);
    for (let set = 1; set <= sets; set++) {
      steps.push({ ex, set, sets, sec: Math.max(5, Number(ex.duration) || 30) });
      if (set < sets && ex.rest > 0) steps.push({ ex, set, sets, rest: true, sec: Number(ex.rest) });
    }
  });
  if (!steps.length) return toast("Ajoute au moins un exercice.");
  steps.unshift({ ...steps[0], rest: true, prep: true, sec: 5 });
  clearInterval(run?.timer);
  run = { p, steps, i: 0, left: steps[0].sec, end: 0, elapsed: 0, done: new Set() };
  setActiveProgram(p.id); go("seance");
}
async function toggle() {
  if (run.end) { clearInterval(run.timer); run.end = 0; lock?.release(); return render(); }
  run.end = Date.now() + run.left * 1000;
  run.timer = setInterval(tick, 250);
  window.dispatchEvent(new Event("wistoria:workout-start"));
  speak(run.steps[run.i].prep ? "Prépare-toi" : run.steps[run.i].rest ? "Repos" : run.steps[run.i].ex.name);
  lock = await navigator.wakeLock?.request("screen").catch(() => null);
  render();
}
function tick() {
  const left = Math.max(0, Math.ceil((run.end - Date.now()) / 1000));
  if (left === run.left) return;
  run.elapsed += run.left - left; run.left = left;
  const c = $("#clock"); if (c) c.textContent = mmss(left);
  if (left > 0 && left <= 3) speak(String(left));
  if (!left) next(true);
}
function next(completed) {
  const s = run.steps[run.i];
  if (completed && !s.rest) run.done.add(run.i);
  if (run.i + 1 >= run.steps.length) return finish();
  run.i++; run.left = run.steps[run.i].sec;
  if (run.end) { run.end = Date.now() + run.left * 1000; speak(run.steps[run.i].prep ? "Prépare-toi" : run.steps[run.i].rest ? "Repos" : run.steps[run.i].ex.name); if (getPrefs().vibrationEnabled) navigator.vibrate?.(200); }
  if (route() === "seance") render();
}
async function finish() {
  const r = run; run = null; clearInterval(r.timer); lock?.release();
  window.dispatchEvent(new Event("wistoria:workout-stop"));
  if (r.done.size) {
    const h = await saveSessionHistory({ program: r.p, elapsedSeconds: Math.max(1, r.elapsed), completedSets: r.done.size, completedExercises: new Set([...r.done].map((i) => r.steps[i].ex)).size });
    toast(`Séance enregistrée : ${h.xp} XP`); speak("Séance terminée");
  }
  go("accueil");
}

view.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-a]"); if (!b) return;
  const { a, id } = b.dataset;
  const find = async () => (await getAll("programs")).find((p) => p.id === id);
  if (a === "start") start(await find());
  if (a === "quick") start(await createProgramFromGoal("Mobilité"));
  if (a === "gen") { await createProgramFromGoal(id); toast("Programme créé"); render(); }
  if (a === "copy") { const p = await find(); await putItem("programs", { ...structuredClone(p), id: uid("program"), name: `${p.name} (copie)`, favorite: false }); render(); }
  if (a === "fav") { const p = await find(); await putItem("programs", { ...p, favorite: !p.favorite }); render(); }
  if (a === "full") document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
  if (a === "welcome") { savePrefs({ name: $("#wName").value.trim(), dailyGoal: Number($("#wGoal").value) || 20, onboarded: true }); render(); }
  if (a === "install" && installer) { installer.prompt(); installer = null; render(); }
  if (a === "csv") {
    const rows = (await getAll("history")).map((h) => [day(h.date), h.programName, Math.round(h.duration / 60), h.completedSets, h.xp]);
    download(`wistoria-historique-${day()}.csv`, "\ufeff" + [["Date", "Programme", "Minutes", "Séries", "XP"], ...rows].map((r) => r.map(cell).join(";")).join("\n"), "text/csv");
  }
  if (a === "wipe" && confirm("Effacer programmes, historique, planning, activités et musiques de cet appareil ? Cette action est définitive.")) {
    for (const store of ["programs", "history", "plans", "records", "musicTracks", "musicPlaylists", "activities"]) for (const row of await getAll(store)) await deleteItem(store, row.id);
    Object.keys(localStorage).filter((k) => k.startsWith("wistoria")).forEach((k) => localStorage.removeItem(k));
    clearInterval(run?.timer); run = draft = null; go("accueil");
  }
  if (a === "edit") { draft = structuredClone(await find()); go("programmes"); }
  if (a === "new") { draft = { id: uid("program"), name: "Mon programme", goal: "Personnalisé", level: "Intermédiaire", exercises: [], createdAt: new Date().toISOString() }; render(); }
  if (a === "up" && +id) { const x = draft.exercises; [x[id - 1], x[id]] = [x[id], x[id - 1]]; render(); }
  if (a === "drop") { draft.exercises.splice(+id, 1); render(); }
  if (a === "save") { await putItem("programs", { ...draft, updatedAt: new Date().toISOString() }); draft = null; toast("Programme enregistré"); render(); }
  if (a === "cancel") { draft = null; render(); }
  if (a === "del" && confirm("Supprimer ce programme ?")) { await deleteItem("programs", draft.id); draft = null; render(); }
  if (a === "pause") toggle();
  if (a === "skip") next(false);
  if (a === "stop") finish();
  if (a === "plan") {
    const sel = $("#pProg");
    if (!sel.value || !$("#pDate").value) return toast("Choisis une date et un programme.");
    await putItem("plans", { id: uid("plan"), date: $("#pDate").value, programId: sel.value, title: sel.selectedOptions[0].text }); render();
  }
  if (a === "unplan") { await deleteItem("plans", id); render(); }
  if (a === "export") {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(await exportData())], { type: "application/json" }));
    link.download = `wistoria-${day()}.json`; link.click();
  }
});
view.addEventListener("input", (ev) => {
  const { f, i, search } = ev.target.dataset;
  if (search !== undefined) view.querySelectorAll("[data-name]").forEach((c) => { c.hidden = !c.dataset.name.includes(ev.target.value.toLowerCase()); });
  if (f && draft) (i === undefined ? draft : draft.exercises[i])[f] = ev.target.type === "number" ? Number(ev.target.value) : ev.target.value;
});
view.addEventListener("change", async (ev) => {
  const t = ev.target;
  if (t.dataset.add !== undefined && t.value) { draft.exercises.push({ ...(LIB[t.value] || { name: "Exercice", duration: 30, sets: 3, rest: 20 }), id: uid("exercise") }); render(); }
  if (t.dataset.p) { savePrefs({ [t.dataset.p]: /Enabled$/.test(t.dataset.p) ? t.value === "true" : t.type === "number" || t.type === "range" ? Number(t.value) : t.value }); render(); }
  if (t.dataset.import !== undefined && t.files[0]) {
    try { await importData(JSON.parse(await t.files[0].text())); toast("Données importées"); render(); } catch { toast("Ce fichier n’est pas une sauvegarde valide."); }
  }
});
window.addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
window.addEventListener("beforeunload", (e) => { if (run) e.preventDefault(); });
await render();
initMusicGlobal().catch(console.error);
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installer = e; if (route() === "plus") render(); });
const banner = (text, label, action) => {
  const bar = document.createElement("div"); bar.className = "banner"; bar.setAttribute("role", "status"); bar.textContent = text;
  if (label) { const b = document.createElement("button"); b.textContent = label; b.onclick = action; bar.append(b); }
  document.body.prepend(bar); return bar;
};
let offline;
const network = () => { offline?.remove(); offline = navigator.onLine ? null : banner("Hors ligne : la météo, la carte et Spotify peuvent manquer."); };
window.addEventListener("online", network); window.addEventListener("offline", network); network();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then((reg) => {
  if (!reg) return;
  const offer = () => banner("Une nouvelle version est prête.", "Mettre à jour", () => {
    navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
    reg.waiting?.postMessage({ type: "SKIP_WAITING" });
  });
  if (reg.waiting) offer();
  reg.addEventListener("updatefound", () => {
    const worker = reg.installing;
    worker?.addEventListener("statechange", () => { if (worker.state === "installed" && navigator.serviceWorker.controller) offer(); });
  });
});

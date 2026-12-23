import { getAll, putItem, deleteItem, getPrefs, savePrefs, getActiveProgram, setActiveProgram, calculateProgram as calc, createProgramFromGoal, saveSessionHistory, exportData, importData, uid, EXERCISE_LIBRARY as LIB } from "./storage.js";
import { esc } from "./escape.js";
import { speak } from "./sound.js";
import { toast } from "./notifications.js";
import { initMusicGlobal } from "./music.js";

const $ = (s) => document.querySelector(s);
const view = $("#view");
const day = (d = new Date()) => new Date(d).toLocaleDateString("sv");
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const BELTS = [["blanche", "#f4f4f0"], ["jaune", "#f5d033"], ["orange", "#f08a24"], ["verte", "#2f9e57"], ["bleue", "#2b6fd6"], ["marron", "#7a4a2b"], ["noire", "#08080a"]];
let draft = null, run = null, lock = null;

function stats(history) {
  const xp = history.reduce((n, h) => n + (h.xp || 0), 0);
  const days = new Set(history.map((h) => day(h.date)));
  const d = new Date(); let streak = 0;
  if (!days.has(day(d))) d.setDate(d.getDate() - 1);
  while (days.has(day(d))) { streak++; d.setDate(d.getDate() - 1); }
  const today = history.filter((h) => day(h.date) === day()).reduce((n, h) => n + (h.duration || 0), 0);
  return { xp, streak, today: Math.round(today / 60), belt: Math.min(6, Math.floor(xp / 500)) };
}

const card = (p) => `<div class="card"><div class="row"><div class="grow"><strong>${esc(p.name)}</strong><p>exercices : ${calc(p).exerciseCount},  ${calc(p).totalMinutes} min, ${calc(p).difficulty.toLowerCase()}</p></div>
  <button class="primary" data-a="start" data-id="${esc(p.id)}">Lancer</button><button data-a="edit" data-id="${esc(p.id)}">Modifier</button></div></div>`;

const views = {
  async accueil() {
    const [history, programs, plans] = await Promise.all(["history", "programs", "plans"].map(getAll));
    const s = stats(history), [name, color] = BELTS[s.belt];
    const todo = plans.filter((x) => String(x.date).slice(0, 10) === day());
    return `<h1>Wistoria Training</h1>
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
    return `<h1>Programmes</h1><button class="primary" data-a="new">Nouveau programme</button><h2></h2>${programs.map(card).join("")}`;
  },
  async seance() {
    if (!run) return `<h1>Séance</h1><p>Choisis un programme à lancer.</p><h2></h2>${(await getAll("programs")).map(card).join("")}<button data-a="quick">Séance rapide</button>`;
    const s = run.steps[run.i];
    return `<div class="${s.rest ? "rest" : ""}"><h1>${s.rest ? "Repos" : esc(s.ex.name)}</h1><div class="steps">${run.steps.map((_, i) => `<i class="${i < run.i ? "on" : ""}"></i>`).join("")}</div>
    <div class="big clock" id="clock">${mmss(run.left)}</div><p>${s.rest ? `Ensuite : ${esc(s.ex.name)}` : `Série ${s.set} sur ${s.sets}. ${esc(s.ex.cues)}`}</p><h2></h2>
    <div class="row"><button class="primary grow" data-a="pause">${run.end ? "Pause" : run.i || run.left < s.sec ? "Reprendre" : "Démarrer"}</button><button data-a="skip">Passer</button><button data-a="stop">Terminer</button></div></div>`;
  },
  async suivi() {
    const [history, plans, programs] = await Promise.all(["history", "plans", "programs"].map(getAll));
    const week = [...Array(7)].map((_, k) => { const d = new Date(); d.setDate(d.getDate() - 6 + k); return [d.toLocaleDateString("fr-FR", { weekday: "short" }), Math.round(history.filter((h) => day(h.date) === day(d)).reduce((n, h) => n + h.duration, 0) / 60)]; });
    const max = Math.max(1, ...week.map((w) => w[1]));
    return `<h1>Suivi</h1><div class="card">${week.map(([l, m]) => `<div class="row"><span style="width:42px">${l}</span><span style="height:12px;width:${m / max * 65}%;background:var(--teal)"></span>${m} min</div>`).join("")}</div>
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
    <h2>Sauvegarde</h2><button data-a="export">Exporter mes données</button><p><label>Importer une sauvegarde<input type="file" accept=".json" data-import></label></p>`;
  }
};

const route = () => (views[location.hash.slice(1)] ? location.hash.slice(1) : "accueil");
async function render() {
  document.documentElement.dataset.theme = getPrefs().theme;
  view.innerHTML = await views[route()]();
  $("#nav").innerHTML = [["accueil", "Accueil"], ["programmes", "Programmes"], ["seance", "Séance"], ["suivi", "Suivi"], ["plus", "Plus"]].map(([k, l]) => `<a href="#${k}" ${k === route() ? 'aria-current="page"' : ""}>${l}</a>`).join("");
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
  clearInterval(run?.timer);
  run = { p, steps, i: 0, left: steps[0].sec, end: 0, elapsed: 0, done: new Set() };
  setActiveProgram(p.id); go("seance");
}
async function toggle() {
  if (run.end) { clearInterval(run.timer); run.end = 0; lock?.release(); return render(); }
  run.end = Date.now() + run.left * 1000;
  run.timer = setInterval(tick, 250);
  window.dispatchEvent(new Event("wistoria:workout-start"));
  speak(run.steps[run.i].rest ? "Repos" : run.steps[run.i].ex.name);
  lock = await navigator.wakeLock?.request("screen").catch(() => null);
  render();
}
function tick() {
  const left = Math.max(0, Math.ceil((run.end - Date.now()) / 1000));
  if (left === run.left) return;
  run.elapsed += run.left - left; run.left = left;
  const c = $("#clock"); if (c) c.textContent = mmss(left);
  if (!left) next(true);
}
function next(completed) {
  const s = run.steps[run.i];
  if (completed && !s.rest) run.done.add(run.i);
  if (run.i + 1 >= run.steps.length) return finish();
  run.i++; run.left = run.steps[run.i].sec;
  if (run.end) { run.end = Date.now() + run.left * 1000; speak(run.steps[run.i].rest ? "Repos" : run.steps[run.i].ex.name); if (getPrefs().vibrationEnabled) navigator.vibrate?.(200); }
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
  const { f, i } = ev.target.dataset;
  if (f && draft) (i === undefined ? draft : draft.exercises[i])[f] = ev.target.type === "number" ? Number(ev.target.value) : ev.target.value;
});
view.addEventListener("change", async (ev) => {
  const t = ev.target;
  if (t.dataset.add !== undefined && t.value) { draft.exercises.push({ ...(LIB[t.value] || { name: "Exercice", duration: 30, sets: 3, rest: 20 }), id: uid("exercise") }); render(); }
  if (t.dataset.p) { savePrefs({ [t.dataset.p]: t.dataset.p === "voiceEnabled" ? t.value === "true" : t.value }); render(); }
  if (t.dataset.import !== undefined && t.files[0]) {
    try { await importData(JSON.parse(await t.files[0].text())); toast("Données importées"); render(); } catch { toast("Ce fichier n’est pas une sauvegarde valide."); }
  }
});
window.addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
window.addEventListener("beforeunload", (e) => { if (run) e.preventDefault(); });
await render();
initMusicGlobal().catch(console.error);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

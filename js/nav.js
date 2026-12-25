const P = {
  accueil: "M3 11 12 3l9 8M5 10v11h14V10", programmes: "M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1",
  seance: "M12 8v5l3 2M9 2h6M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16", suivi: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  plus: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"
};
const L = { accueil: "Accueil", programmes: "Programmes", seance: "Séance", suivi: "Suivi", plus: "Plus" };
export const navHTML = (active) => Object.keys(L).map((k) =>
  `<a href="index.html#${k}" ${k === active ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${P[k]}"/></svg>${L[k]}</a>`).join("");

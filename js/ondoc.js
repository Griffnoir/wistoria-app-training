const handlers = {};
export function onDoc(key, fn) {
  if (handlers[key]) document.removeEventListener("click", handlers[key]);
  handlers[key] = fn;
  document.addEventListener("click", fn);
}

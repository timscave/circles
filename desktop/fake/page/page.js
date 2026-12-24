// The page of `--fake`: it does what the real one does first, and shows that it worked.
window.arrivals = [];
const { at } = await (await fetch("/v1/snapshot")).json();
new EventSource(`/v1/stream?after=${at}`).addEventListener("change", () => {
  window.arrivals.push(performance.now());
});
document.getElementById("root").textContent = `The address book at ${at}`;

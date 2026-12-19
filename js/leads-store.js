/* Demo lead storage: persists only in this browser. No network requests. */
(function () {
  "use strict";
  const KEY = "avenu-demo-leads-v1";
  const listeners = new Set();
  let channel = null;
  try { channel = "BroadcastChannel" in window ? new BroadcastChannel("avenu-demo-leads") : null; } catch (_) {}

  function safeParse(value, fallback) {
    try { return JSON.parse(value); } catch (_) { return fallback; }
  }
  function read() {
    let list;
    try { list = safeParse(localStorage.getItem(KEY) || "[]", []); } catch (_) { list = []; }
    return Array.isArray(list) ? list : [];
  }
  function emit() {
    const list = read();
    listeners.forEach((fn) => { try { fn(list); } catch (_) {} });
  }
  function write(list, broadcast = true) {
    localStorage.setItem(KEY, JSON.stringify(list));
    emit();
    if (broadcast) { try { channel?.postMessage({ type: "change" }); } catch (_) {} }
  }
  function add(rawLead) {
    const lead = structuredClone(rawLead);
    const list = read();
    list.unshift(lead);
    let stripped = false;
    try {
      write(list);
    } catch (_) {
      stripped = true;
      // The demo must keep working even when browser storage is small.
      lead.photos = (lead.photos || []).map((p) => ({ name: p.name, width: p.width, height: p.height, omitted: true }));
      if (lead.project && lead.project.preview) delete lead.project.preview;
      try { write(list); } catch (_) {
        return { ok: false, error: "storage" };
      }
    }
    return { ok: true, lead, stripped };
  }
  function update(id, patch) {
    const list = read();
    const index = list.findIndex((item) => item.id === id);
    if (index < 0) return { ok: false, error: "not-found" };
    list[index] = { ...list[index], ...patch, updatedAt: new Date().toISOString() };
    try { write(list); } catch (_) { return { ok: false, error: "storage" }; }
    return { ok: true, lead: list[index] };
  }
  function remove(id) {
    try { write(read().filter((item) => item.id !== id)); return true; } catch (_) { return false; }
  }
  function clear() {
    try { write([]); return true; } catch (_) { return false; }
  }
  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }
  window.addEventListener("storage", (event) => { if (event.key === KEY) emit(); });
  try { channel?.addEventListener("message", (event) => { if (event.data?.type === "change") emit(); }); } catch (_) {}

  function formatPhone(value) {
    const digits = String(value || "").replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return value || "";
    return `+7 ${digits.slice(0, 3)} ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;
  }
  function money(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "не указан";
    return `${Math.round(n).toLocaleString("ru-RU").replace(/\u00A0/g, " ")} ₽`;
  }
  function escapeHTML(value) {
    return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  }

  window.AVENU_LEADS = { KEY, read, add, update, remove, clear, subscribe, formatPhone, money, escapeHTML };
})();

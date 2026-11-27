export const thumb = (id, w = 800) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;

export const fmt = (f) => {
  if (!f) return "";
  const d = new Date(f.length === 10 ? f + "T12:00:00" : f);
  return isNaN(d) ? "" : d.toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });
};

export function status(p) {
  if (!p) return { on: false, text: "Aún no se conecta" };
  const n = (p.name || "").split(" ")[0];
  if (p.online) return { on: true, text: `${n} · en línea` };
  if (!p.lastSeen) return { on: false, text: n };
  const d = new Date(p.lastSeen);
  const hoy = d.toDateString() === new Date().toDateString();
  const hm = d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
  const dia = hoy ? "hoy" : d.toLocaleDateString("es", { day: "numeric", month: "short" });
  return { on: false, text: `${n} · últ. vez ${dia} ${hm}` };
}
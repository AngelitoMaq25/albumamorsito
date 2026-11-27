import { useEffect, useMemo, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "./firebase";
import { CONFIG } from "./config";
import { thumb, fmt } from "./utils";
import AddMemory from "./AddMemory";
import Viewer from "./Viewer";

function Counter() {
  const [y, m, d] = CONFIG.desde.split("-").map(Number);
  const ini = new Date(y, m - 1, d), hoy = new Date();
  let a = hoy.getFullYear() - ini.getFullYear(), me = hoy.getMonth() - ini.getMonth();
  if (hoy.getDate() < ini.getDate()) me--;
  if (me < 0) { a--; me += 12; }
  const dias = Math.floor((hoy - ini) / 864e5);
  return (
    <div className="note">
      <p>Llevamos juntos</p>
      <b>{dias.toLocaleString("es")}</b>
      <p>días<br />({a} {a === 1 ? "año" : "años"} y {me} {me === 1 ? "mes" : "meses"})</p>
      <p className="since">Desde el {fmt(CONFIG.desde)}</p>
    </div>
  );
}

function Polaroid({ m, i, onOpen }) {
  return (
    <div className="mem" style={{ "--r": [-1.5, 1, -0.5, 1.4][i % 4] + "deg" }}>
      <button className="pic" aria-label={"Abrir " + m.titulo} onClick={(e) => { e.stopPropagation(); onOpen(m); }}>
        <img loading="lazy" referrerPolicy="no-referrer" src={thumb(m.driveId)} alt={m.titulo} />
        {m.tipo === "video" && <span className="play"><i /></span>}
      </button>
      <div className="cap">{m.titulo}<small>{fmt(m.fecha)}</small></div>
    </div>
  );
}

export default function Book({ user, active }) {
  const [mems, setMems] = useState([]);
  const [cur, setCur] = useState(0);
  const [view, setView] = useState(null);
  const [adding, setAdding] = useState(false);

  useEffect(() =>
    onValue(ref(db, "memories"), (s) => {
      const l = [];
      s.forEach((c) => { l.push({ id: c.key, ...c.val() }); });
      l.sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));
      setMems(l);
    }), []);

  const pages = useMemo(() => {
    const p = [
      { cover: true, node: <div className="ct"><small>Nuestro álbum</small><h2>{CONFIG.nombres[0]}<i>&amp;</i>{CONFIG.nombres[1]}</h2><p>desde {fmt(CONFIG.desde)}</p></div> },
      { node: <Counter /> },
      ...mems.map((m, i) => ({ node: <Polaroid m={m} i={i} onOpen={setView} /> }))
    ];
    if (!mems.length) p.push({ node: <div className="note"><p>Aquí empezará nuestra historia.<br />Toca «Agregar recuerdo».</p></div> });
    if (p.length % 2 === 0) p.push({ node: <div className="note"><p>Y lo que sigue<br />lo escribimos juntos</p></div> });
    p.push({ cover: true, node: <div className="ct"><p>Fin… por ahora</p></div> });
    return p;
  }, [mems]);

  const leaves = pages.length / 2;
  const c = Math.min(cur, leaves);
  const go = (n) => setCur(Math.max(0, Math.min(leaves, c + n)));

  useEffect(() => {
    if (!active || view || adding) return;
    const k = (e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  return (
    <main>
      <div className="stage">
        <div className={"book " + (c === 0 ? "front" : c === leaves ? "back" : "open")}>
          {Array.from({ length: leaves }, (_, i) => (
            <div key={i} className={"leaf" + (i < c ? " flipped" : "")} style={{ zIndex: i < c ? i + 1 : leaves - i }}>
              <div className={"face rt" + (pages[2 * i].cover ? " cover" : "")} onClick={() => go(1)}>{pages[2 * i].node}</div>
              <div className={"face bk" + (pages[2 * i + 1].cover ? " cover" : "")} onClick={() => go(-1)}>{pages[2 * i + 1].node}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="controls">
        <button className="btn ghost" disabled={c === 0} onClick={() => go(-1)}>‹ Anterior</button>
        <span className="pg">{c === 0 ? "Portada" : c === leaves ? "Contraportada" : `Hoja ${c} de ${leaves - 1}`}</span>
        <button className="btn ghost" disabled={c === leaves} onClick={() => go(1)}>Siguiente ›</button>
        <button className="btn" onClick={() => setAdding(true)}>+ Agregar recuerdo</button>
      </div>
      {adding && <AddMemory user={user} onClose={() => setAdding(false)} />}
      {view && <Viewer m={view} onClose={() => setView(null)} />}
    </main>
  );
}
import { useEffect, useMemo, useRef, useState } from "react";
import { ref, onValue } from "firebase/database";
import { db } from "./firebase";
import { CONFIG } from "./config";
import { thumb, fmt } from "./utils";
import AddMemory from "./AddMemory";
import Viewer from "./Viewer";

function useNarrow() {
  const q = "(max-width: 700px)";
  const [n, setN] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const f = () => setN(m.matches);
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, []);
  return n;
}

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

function Polaroid({ m, i, info, onOpen }) {
  return (
    <div className="mem" style={{ "--r": [-1.5, 1, -0.5, 1.4][i % 4] + "deg" }}>
      <button className="pic" aria-label={"Abrir " + m.titulo} onClick={(e) => { e.stopPropagation(); onOpen(m); }}>
        <img loading="lazy" referrerPolicy="no-referrer" src={thumb(m.driveId)} alt={m.titulo} />
        {m.tipo === "video" && <span className="play"><i /></span>}
      </button>
      <div className="cap">
        {m.titulo}
        <small>{fmt(m.fecha)}</small>
        {(info.emojis.length > 0 || info.n > 0) && (
          <span className="meta">{info.emojis.join("")}{info.n > 0 && ` 💬 ${info.n}`}</span>
        )}
      </div>
    </div>
  );
}

export default function Book({ user, active }) {
  const narrow = useNarrow();
  const [mems, setMems] = useState([]);
  const [reacts, setReacts] = useState({});
  const [comments, setComments] = useState({});
  const [cur, setCur] = useState(0); // computadora: hoja
  const [pg, setPg] = useState(0);   // celular: página
  const [dir, setDir] = useState("next");
  const [view, setView] = useState(null);
  const [adding, setAdding] = useState(false);
  const touch = useRef(null);

  useEffect(() => {
    const o1 = onValue(ref(db, "memories"), (s) => {
      const l = [];
      s.forEach((c) => { l.push({ id: c.key, ...c.val() }); });
      l.sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""));
      setMems(l);
    });
    const o2 = onValue(ref(db, "reacts"), (s) => setReacts(s.val() || {}));
    const o3 = onValue(ref(db, "comments"), (s) => setComments(s.val() || {}));
    return () => { o1(); o2(); o3(); };
  }, []);

  const pages = useMemo(() => {
    const info = (id) => ({
      emojis: [...new Set(Object.values(reacts[id] || {}))],
      n: Object.keys(comments[id] || {}).length
    });
    const p = [
      { cover: true, node: <div className="ct"><small>Nuestro álbum</small><h2>{CONFIG.nombres[0]}<i>&amp;</i>{CONFIG.nombres[1]}</h2><p>desde {fmt(CONFIG.desde)}</p></div> },
      { node: <Counter /> },
      ...mems.map((m, i) => ({ node: <Polaroid m={m} i={i} info={info(m.id)} onOpen={setView} /> }))
    ];
    if (!mems.length) p.push({ node: <div className="note"><p>Aquí empezará nuestra historia.<br />Toca «Agregar recuerdo».</p></div> });
    if (p.length % 2 === 0) p.push({ node: <div className="note"><p>Y lo que sigue<br />lo escribimos juntos</p></div> });
    p.push({ cover: true, node: <div className="ct"><p>Fin… por ahora</p></div> });
    return p;
  }, [mems, reacts, comments]);

  const total = pages.length;
  const leaves = total / 2;
  const c = Math.min(cur, leaves);
  const p = Math.min(pg, total - 1);

  const go = (n) => {
    if (narrow) {
      setDir(n > 0 ? "next" : "prev");
      setPg(Math.max(0, Math.min(total - 1, p + n)));
    } else {
      setCur(Math.max(0, Math.min(leaves, c + n)));
    }
  };

  useEffect(() => {
    if (!active || view || adding) return;
    const k = (e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const ts = (e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; };
  const te = (e) => {
    if (!touch.current) return;
    const dx = e.changedTouches[0].clientX - touch.current[0];
    const dy = e.changedTouches[0].clientY - touch.current[1];
    touch.current = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) go(dx < 0 ? 1 : -1);
  };

  const label = narrow
    ? `Página ${p + 1} de ${total}`
    : c === 0 ? "Portada" : c === leaves ? "Contraportada" : `Hoja ${c} de ${leaves - 1}`;
  const atStart = narrow ? p === 0 : c === 0;
  const atEnd = narrow ? p === total - 1 : c === leaves;

  return (
    <main>
      {narrow ? (
        <div className="single" onTouchStart={ts} onTouchEnd={te}>
          <div
            key={p}
            className={"sheet " + dir + (pages[p].cover ? " cover" : "")}
            onClick={pages[p].cover && p === 0 ? () => go(1) : undefined}
          >
            {pages[p].node}
          </div>
        </div>
      ) : (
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
      )}

      <div className="controls">
        <button className="btn ghost" disabled={atStart} onClick={() => go(-1)}>‹ Anterior</button>
        <span className="pg">{label}</span>
        <button className="btn ghost" disabled={atEnd} onClick={() => go(1)}>Siguiente ›</button>
        <button className="btn" onClick={() => setAdding(true)}>+ Agregar recuerdo</button>
      </div>
      {narrow && <p className="hint">Desliza para pasar de página</p>}
      {adding && <AddMemory user={user} onClose={() => setAdding(false)} />}
      {view && <Viewer m={view} user={user} onClose={() => setView(null)} />}
    </main>
  );
}
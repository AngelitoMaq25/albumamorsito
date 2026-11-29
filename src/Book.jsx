import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ref, onValue, set, remove } from "firebase/database";
import { db } from "./firebase";
import { CONFIG } from "./config";
import { thumb, fmt } from "./utils";
import AddMemory from "./AddMemory";
import Viewer from "./Viewer";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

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

function Polaroid({ m, i, info, mine, onOpen, onHeart }) {
  return (
    <div className="mem" style={{ "--r": [-1.5, 1, -0.5, 1.4][i % 4] + "deg" }}>
      <button className="pic" aria-label={"Abrir " + m.titulo} onClick={(e) => { e.stopPropagation(); onOpen(m); }}>
        <img className="bg" aria-hidden="true" draggable={false} referrerPolicy="no-referrer" src={thumb(m.driveId)} alt="" />
        <img className="fg" loading="lazy" draggable={false} referrerPolicy="no-referrer" src={thumb(m.driveId)} alt={m.titulo} />
        {m.tipo === "video" && <span className="play"><i /></span>}
      </button>
      <div className="cap">
        {m.titulo}
        <small>{fmt(m.fecha)}</small>
        <span className="meta">
          <button
            className={"heart" + (mine === "❤️" ? " on" : "")}
            onClick={(e) => { e.stopPropagation(); onHeart(m.id, mine); }}
            aria-label="Me encanta"
          >
            {mine === "❤️" ? "❤️" : "🤍"}
          </button>
          {info.total > 0 && <span>{info.total}</span>}
          {info.emojis.filter((x) => x !== "❤️").join("")}
          <button className="cmt" onClick={(e) => { e.stopPropagation(); onOpen(m); }} aria-label="Ver comentarios">
            💬 {info.n}
          </button>
        </span>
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

  // referencias para la animación y el arrastre
  const leafEls = useRef([]);
  const ang = useRef([]);
  const raf = useRef({});
  const leavesRef = useRef(0);
  const dragging = useRef(false);
  const moved = useRef(false);
  const drag = useRef(null);
  const sd = useRef(null);
  const sheetEl = useRef(null);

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

  useEffect(() => () => Object.values(raf.current).forEach(cancelAnimationFrame), []);

  const pages = useMemo(() => {
    const info = (id) => ({
      emojis: [...new Set(Object.values(reacts[id] || {}))],
      total: Object.keys(reacts[id] || {}).length,
      n: Object.keys(comments[id] || {}).length
    });
    const heart = (id, mine) => {
      const r = ref(db, `reacts/${id}/${user.uid}`);
      return mine === "❤️" ? remove(r) : set(r, "❤️");
    };
    const p = [
      { cover: true, node: <div className="ct"><small>Nuestro álbum</small><h2>{CONFIG.nombres[0]}<i>&amp;</i>{CONFIG.nombres[1]}</h2><p>desde {fmt(CONFIG.desde)}</p></div> },
      { node: <Counter /> },
      ...mems.map((m, i) => ({
        node: <Polaroid m={m} i={i} info={info(m.id)} mine={reacts[m.id]?.[user.uid]} onOpen={setView} onHeart={heart} />
      }))
    ];
    if (!mems.length) p.push({ node: <div className="note"><p>Aquí empezará nuestra historia.<br />Toca «Agregar recuerdo».</p></div> });
    if (p.length % 2 === 0) p.push({ node: <div className="note"><p>Y lo que sigue<br />lo escribimos juntos</p></div> });
    p.push({ cover: true, node: <div className="ct"><p>Fin… por ahora</p></div> });
    return p;
  }, [mems, reacts, comments, user.uid]);

  const total = pages.length;
  const leaves = total / 2;
  leavesRef.current = leaves;
  const c = Math.min(cur, leaves);
  const p = Math.min(pg, total - 1);

  /* ---------- Libro de dos páginas: animación controlada por código ---------- */
  function paint(i, a) {
    const el = leafEls.current[i];
    if (!el) return;
    ang.current[i] = a;
    const back = a <= -90;
    el.style.transform = `rotateY(${a}deg)`;
    el.style.zIndex = back ? i + 1 : leavesRef.current - i;
    el.firstChild.style.visibility = back ? "hidden" : "visible";
    el.lastChild.style.visibility = back ? "visible" : "hidden";
  }

  function animate(i, to) {
    cancelAnimationFrame(raf.current[i]);
    const from = ang.current[i] ?? 0;
    const ms = Math.max(280, (900 * Math.abs(to - from)) / 180);
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms);
      paint(i, from + (to - from) * ease(k));
      if (k < 1) raf.current[i] = requestAnimationFrame(step);
    };
    raf.current[i] = requestAnimationFrame(step);
  }

  useLayoutEffect(() => {
    if (narrow) { ang.current = []; return; }
    ang.current.length = Math.min(ang.current.length, leaves);
    for (let i = 0; i < leaves; i++) {
      const t = i < c ? -180 : 0;
      const a = ang.current[i];
      if (a === undefined) paint(i, t);
      else {
        paint(i, a); // reacomoda las capas si cambió la cantidad de hojas
        if (a !== t && !dragging.current) animate(i, t);
      }
    }
  }, [c, leaves, narrow]);

  const go = (n) => {
    if (narrow) {
      setDir(n > 0 ? "next" : "prev");
      setPg(clamp(p + n, 0, total - 1));
    } else {
      setCur(clamp(c + n, 0, leaves));
    }
  };

  useEffect(() => {
    if (!active || view || adding) return;
    const k = (e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  // evita abrir una foto o pasar de página al terminar un arrastre
  const noClick = (e) => {
    if (moved.current) { e.stopPropagation(); e.preventDefault(); }
  };

  /* ---------- Arrastrar la hoja (computadora / tablet) ---------- */
  const bookDown = (e) => {
    if (e.button > 0) return;
    const rt = e.target.closest(".face.rt");
    const bk = e.target.closest(".face.bk");
    const face = rt || bk;
    if (!face) return;
    const i = +face.parentElement.dataset.i;
    const mode = rt ? "next" : "prev";
    if ((mode === "next" && i !== c) || (mode === "prev" && i !== c - 1)) return;
    drag.current = {
      x: e.clientX, y: e.clientY, i, mode, on: false, pr: 0,
      t: performance.now(), pid: e.pointerId,
      w: e.currentTarget.getBoundingClientRect().width / 2
    };
  };

  const bookMove = (e) => {
    const s = drag.current;
    if (!s || e.pointerId !== s.pid) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      s.on = true;
      dragging.current = true;
      moved.current = true;
      cancelAnimationFrame(raf.current[s.i]);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const pr = s.mode === "next" ? clamp(-dx / s.w, 0, 1) : clamp(dx / s.w, 0, 1);
    s.pr = pr;
    paint(s.i, s.mode === "next" ? -180 * pr : -180 + 180 * pr);
  };

  const bookUp = () => {
    const s = drag.current;
    drag.current = null;
    if (!s || !s.on) return;
    dragging.current = false;
    const rapido = performance.now() - s.t < 350;
    const pasa = s.pr > (rapido ? 0.12 : 0.3);
    if (pasa) setCur(s.mode === "next" ? s.i + 1 : s.i);
    else animate(s.i, s.mode === "next" ? 0 : -180);
    setTimeout(() => { moved.current = false; }, 0);
  };

  /* ---------- Arrastrar la página con el dedo (celular) ---------- */
  const sDown = (e) => {
    if (e.button > 0) return;
    sd.current = { x: e.clientX, y: e.clientY, t: performance.now(), pid: e.pointerId, on: false, dx: 0 };
  };

  const sMove = (e) => {
    const s = sd.current;
    if (!s || e.pointerId !== s.pid) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;
      s.on = true;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    s.dx = dx;
    const sinPagina = (dx < 0 && p >= total - 1) || (dx > 0 && p <= 0);
    const x = sinPagina ? dx * 0.25 : dx;
    const el = sheetEl.current;
    if (!el) return;
    el.style.animation = "none";
    el.style.transition = "none";
    el.style.transform = `translateX(${x}px) rotate(${x / 28}deg)`;
    el.style.opacity = String(Math.max(0.35, 1 - Math.abs(x) / (window.innerWidth * 1.1)));
  };

  const sUp = () => {
    const s = sd.current;
    sd.current = null;
    if (!s || !s.on) return;
    setTimeout(() => { moved.current = false; }, 0);
    const el = sheetEl.current;
    if (!el) return;
    const rapido = performance.now() - s.t < 300;
    const hay = (s.dx < 0 && p < total - 1) || (s.dx > 0 && p > 0);
    const pasa = hay && (Math.abs(s.dx) > 90 || (rapido && Math.abs(s.dx) > 30));
    el.style.transition = "transform .22s ease, opacity .22s ease";
    if (pasa) {
      const sg = s.dx < 0 ? -1 : 1;
      el.style.transform = `translateX(${sg * window.innerWidth}px) rotate(${sg * 12}deg)`;
      el.style.opacity = "0";
      setTimeout(() => {
        setDir(sg < 0 ? "next" : "prev");
        setPg(p + (sg < 0 ? 1 : -1));
      }, 200);
    } else {
      el.style.transform = "";
      el.style.opacity = "";
    }
  };

  const label = narrow
    ? `Página ${p + 1} de ${total}`
    : c === 0 ? "Portada" : c === leaves ? "Contraportada" : `Hoja ${c} de ${leaves - 1}`;
  const atStart = narrow ? p === 0 : c === 0;
  const atEnd = narrow ? p === total - 1 : c === leaves;

  return (
    <main>
      {narrow ? (
        <div
          className="single"
          onPointerDown={sDown}
          onPointerMove={sMove}
          onPointerUp={sUp}
          onPointerCancel={sUp}
          onClickCapture={noClick}
        >
          <div
            key={p}
            ref={sheetEl}
            className={"sheet " + dir + (pages[p].cover ? " cover" : "")}
            onClick={pages[p].cover && p === 0 ? () => go(1) : undefined}
          >
            {pages[p].node}
          </div>
        </div>
      ) : (
        <div className="stage">
          <div
            className={"book " + (c === 0 ? "front" : c === leaves ? "back" : "open")}
            onPointerDown={bookDown}
            onPointerMove={bookMove}
            onPointerUp={bookUp}
            onPointerCancel={bookUp}
            onClickCapture={noClick}
          >
            {Array.from({ length: leaves }, (_, i) => (
              <div key={i} className="leaf" data-i={i} ref={(el) => (leafEls.current[i] = el)}>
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
      <p className="hint">{narrow ? "Desliza para pasar de página" : "Arrastra una página para pasarla"}</p>
      {adding && <AddMemory user={user} onClose={() => setAdding(false)} />}
      {view && <Viewer m={view} user={user} onClose={() => setView(null)} />}
    </main>
  );
}
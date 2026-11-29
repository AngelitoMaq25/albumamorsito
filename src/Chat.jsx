import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ref, push, remove, set, get, onValue, onDisconnect, query, orderByChild, limitToLast, serverTimestamp } from "firebase/database";
import { db } from "./firebase";
import { crearSticker } from "./stickers";
import { subirADrive } from "./drive";
import { thumb } from "./utils";

const EMOJIS = "😀 😂 🥰 😍 😘 😊 😉 😎 🥺 😭 😡 😴 🤗 🤭 🙈 😋 🤤 😇 🥳 😜 🤔 😏 😅 🙄 ❤️ 💕 💖 💘 💋 💑 💏 🌹 🌸 ✨ 🔥 🎉 🎁 🍫 🍕 🍔 🍿 ☕ 🍷 🌙 ⭐ ☀️ 🌈 🐶 🐱 🐻 🦋 👍 👏 🙏 💪 🤝 👀 🫶 😈 🥵 🤦 🤷 🫂 😢 😤 🥹".split(" ");
const MAX_SECS = 120;

const ICON = {
  send: <><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></>,
  mic: <><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1="12" y1="19" x2="12" y2="23" /><line x1="8" y1="23" x2="16" y2="23" /></>,
  clip: <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
  smile: <><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><line x1="9" y1="9" x2="9.01" y2="9" /><line x1="15" y1="9" x2="15.01" y2="9" /></>,
  trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>,
  play: <polygon points="7 4 20 12 7 20 7 4" fill="currentColor" stroke="none" />,
  pause: <><rect x="6" y="4" width="4" height="16" fill="currentColor" stroke="none" /><rect x="14" y="4" width="4" height="16" fill="currentColor" stroke="none" /></>,
  x: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>
};
const Ic = ({ n, size = 22 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICON[n]}
  </svg>
);

const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const preview = (m) => (m.text ? m.text.slice(0, 80) : m.sid ? "Sticker" : m.voice ? "Mensaje de voz" : "Foto");
const quien = (u, mi) => (u.uid === mi ? "Tú" : (u.name || "").split(" ")[0] || "Mensaje");

/* ---------- Burbuja de audio ---------- */
const cache = {};
function Voice({ id, dur }) {
  const [src, setSrc] = useState(cache[id] || "");
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [loading, setLoading] = useState(false);
  const [bad, setBad] = useState(false);
  const a = useRef(null);
  const want = useRef(false);

  const bars = useMemo(() => {
    let h = 7;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973;
    return Array.from({ length: 28 }, (_, i) => {
      h = (h * 131 + 17 + i) % 9973;
      return 25 + (h % 75);
    });
  }, [id]);

  useEffect(() => {
    if (src && want.current) {
      want.current = false;
      a.current?.play().catch(() => setBad(true));
    }
  }, [src]);

  async function toggle() {
    if (playing) return a.current?.pause();
    if (src) return a.current?.play().catch(() => setBad(true));
    setLoading(true);
    setBad(false);
    try {
      const v = (await get(ref(db, "voices/" + id))).val();
      if (!v?.data) throw new Error("vacío");
      cache[id] = v.data;
      want.current = true;
      setSrc(v.data);
    } catch (e) {
      setBad(true);
    }
    setLoading(false);
  }

  const total = dur || 1;
  const p = Math.min(1, t / total);
  return (
    <div className="cx-v">
      <button type="button" className="cx-vp" onClick={(e) => { e.stopPropagation(); toggle(); }} aria-label={playing ? "Pausar" : "Reproducir"}>
        {loading ? <span className="cx-spin" /> : <Ic n={playing ? "pause" : "play"} size={18} />}
      </button>
      <div className="cx-wave">
        {bars.map((h, i) => <i key={i} className={i / bars.length < p ? "on" : ""} style={{ height: h + "%" }} />)}
      </div>
      <span className="cx-vt">{bad ? "Error" : fmtT(playing || t > 0 ? t : dur)}</span>
      <audio
        ref={a}
        src={src || undefined}
        preload="auto"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setT(0); }}
        onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
        onError={() => { if (src) setBad(true); }}
      />
    </div>
  );
}

/* ---------- Chat ---------- */
export default function Chat({ user, partner, st }) {
  const [list, setList] = useState([]);
  const [stk, setStk] = useState({});
  const [reads, setReads] = useState({});
  const [typing, setTyping] = useState({});
  const [txt, setTxt] = useState("");
  const [panel, setPanel] = useState("");
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(null);
  const [err, setErr] = useState("");
  const [reply, setReply] = useState(null);
  const [sel, setSel] = useState(null);
  const [big, setBig] = useState(null);
  const [rec, setRec] = useState(null); // { secs } mientras graba
  const [sending, setSending] = useState(false);

  const end = useRef(null);
  const box = useRef(null);
  const near = useRef(true);
  const input = useRef(null);
  const tmr = useRef(null);
  const mr = useRef(null);
  const chunks = useRef([]);
  const t0 = useRef(0);
  const tick = useRef(null);
  const cancelled = useRef(false);

  useEffect(() => {
    document.body.classList.add("inchat");
    const fit = () =>
      document.documentElement.style.setProperty("--hh", (document.querySelector("header")?.offsetHeight || 66) + "px");
    fit();
    window.addEventListener("resize", fit);
    const tr = ref(db, `typing/${user.uid}`);
    onDisconnect(tr).remove();
    return () => {
      document.body.classList.remove("inchat");
      window.removeEventListener("resize", fit);
      clearTimeout(tmr.current);
      clearInterval(tick.current);
      cancelled.current = true;
      if (mr.current && mr.current.state !== "inactive") mr.current.stop();
      remove(tr);
    };
  }, [user.uid]);

  useEffect(() => {
    const o1 = onValue(query(ref(db, "messages"), orderByChild("createdAt"), limitToLast(300)), (s) => {
      const l = [];
      s.forEach((c) => { l.push({ id: c.key, ...c.val() }); });
      setList(l);
    });
    const o2 = onValue(ref(db, "stickers"), (s) => setStk(s.val() || {}));
    const o3 = onValue(ref(db, "reads"), (s) => setReads(s.val() || {}));
    const o4 = onValue(ref(db, "typing"), (s) => setTyping(s.val() || {}));
    return () => { o1(); o2(); o3(); o4(); };
  }, []);

  // Marca como "visto" cuando el chat está abierto
  useEffect(() => {
    const mark = () => { if (!document.hidden) set(ref(db, `reads/${user.uid}`), serverTimestamp()); };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [list.length, user.uid]);

  const other = Object.entries(typing).find(([k, v]) => k !== user.uid && v);
  const typingText = other ? (other[1] === "rec" ? "grabando audio…" : "escribiendo…") : "";
  const partnerRead = Math.max(0, ...Object.entries(reads).filter(([k]) => k !== user.uid).map(([, v]) => +v || 0));

  useEffect(() => {
    if (near.current) end.current?.scrollIntoView({ block: "end" });
  }, [list, panel, typingText, reply, rec]);

  const onScroll = () => {
    const el = box.current;
    if (el) near.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  };

  async function enviar(extra) {
    near.current = true;
    await push(ref(db, "messages"), {
      ...extra,
      ...(reply ? { reply } : {}),
      uid: user.uid,
      name: user.displayName || "",
      createdAt: serverTimestamp()
    });
    setReply(null);
  }

  function escribir(e) {
    setTxt(e.target.value);
    const r = ref(db, `typing/${user.uid}`);
    set(r, true);
    clearTimeout(tmr.current);
    tmr.current = setTimeout(() => remove(r), 2500);
  }

  async function send(e) {
    e.preventDefault();
    const text = txt.trim();
    if (!text) return;
    setTxt("");
    clearTimeout(tmr.current);
    remove(ref(db, `typing/${user.uid}`));
    await enviar({ text });
  }

  async function sendSticker(sid) {
    setPanel("");
    await enviar({ sid });
  }

  async function nuevoSticker(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      const url = await crearSticker(file);
      await push(ref(db, "stickers"), { url, by: user.uid, createdAt: serverTimestamp() });
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  }

  async function foto(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setErr("");
    setPct(0);
    try {
      const id = await subirADrive(f, setPct, "Chat");
      await enviar({ img: id });
    } catch (x) {
      setErr(x.message);
    }
    setPct(null);
  }

  /* ---------- Grabar mensaje de voz ---------- */
  async function startRec() {
    setErr("");
    setPanel("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      return setErr("Este navegador no permite grabar audio.");
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)) || "";
      const r = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 24000 });
      chunks.current = [];
      cancelled.current = false;
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(tick.current);
        setRec(null);
        remove(ref(db, `typing/${user.uid}`));
        const secs = Math.round((Date.now() - t0.current) / 1000);
        if (cancelled.current) return;
        if (secs < 1) return setErr("Mantén la grabación un poco más.");
        await sendVoice(new Blob(chunks.current, { type: r.mimeType || mime || "audio/webm" }), secs);
      };
      r.start(250);
      mr.current = r;
      t0.current = Date.now();
      setRec({ secs: 0 });
      set(ref(db, `typing/${user.uid}`), "rec");
      tick.current = setInterval(() => {
        const s = Math.floor((Date.now() - t0.current) / 1000);
        setRec({ secs: s });
        if (s >= MAX_SECS) stopRec(true);
      }, 250);
    } catch (x) {
      setErr("No se pudo usar el micrófono. Revisa el permiso del navegador para esta página.");
    }
  }

  function stopRec(enviarlo) {
    cancelled.current = !enviarlo;
    if (mr.current && mr.current.state !== "inactive") mr.current.stop();
  }

  async function sendVoice(blob, secs) {
    setSending(true);
    try {
      const data = await new Promise((ok, no) => {
        const f = new FileReader();
        f.onload = () => ok(f.result);
        f.onerror = no;
        f.readAsDataURL(blob);
      });
      if (data.length > 1200000) throw new Error("El audio es muy largo. Prueba con uno más corto.");
      const r = push(ref(db, "voices"));
      await set(r, { data });
      await enviar({ voice: r.key, dur: secs });
    } catch (x) {
      setErr(x.message || "No se pudo enviar el audio.");
    }
    setSending(false);
  }

  async function borrarSticker(id) {
    if (confirm("¿Eliminar este sticker?")) await remove(ref(db, "stickers/" + id));
  }

  const jump = (id) => {
    const el = document.getElementById("m-" + id);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.add("flash");
    setTimeout(() => el.classList.remove("flash"), 1200);
  };

  const ids = Object.keys(stk);
  const estado = (st?.text || "").split(" · ")[1] || st?.text || "";
  const nombre = partner?.name || "Tu pareja";
  let last = "";

  return (
    <main className="cx">
      <div className="cx-head">
        <div className="cx-av">{nombre[0].toUpperCase()}</div>
        <div>
          <b>{nombre}</b>
          <small className={typingText || st?.on ? "on" : ""}>{typingText || estado}</small>
        </div>
      </div>

      <div className="cx-msgs" ref={box} onScroll={onScroll} onClick={() => setSel(null)}>
        {list.map((m, idx) => {
          const d = new Date(m.createdAt || Date.now());
          const key = d.toDateString();
          const sep = key !== last;
          last = key;
          const prev = list[idx - 1];
          const gap = sep || !prev || prev.uid !== m.uid;
          const mine = m.uid === user.uid;
          const hm = d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
          const seen = mine && m.createdAt && partnerRead >= m.createdAt;
          const tick = mine && <span className={"cx-tick" + (seen ? " seen" : "")}>{seen ? "✓✓" : "✓"}</span>;
          const toggle = (e) => { e.stopPropagation(); setSel(sel === m.id ? null : m.id); };
          const quote = m.reply && (
            <div className="cx-quote" onClick={(e) => { e.stopPropagation(); jump(m.reply.id); }}>
              <b>{quien(m.reply, user.uid)}</b>
              {m.reply.text}
            </div>
          );
          return (
            <Fragment key={m.id}>
              {sep && <span className="cx-day">{d.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</span>}
              <div id={"m-" + m.id} className={"cx-row" + (mine ? " me" : "") + (gap ? " gap" : "")}>
                {m.sid ? (
                  <div className="cx-stk" onClick={toggle}>
                    {quote}
                    {stk[m.sid] ? <img src={stk[m.sid].url} alt="Sticker" /> : <span className="cx-gone">Sticker eliminado</span>}
                    <small>{hm} {tick}</small>
                  </div>
                ) : (
                  <div className={"cx-m" + (m.img ? " ph" : "") + (m.voice ? " vo" : "")} onClick={toggle}>
                    {quote}
                    {m.img && (
                      <img
                        className="cx-pho"
                        src={thumb(m.img, 700)}
                        alt="Foto"
                        referrerPolicy="no-referrer"
                        onClick={(e) => { e.stopPropagation(); setBig(m.img); }}
                      />
                    )}
                    {m.voice && <Voice id={m.voice} dur={m.dur || 0} />}
                    {m.text}
                    <small>{hm} {tick}</small>
                  </div>
                )}
                {sel === m.id && (
                  <div className="cx-acts">
                    <button onClick={(e) => { e.stopPropagation(); setReply({ id: m.id, uid: m.uid, name: m.name || "", text: preview(m) }); setSel(null); input.current?.focus(); }}>Responder</button>
                    {m.text && (
                      <button onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(m.text); setSel(null); }}>Copiar</button>
                    )}
                    {mine && (
                      <button onClick={(e) => {
                        e.stopPropagation();
                        setSel(null);
                        if (confirm("¿Eliminar este mensaje?")) {
                          remove(ref(db, "messages/" + m.id));
                          if (m.voice) remove(ref(db, "voices/" + m.voice));
                        }
                      }}>Eliminar</button>
                    )}
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
        {typingText && <div className="cx-m cx-typing"><i /><i /><i /></div>}
        <div ref={end} />
      </div>

      <div className="cx-foot">
        {panel && (
          <div className="cx-panel">
            <div className="cx-tabs">
              <button type="button" className={panel === "emoji" ? "on" : ""} onClick={() => setPanel("emoji")}>Emojis</button>
              <button type="button" className={panel === "sticker" ? "on" : ""} onClick={() => setPanel("sticker")}>Stickers</button>
            </div>
            {panel === "emoji" ? (
              <div className="cx-grid emo">
                {EMOJIS.map((x) => (
                  <button type="button" key={x} onClick={() => { setTxt(txt + x); input.current?.focus(); }}>{x}</button>
                ))}
              </div>
            ) : (
              <div className="cx-grid sti">
                <label className={"new" + (busy ? " busy" : "")}>
                  {busy ? "…" : "+"}<small>Crear sticker</small>
                  <input type="file" accept="image/*" onChange={nuevoSticker} disabled={busy} hidden />
                </label>
                {ids.map((id) => (
                  <div key={id} className="tile">
                    <button type="button" onClick={() => sendSticker(id)}><img src={stk[id].url} alt="Sticker" /></button>
                    {stk[id].by === user.uid && <b onClick={() => borrarSticker(id)} title="Eliminar">×</b>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {pct !== null && (
          <div className="cx-prog"><i style={{ width: pct + "%" }} /><span>{pct < 100 ? `Enviando foto… ${pct}%` : "Enviando…"}</span></div>
        )}
        {sending && <p className="cx-info">Enviando audio…</p>}
        {err && <p className="cx-err">{err}</p>}

        {reply && (
          <div className="cx-rbar">
            <span><b>{quien(reply, user.uid)}</b> {reply.text}</span>
            <button type="button" onClick={() => setReply(null)} aria-label="Cancelar respuesta"><Ic n="x" size={18} /></button>
          </div>
        )}

        {rec ? (
          <div className="cx-rec">
            <button type="button" className="cx-ib red" onClick={() => stopRec(false)} aria-label="Cancelar grabación"><Ic n="trash" /></button>
            <i className="dot" />
            <b>{fmtT(rec.secs)}</b>
            <span className="t">Grabando… (máx. {MAX_SECS / 60} min)</span>
            <button type="button" className="cx-round" onClick={() => stopRec(true)} aria-label="Enviar audio"><Ic n="send" /></button>
          </div>
        ) : (
          <form className="cx-form" onSubmit={send}>
            <div className="cx-field">
              <button type="button" className={"cx-ib" + (panel ? " on" : "")} onClick={() => setPanel(panel ? "" : "emoji")} aria-label="Emojis y stickers"><Ic n="smile" /></button>
              <input ref={input} placeholder="Escribe un mensaje" autoComplete="off" maxLength={1000} value={txt} onChange={escribir} />
              <label className="cx-ib" aria-label="Enviar foto">
                <Ic n="clip" />
                <input type="file" accept="image/*" onChange={foto} disabled={pct !== null} hidden />
              </label>
            </div>
            {txt.trim() ? (
              <button className="cx-round" aria-label="Enviar"><Ic n="send" /></button>
            ) : (
              <button type="button" className="cx-round" onClick={startRec} disabled={sending} aria-label="Grabar mensaje de voz"><Ic n="mic" /></button>
            )}
          </form>
        )}
      </div>

      {big && createPortal(
        <div className="cx-lb" onClick={() => setBig(null)}>
          <button className="cx-lbx" onClick={() => setBig(null)} aria-label="Cerrar"><Ic n="x" /></button>
          <img src={thumb(big, 2000)} alt="Foto" referrerPolicy="no-referrer" />
        </div>,
        document.body
      )}
    </main>
  );
}
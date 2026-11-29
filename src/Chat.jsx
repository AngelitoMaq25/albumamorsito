import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ref, push, remove, set, onValue, onDisconnect, query, orderByChild, limitToLast, serverTimestamp } from "firebase/database";
import { db } from "./firebase";
import { crearSticker } from "./stickers";
import { subirADrive } from "./drive";
import { thumb } from "./utils";

const EMOJIS = "😀 😂 🥰 😍 😘 😊 😉 😎 🥺 😭 😡 😴 🤗 🤭 🙈 😋 🤤 😇 🥳 😜 🤔 😏 😅 🙄 ❤️ 💕 💖 💘 💋 💑 💏 🌹 🌸 ✨ 🔥 🎉 🎁 🍫 🍕 🍔 🍿 ☕ 🍷 🌙 ⭐ ☀️ 🌈 🐶 🐱 🐻 🦋 👍 👏 🙏 💪 🤝 👀 🫶 😈 🥵 🤦 🤷 🫂 😢 😤 🥹".split(" ");

const preview = (m) => (m.text ? m.text.slice(0, 80) : m.sid ? "Sticker" : "Foto");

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
  const end = useRef(null);
  const input = useRef(null);
  const tmr = useRef(null);

  // Alto del chat según la barra de arriba, y limpieza del "escribiendo"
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

  const isTyping = Object.entries(typing).some(([k, v]) => k !== user.uid && v === true);
  const partnerRead = Math.max(0, ...Object.entries(reads).filter(([k]) => k !== user.uid).map(([, v]) => +v || 0));

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [list, panel, isTyping, reply]);

  async function enviar(extra) {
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
  let last = "";

  return (
    <main className="chat">
      <div className="chead">
        <div className="av">{(partner?.name || "?")[0].toUpperCase()}</div>
        <div>
          <b>{partner?.name || "Tu pareja"}</b>
          <small className={isTyping || st?.on ? "on" : ""}>{isTyping ? "escribiendo…" : estado}</small>
        </div>
      </div>

      <div className="msgs" onClick={() => setSel(null)}>
        {list.map((m) => {
          const d = new Date(m.createdAt || Date.now());
          const key = d.toDateString();
          const sep = key !== last;
          last = key;
          const mine = m.uid === user.uid;
          const hm = d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
          const seen = mine && m.createdAt && partnerRead >= m.createdAt;
          const tick = mine && <span className={"tick" + (seen ? " seen" : "")}>{seen ? "✓✓" : "✓"}</span>;
          const toggle = (e) => { e.stopPropagation(); setSel(sel === m.id ? null : m.id); };
          const quote = m.reply && (
            <div className="quote" onClick={(e) => { e.stopPropagation(); jump(m.reply.id); }}>
              <b>{m.reply.uid === user.uid ? "Tú" : (m.reply.name || "").split(" ")[0] || "Mensaje"}</b>
              {m.reply.text}
            </div>
          );
          return (
            <Fragment key={m.id}>
              {sep && <span className="day">{d.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</span>}
              <div id={"m-" + m.id} className={"bw" + (mine ? " me" : "")}>
                {m.sid ? (
                  <div className="stk" onClick={toggle}>
                    {quote}
                    {stk[m.sid] ? <img src={stk[m.sid].url} alt="Sticker" /> : <span className="gone">Sticker eliminado</span>}
                    <small>{hm} {tick}</small>
                  </div>
                ) : (
                  <div className={"m" + (mine ? " me" : "") + (m.img ? " ph" : "")} onClick={toggle}>
                    {quote}
                    {m.img && (
                      <img
                        className="pho"
                        src={thumb(m.img, 700)}
                        alt="Foto"
                        referrerPolicy="no-referrer"
                        onClick={(e) => { e.stopPropagation(); setBig(m.img); }}
                      />
                    )}
                    {m.text}
                    <small>{hm} {tick}</small>
                  </div>
                )}
                {sel === m.id && (
                  <div className="acts">
                    <button onClick={(e) => { e.stopPropagation(); setReply({ id: m.id, uid: m.uid, name: m.name || "", text: preview(m) }); setSel(null); input.current?.focus(); }}>↩ Responder</button>
                    {m.text && (
                      <button onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(m.text); setSel(null); }}>Copiar</button>
                    )}
                    {mine && (
                      <button onClick={(e) => { e.stopPropagation(); setSel(null); if (confirm("¿Eliminar este mensaje?")) remove(ref(db, "messages/" + m.id)); }}>Eliminar</button>
                    )}
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
        {isTyping && <div className="m typing"><i /><i /><i /></div>}
        <div ref={end} />
      </div>

      {panel && (
        <div className="panel">
          <div className="ptabs">
            <button type="button" className={panel === "emoji" ? "on" : ""} onClick={() => setPanel("emoji")}>Emojis</button>
            <button type="button" className={panel === "sticker" ? "on" : ""} onClick={() => setPanel("sticker")}>Stickers</button>
          </div>
          {panel === "emoji" ? (
            <div className="grid emo">
              {EMOJIS.map((x) => (
                <button type="button" key={x} onClick={() => { setTxt(txt + x); input.current?.focus(); }}>{x}</button>
              ))}
            </div>
          ) : (
            <div className="grid sti">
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
        <div className="bar" style={{ marginBottom: ".5rem" }}>
          <i style={{ width: pct + "%" }} /><span>{pct < 100 ? `Enviando foto… ${pct}%` : "Enviando…"}</span>
        </div>
      )}
      {err && <p className="err">{err}</p>}

      {reply && (
        <div className="rbar">
          <span><b>{reply.uid === user.uid ? "Tú" : (reply.name || "").split(" ")[0] || "Mensaje"}</b> {reply.text}</span>
          <button type="button" onClick={() => setReply(null)} aria-label="Cancelar respuesta">✕</button>
        </div>
      )}

      <form className="send" onSubmit={send}>
        <button type="button" className={"icon" + (panel ? " on" : "")} onClick={() => setPanel(panel ? "" : "emoji")} aria-label="Emojis y stickers">☺</button>
        <label className="icon" aria-label="Enviar foto">
          📎<input type="file" accept="image/*" onChange={foto} disabled={pct !== null} hidden />
        </label>
        <input ref={input} placeholder="Escribe un mensaje" autoComplete="off" maxLength={1000} value={txt} onChange={escribir} />
        <button className="btn">Enviar</button>
      </form>

      {big && createPortal(
        <div className="overlay" style={{ zIndex: 1000 }} onClick={() => setBig(null)}>
          <button className="vclose" onClick={() => setBig(null)} aria-label="Cerrar">✕</button>
          <img className="bigimg" src={thumb(big, 2000)} alt="Foto" referrerPolicy="no-referrer" />
        </div>,
        document.body
      )}
    </main>
  );
}
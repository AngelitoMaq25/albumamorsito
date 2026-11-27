import { Fragment, useEffect, useRef, useState } from "react";
import { ref, push, remove, onValue, query, orderByChild, limitToLast, serverTimestamp } from "firebase/database";
import { db } from "./firebase";
import { crearSticker } from "./stickers";

const EMOJIS = "😀 😂 🥰 😍 😘 😊 😉 😎 🥺 😭 😡 😴 🤗 🤭 🙈 😋 🤤 😇 🥳 😜 🤔 😏 😅 🙄 ❤️ 💕 💖 💘 💋 💑 💏 🌹 🌸 ✨ 🔥 🎉 🎁 🍫 🍕 🍔 🍿 ☕ 🍷 🌙 ⭐ ☀️ 🌈 🐶 🐱 🐻 🦋 👍 👏 🙏 💪 🤝 👀 🫶 😈 🥵 🤦 🤷 🫂 😢 😤 🥹".split(" ");

export default function Chat({ user }) {
  const [list, setList] = useState([]);
  const [stk, setStk] = useState({});
  const [txt, setTxt] = useState("");
  const [panel, setPanel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef(null);
  const input = useRef(null);

  useEffect(() =>
    onValue(query(ref(db, "messages"), orderByChild("createdAt"), limitToLast(300)), (s) => {
      const l = [];
      s.forEach((c) => { l.push({ id: c.key, ...c.val() }); });
      setList(l);
    }), []);

  useEffect(() =>
    onValue(ref(db, "stickers"), (s) => {
      const o = {};
      s.forEach((c) => { o[c.key] = c.val(); });
      setStk(o);
    }), []);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [list, panel]);

  const base = () => ({ uid: user.uid, name: user.displayName || "", createdAt: serverTimestamp() });

  async function send(e) {
    e.preventDefault();
    const text = txt.trim();
    if (!text) return;
    setTxt("");
    await push(ref(db, "messages"), { text, ...base() });
  }

  async function sendSticker(sid) {
    setPanel("");
    await push(ref(db, "messages"), { sid, ...base() });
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

  async function borrar(id) {
    if (confirm("¿Eliminar este sticker?")) await remove(ref(db, "stickers/" + id));
  }

  const ids = Object.keys(stk);
  let last = "";
  return (
    <main className="chat">
      <div className="msgs">
        {list.map((m) => {
          const d = new Date(m.createdAt || Date.now());
          const key = d.toDateString();
          const sep = key !== last;
          last = key;
          const mine = m.uid === user.uid;
          const hm = d.toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" });
          return (
            <Fragment key={m.id}>
              {sep && <span className="day">{d.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}</span>}
              {m.sid ? (
                <div className={"stk" + (mine ? " me" : "")}>
                  {stk[m.sid] ? <img src={stk[m.sid].url} alt="Sticker" /> : <span className="gone">Sticker eliminado</span>}
                  <small>{hm}</small>
                </div>
              ) : (
                <div className={"m" + (mine ? " me" : "")}>
                  {m.text}
                  <small>{hm}</small>
                </div>
              )}
            </Fragment>
          );
        })}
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
                  {stk[id].by === user.uid && <b onClick={() => borrar(id)} title="Eliminar">×</b>}
                </div>
              ))}
            </div>
          )}
          {err && <p className="err">{err}</p>}
        </div>
      )}

      <form className="send" onSubmit={send}>
        <button type="button" className={"icon" + (panel ? " on" : "")} onClick={() => setPanel(panel ? "" : "emoji")} aria-label="Emojis y stickers">☺</button>
        <input ref={input} placeholder="Escribe un mensaje" autoComplete="off" maxLength={1000} value={txt} onChange={(e) => setTxt(e.target.value)} />
        <button className="btn">Enviar</button>
      </form>
    </main>
  );
}
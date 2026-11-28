import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ref, remove, set, push, onValue, serverTimestamp } from "firebase/database";
import { db } from "./firebase";
import { thumb } from "./utils";

const OPCIONES = ["❤️", "😂", "😍", "🥹", "🔥", "👏"];

export default function Viewer({ m, user, onClose }) {
  const [drive, setDrive] = useState(false); // true = usar el reproductor de Drive
  const [rs, setRs] = useState({});
  const [cs, setCs] = useState([]);
  const [txt, setTxt] = useState("");

  // Mientras el visor está abierto: oculta la barra de arriba y bloquea el scroll de atrás
  useEffect(() => {
    document.body.classList.add("viewing");
    return () => document.body.classList.remove("viewing");
  }, []);

  useEffect(() => {
    const o1 = onValue(ref(db, `reacts/${m.id}`), (s) => setRs(s.val() || {}));
    const o2 = onValue(ref(db, `comments/${m.id}`), (s) => {
      const l = [];
      s.forEach((c) => { l.push({ id: c.key, ...c.val() }); });
      l.sort((a, b) => (a.createdAt || Date.now()) - (b.createdAt || Date.now()));
      setCs(l);
    });
    return () => { o1(); o2(); };
  }, [m.id]);

  async function del() {
    if (confirm("¿Eliminar este recuerdo del álbum? (el archivo sigue en tu Drive)")) {
      await Promise.all([
        remove(ref(db, "memories/" + m.id)),
        remove(ref(db, "reacts/" + m.id)),
        remove(ref(db, "comments/" + m.id))
      ]);
      onClose();
    }
  }

  const mine = rs[user.uid];
  const count = (e) => Object.values(rs).filter((x) => x === e).length;

  async function react(e) {
    const r = ref(db, `reacts/${m.id}/${user.uid}`);
    if (mine === e) await remove(r);
    else await set(r, e);
  }

  async function comentar(ev) {
    ev.preventDefault();
    const text = txt.trim();
    if (!text) return;
    setTxt("");
    await push(ref(db, `comments/${m.id}`), {
      text, uid: user.uid, name: user.displayName || "", createdAt: serverTimestamp()
    });
  }

  const video = m.tipo === "video";
  return createPortal(
    <div className="overlay vover" onClick={onClose}>
      <button className="vclose" onClick={onClose} aria-label="Cerrar">✕</button>
      <div className="vbox" onClick={(e) => e.stopPropagation()}>
        {!video && <img src={thumb(m.driveId, 2000)} alt={m.titulo} referrerPolicy="no-referrer" />}

        {video && !drive && (
          <video
            className="vid"
            src={`https://drive.google.com/uc?export=download&id=${m.driveId}`}
            poster={thumb(m.driveId, 800)}
            controls
            playsInline
            preload="metadata"
            referrerPolicy="no-referrer"
            onError={() => setDrive(true)}
          />
        )}

        {video && drive && (
          <iframe src={`https://drive.google.com/file/d/${m.driveId}/preview`} allow="autoplay; fullscreen" allowFullScreen />
        )}

        <div className="vbar">
          <span>
            {m.titulo}
            {video && (
              <a href={`https://drive.google.com/file/d/${m.driveId}/view`} target="_blank" rel="noreferrer" className="alink">
                Abrir en Drive ↗
              </a>
            )}
          </span>
          <span className="row">
            <button className="btn ghost" onClick={del}>Eliminar</button>
            <button className="btn" onClick={onClose}>Cerrar</button>
          </span>
        </div>

        <div className="social">
          <div className="reacts">
            {OPCIONES.map((e) => (
              <button key={e} className={mine === e ? "on" : ""} onClick={() => react(e)} aria-label={"Reaccionar " + e}>
                {e}{count(e) > 0 && <small>{count(e)}</small>}
              </button>
            ))}
          </div>

          {cs.length > 0 && (
            <div className="cms">
              {cs.map((c) => (
                <div key={c.id} className="cm">
                  <b>{c.uid === user.uid ? "Tú" : (c.name || "").split(" ")[0] || "Ella/Él"}</b>
                  {c.text}
                  <small>
                    {new Date(c.createdAt || Date.now()).toLocaleDateString("es", { day: "numeric", month: "short" })}
                  </small>
                  {c.uid === user.uid && (
                    <i title="Borrar" onClick={() => remove(ref(db, `comments/${m.id}/${c.id}`))}>×</i>
                  )}
                </div>
              ))}
            </div>
          )}

          <form className="cform" onSubmit={comentar}>
            <input placeholder="Escribe un comentario…" maxLength={300} autoComplete="off" value={txt} onChange={(e) => setTxt(e.target.value)} />
            <button className="btn">Enviar</button>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
}
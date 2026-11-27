import { useEffect, useState } from "react";
import { ref, push, serverTimestamp } from "firebase/database";
import { db } from "./firebase";
import { subirADrive } from "./drive";

export default function AddMemory({ user, onClose }) {
  const [file, setFile] = useState(null);
  const [prev, setPrev] = useState("");
  const [f, setF] = useState({ titulo: "", fecha: new Date().toISOString().slice(0, 10) });
  const [pct, setPct] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!file) { setPrev(""); return; }
    const u = URL.createObjectURL(file);
    setPrev(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  async function save(e) {
    e.preventDefault();
    if (!file) return setMsg("Elige una foto o un video.");
    setBusy(true);
    setMsg("");
    setPct(0);
    try {
      const tipo = file.type.startsWith("video") ? "video" : "foto";
      const id = await subirADrive(file, setPct);
      await push(ref(db, "memories"), {
        driveId: id, tipo, titulo: f.titulo.trim(), fecha: f.fecha, by: user.uid, createdAt: serverTimestamp()
      });
      onClose();
    } catch (x) {
      setMsg(x.message);
      setPct(null);
      setBusy(false);
    }
  }

  const isVideo = file?.type.startsWith("video");
  return (
    <div className="overlay" onClick={busy ? undefined : onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
        <h3>Nuevo recuerdo</h3>
        <label className="drop">
          {file ? (
            isVideo ? <video src={prev} muted playsInline /> : <img src={prev} alt="Vista previa" />
          ) : (
            <span>Toca para elegir una foto o un video</span>
          )}
          <input type="file" accept="image/*,video/*" onChange={(e) => setFile(e.target.files[0] || null)} disabled={busy} />
        </label>
        <input placeholder="Título (ej. Nuestra primera cita)" maxLength={60} value={f.titulo} onChange={set("titulo")} required />
        <input type="date" value={f.fecha} onChange={set("fecha")} required />
        {pct !== null && (
          <div className="bar"><i style={{ width: pct + "%" }} /><span>{pct < 100 ? `Subiendo… ${pct}%` : "Guardando…"}</span></div>
        )}
        <p className="err">{msg}</p>
        <div className="row">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancelar</button>
          <button className="btn" disabled={busy}>Guardar</button>
        </div>
      </form>
    </div>
  );
}
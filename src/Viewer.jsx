import { ref, remove } from "firebase/database";
import { db } from "./firebase";
import { thumb } from "./utils";

export default function Viewer({ m, onClose }) {
  async function del() {
    if (confirm("¿Eliminar este recuerdo del álbum? (el archivo sigue en tu Drive)")) {
      await remove(ref(db, "memories/" + m.id));
      onClose();
    }
  }
  return (
    <div className="overlay" onClick={onClose}>
      <div className="vbox" onClick={(e) => e.stopPropagation()}>
        {m.tipo === "video" ? (
          <iframe src={`https://drive.google.com/file/d/${m.driveId}/preview`} allow="autoplay; fullscreen" allowFullScreen />
        ) : (
          <img src={thumb(m.driveId, 2000)} alt={m.titulo} referrerPolicy="no-referrer" />
        )}
        <div className="vbar">
          <span>{m.titulo}</span>
          <span className="row">
            <button className="btn ghost" onClick={del}>Eliminar</button>
            <button className="btn" onClick={onClose}>Cerrar</button>
          </span>
        </div>
      </div>
    </div>
  );
}
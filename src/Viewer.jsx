import { useState } from "react";
import { ref, remove } from "firebase/database";
import { db } from "./firebase";
import { thumb } from "./utils";

export default function Viewer({ m, onClose }) {
  const [drive, setDrive] = useState(false); // true = usar el reproductor de Drive

  async function del() {
    if (confirm("¿Eliminar este recuerdo del álbum? (el archivo sigue en tu Drive)")) {
      await remove(ref(db, "memories/" + m.id));
      onClose();
    }
  }

  const video = m.tipo === "video";
  return (
    <div className="overlay" onClick={onClose}>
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
              <a
                href={`https://drive.google.com/file/d/${m.driveId}/view`}
                target="_blank"
                rel="noreferrer"
                className="alink"
              >
                Abrir en Drive ↗
              </a>
            )}
          </span>
          <span className="row">
            <button className="btn ghost" onClick={del}>Eliminar</button>
            <button className="btn" onClick={onClose}>Cerrar</button>
          </span>
        </div>
      </div>
    </div>
  );
}
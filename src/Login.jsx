import { useState } from "react";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile,
  setPersistence, browserLocalPersistence, browserSessionPersistence
} from "firebase/auth";
import { ref, update } from "firebase/database";
import { auth, db } from "./firebase";

const ERR = {
  "auth/invalid-credential": "Correo o contraseña incorrectos.",
  "auth/email-already-in-use": "Ese correo ya tiene cuenta. Usa Entrar.",
  "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
  "auth/invalid-email": "El correo no es válido.",
  "auth/too-many-requests": "Demasiados intentos. Espera un momento.",
  "auth/admin-restricted-operation": "El registro de cuentas nuevas está cerrado."
};

export default function Login() {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", mail: localStorage.getItem("album_mail") || "", pass: "" });
  const [remember, setRemember] = useState(localStorage.getItem("album_recordar") !== "0");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const mail = f.mail.trim().toLowerCase();
      await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
      if (mode === "register") {
        const c = await createUserWithEmailAndPassword(auth, mail, f.pass);
        const name = f.name.trim();
        await updateProfile(c.user, { displayName: name });
        await update(ref(db, "users/" + c.user.uid), { name });
      } else {
        await signInWithEmailAndPassword(auth, mail, f.pass);
      }
      if (remember) { localStorage.setItem("album_mail", mail); localStorage.setItem("album_recordar", "1"); }
      else { localStorage.removeItem("album_mail"); localStorage.setItem("album_recordar", "0"); }
    } catch (x) {
      setErr(ERR[x.code] || "No se pudo: " + x.code);
    }
    setBusy(false);
  }

  return (
    <div className="auth">
      <form className="card" onSubmit={submit}>
        <h1>Nuestro <i>álbum</i></h1>
        <p className="sub">Un lugar solo para los dos</p>
        <div className="tabs">
          <button type="button" className={"btn ghost" + (mode === "login" ? " on" : "")} onClick={() => setMode("login")}>Entrar</button>
          <button type="button" className={"btn ghost" + (mode === "register" ? " on" : "")} onClick={() => setMode("register")}>Crear cuenta</button>
        </div>
        {mode === "register" && <input name="nombre" placeholder="Tu nombre" autoComplete="given-name" value={f.name} onChange={set("name")} required />}
        <input name="email" type="email" placeholder="Correo" autoComplete="username" value={f.mail} onChange={set("mail")} required />
        <input
          name="password" type="password" placeholder="Contraseña (mínimo 6)"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={f.pass} onChange={set("pass")} minLength={6} required
        />
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Recordarme en este dispositivo
        </label>
        <p className="err" role="alert">{err}</p>
        <button className="btn" disabled={busy}>{mode === "login" ? "Entrar" : "Crear cuenta"}</button>
      </form>
    </div>
  );
}
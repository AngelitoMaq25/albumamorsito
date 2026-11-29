import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { ref, update, onValue, onDisconnect, serverTimestamp } from "firebase/database";
import { auth, db } from "./firebase";
import { CONFIG } from "./config";
import { status } from "./utils";
import Login from "./Login";
import Book from "./Book";
import Chat from "./Chat";

export default function App() {
  const [user, setUser] = useState(undefined);
  const [tab, setTab] = useState("album");
  const [partner, setPartner] = useState(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  useEffect(() => {
    if (!user) return;
    const pr = ref(db, "users/" + user.uid);
    const mark = () =>
      update(pr, {
        name: auth.currentUser?.displayName || user.email,
        online: !document.hidden,
        lastSeen: serverTimestamp()
      });
    const off1 = onValue(ref(db, ".info/connected"), (s) => {
      if (!s.val()) return;
      onDisconnect(pr).update({ online: false, lastSeen: serverTimestamp() });
      mark();
    });
    const off2 = onValue(ref(db, "users"), (s) => {
      let p = null;
      s.forEach((c) => { if (c.key !== user.uid) p = c.val(); });
      setPartner(p);
    });
    document.addEventListener("visibilitychange", mark);
    return () => { off1(); off2(); document.removeEventListener("visibilitychange", mark); };
  }, [user]);

  if (user === undefined) return null;
  if (!user) return <Login />;

  const st = status(partner);
  return (
    <>
      <header>
        <span className="brand">{CONFIG.nombres.join(" & ")}</span>
        <nav>
          {[["album", "Álbum"], ["chat", "Chat"]].map(([t, l]) => (
            <button key={t} className={"btn ghost" + (tab === t ? " on" : "")} onClick={() => setTab(t)}>{l}</button>
          ))}
        </nav>
        <span className={"status" + (st.on ? " on" : "")}>{st.text}</span>
        <button className="btn ghost" onClick={() => signOut(auth)}>Salir</button>
      </header>
      <div hidden={tab !== "album"}><Book user={user} active={tab === "album"} /></div>
      {tab === "chat" && <Chat user={user} partner={partner} st={st} />}
    </>
  );
}
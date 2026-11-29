import { CONFIG } from "./config";

let tok = null, exp = 0;
const cache = {};

const token = () =>
  new Promise((ok, no) => {
    if (tok && Date.now() < exp) return ok(tok);
    if (!CONFIG.googleClientId || !window.google)
      return no(new Error("Falta googleClientId en src/config.js."));
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: CONFIG.googleClientId,
        scope: "https://www.googleapis.com/auth/drive.file",
        callback: (r) => {
          if (r.error) return no(new Error("Google no dio permiso: " + r.error));
          tok = r.access_token;
          exp = Date.now() + (r.expires_in - 60) * 1000;
          ok(tok);
        },
        error_callback: (e) => no(new Error("Permiso cancelado (" + e.type + ")"))
      })
      .requestAccessToken();
  });

const api = async (url, opt = {}) => {
  const r = await fetch(url, {
    ...opt,
    headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json", ...(opt.headers || {}) }
  });
  if (!r.ok) throw new Error("Drive respondió " + r.status);
  return r;
};

// Busca una carpeta por nombre (dentro de otra, si se indica) y si no existe la crea
async function buscarOCrear(nombre, parent) {
  const key = (parent || "raiz") + "/" + nombre;
  if (cache[key]) return cache[key];
  let q = `name='${nombre}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  if (parent) q += ` and '${parent}' in parents`;
  const l = await (await api(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`)).json();
  if (l.files.length) return (cache[key] = l.files[0].id);
  const body = { name: nombre, mimeType: "application/vnd.google-apps.folder" };
  if (parent) body.parents = [parent];
  const c = await (await api("https://www.googleapis.com/drive/v3/files", { method: "POST", body: JSON.stringify(body) })).json();
  return (cache[key] = c.id);
}

// Album / Fotos   o   Album / Videos
async function carpetaPara(tipo) {
  const album = await buscarOCrear("Album");
  return buscarOCrear(tipo === "video" ? "Videos" : "Fotos", album);
}

// sub: nombre de otra subcarpeta de Album (por ejemplo "Chat")
export async function subirADrive(file, progreso, sub) {
  try {
    await file.slice(0, 1024).arrayBuffer();
  } catch (e) {
    throw new Error("No se puede leer el archivo. Cópialo a Descargas o a la Galería del teléfono, y elígelo de nuevo.");
  }
  await token();
  const tipo = file.type.startsWith("video") ? "video" : "foto";
  const parent = sub ? await buscarOCrear(sub, await buscarOCrear("Album")) : await carpetaPara(tipo);
  const init = await api("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id", {
    method: "POST",
    headers: { "X-Upload-Content-Type": file.type || "application/octet-stream" },
    body: JSON.stringify({ name: file.name, parents: [parent] })
  });
  const url = init.headers.get("Location");
  const id = await new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.upload.onprogress = (e) => e.lengthComputable && progreso(Math.round((e.loaded / e.total) * 100));
    x.onload = () => {
      if (x.status < 300) return ok(JSON.parse(x.responseText).id);
      let r = "";
      try { r = JSON.parse(x.responseText).error.errors[0].reason; } catch (e) { /* sin detalle */ }
      const txt = {
        storageQuotaExceeded: "Tu Google Drive está lleno. Libera espacio (y vacía la papelera) o sube desde otra cuenta.",
        userRateLimitExceeded: "Demasiadas subidas seguidas. Espera unos minutos.",
        rateLimitExceeded: "Demasiadas subidas seguidas. Espera unos minutos."
      }[r];
      no(new Error(txt || "Falló la subida (" + x.status + (r ? ": " + r : "") + ")"));
    };
    x.onerror = () => no(new Error("Se cortó la subida. Revisa tu internet y que el archivo no se haya movido ni borrado mientras subía."));
    x.send(file);
  });
  await api(`https://www.googleapis.com/drive/v3/files/${id}/permissions`, {
    method: "POST",
    body: JSON.stringify({ role: "reader", type: "anyone" })
  });
  return id;
}
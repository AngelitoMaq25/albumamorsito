// Convierte una imagen en sticker cuadrado con esquinas redondeadas y borde blanco
export function crearSticker(file, size = 512) {
  return new Promise((ok, no) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d");
      const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
      g.fillStyle = "#fff";
      rr(0, 0, size, size, size * 0.18);
      g.fill();
      const pad = size * 0.035, inner = size - pad * 2;
      rr(pad, pad, inner, inner, size * 0.15);
      g.save();
      g.clip();
      const s = Math.max(inner / img.width, inner / img.height);
      const w = img.width * s, h = img.height * s;
      g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      g.restore();
      ok(c.toDataURL("image/webp", 0.8));
    };
    img.onerror = () => no(new Error("No se pudo leer esa imagen. Prueba con una JPG o PNG."));
    img.src = url;
  });
}
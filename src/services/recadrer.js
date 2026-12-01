// Découpe la zone choisie dans l'image et renvoie un fichier JPEG carré
export async function recadrerImage(source, zone, tailleMax = 600) {
  const image = await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image illisible"));
    img.src = source;
  });

  const cote = Math.max(1, Math.min(tailleMax, Math.round(zone.width)));
  const canvas = document.createElement("canvas");
  canvas.width = cote;
  canvas.height = cote;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff"; // fond blanc pour les PNG transparents
  ctx.fillRect(0, 0, cote, cote);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    zone.x,
    zone.y,
    zone.width,
    zone.height,
    0,
    0,
    cote,
    cote,
  );

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("Impossible de recadrer l'image");
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

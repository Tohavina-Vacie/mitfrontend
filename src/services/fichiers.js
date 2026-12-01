const BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// Télécharge un fichier protégé (pièce jointe) avec le token, sous forme de Blob
export async function blobFichier(chemin) {
  const token = localStorage.getItem("token");
  const res = await fetch(`${BASE}${chemin}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Erreur ${res.status} sur ${chemin}`);
  return res.blob();
}

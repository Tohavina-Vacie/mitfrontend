import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Cropper from "react-easy-crop";
import { recadrerImage } from "../../services/recadrer";
import "../../styles/auth.css";

const TAILLE_MAX_ENTREE = 15 * 1024 * 1024;

// Choix d'une photo avec recadrage (carré, zoom, déplacement) avant l'envoi.
// onChange reçoit le fichier recadré (File) ou null ; « valeur » (facultatif) permet au parent de réinitialiser le champ.
export default function SelecteurPhoto({ id = "photo", onChange, valeur }) {
  const [source, setSource] = useState(null);
  const [ouvert, setOuvert] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [zone, setZone] = useState(null);
  const [apercu, setApercu] = useState(null);
  const [travail, setTravail] = useState(false);
  const [erreur, setErreur] = useState("");

  // Quand le parent remet la photo à null (après enregistrement), on efface l'aperçu
  useEffect(() => {
    if (valeur === null) {
      setApercu(null);
      setSource(null);
    }
  }, [valeur]);

  // Libère l'aperçu quand il change ou quand le composant disparaît
  useEffect(
    () => () => {
      if (apercu) URL.revokeObjectURL(apercu);
    },
    [apercu],
  );

  const choisir = (e) => {
    const fichier = e.target.files[0];
    e.target.value = "";
    if (!fichier) return;
    if (!fichier.type.startsWith("image/"))
      return setErreur("Choisissez une image (JPG, PNG ou WebP)");
    if (fichier.size > TAILLE_MAX_ENTREE)
      return setErreur("Image trop volumineuse (15 Mo maximum)");
    setErreur("");
    const lecteur = new FileReader();
    lecteur.onload = () => {
      setSource(lecteur.result);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setOuvert(true);
    };
    lecteur.onerror = () => setErreur("Impossible de lire l'image");
    lecteur.readAsDataURL(fichier);
  };

  const valider = async () => {
    if (!zone) return;
    setTravail(true);
    try {
      const fichier = await recadrerImage(source, zone);
      setApercu(URL.createObjectURL(fichier));
      onChange(fichier);
      setOuvert(false);
    } catch (err) {
      setErreur(err.message);
      setOuvert(false);
    } finally {
      setTravail(false);
    }
  };

  const retirer = () => {
    setApercu(null);
    setSource(null);
    onChange(null);
  };

  return (
    <div>
      <input
        id={id}
        type="file"
        accept="image/*"
        className="form-control"
        onChange={choisir}
      />
      {erreur && <small className="text-danger d-block mt-1">{erreur}</small>}

      {apercu && (
        <div className="d-flex align-items-center gap-3 mt-2">
          <img
            src={apercu}
            alt="Aperçu de la photo recadrée"
            width="64"
            height="64"
            style={{
              borderRadius: "50%",
              objectFit: "cover",
              border: "2px solid var(--orange, #ff7a1a)",
            }}
          />
          <button
            type="button"
            className="btn btn-outline-light btn-sm"
            onClick={() => setOuvert(true)}
          >
            Recadrer
          </button>
          <button
            type="button"
            className="btn btn-outline-light btn-sm"
            onClick={retirer}
          >
            Retirer
          </button>
        </div>
      )}

      {ouvert &&
        source &&
        createPortal(
          <div className="overlay">
            <div
              className="auth-card"
              role="dialog"
              aria-label="Recadrer la photo"
            >
              <h1>Recadrer la photo</h1>
              <div
                style={{
                  position: "relative",
                  height: 300,
                  background: "#000",
                  borderRadius: 8,
                  overflow: "hidden",
                }}
              >
                <Cropper
                  image={source}
                  crop={crop}
                  zoom={zoom}
                  aspect={1}
                  cropShape="round"
                  showGrid={false}
                  onCropChange={setCrop}
                  onZoomChange={setZoom}
                  onCropComplete={(_, pixels) => setZone(pixels)}
                />
              </div>
              <div className="my-3">
                <label htmlFor={`${id}-zoom`}>Zoom</label>
                <input
                  id={`${id}-zoom`}
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={zoom}
                  className="form-range"
                  onChange={(e) => setZoom(Number(e.target.value))}
                />
              </div>
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-orange flex-grow-1"
                  disabled={travail || !zone}
                  onClick={valider}
                >
                  {travail ? "Traitement…" : "Valider"}
                </button>
                <button
                  type="button"
                  className="btn btn-outline-light"
                  onClick={() => setOuvert(false)}
                >
                  Annuler
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

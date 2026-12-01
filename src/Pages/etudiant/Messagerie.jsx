import { useCallback, useEffect, useRef, useState } from "react";
import { api, urlFichier } from "../../services/api";
import { blobFichier } from "../../services/fichiers";
import "../../styles/messagerie.css";
import { useAuth } from "../../Context/AuthContext";
import Icone from "../../assets/Components/Icone";
import Modale, { Champ } from "../../assets/Components/Modale";
import { dateFr, heure } from "../../services/format";

const ROLES = {
  etudiant: "Étudiant",
  enseignant: "Enseignant",
  admin: "Administration",
  super_admin: "Administration",
  entreprise: "Entreprise",
};
const nom = (p) => (p ? `${p.prenom || ""} ${p.nom || ""}`.trim() : "");
const initiales = (p) =>
  `${p?.prenom?.[0] || ""}${p?.nom?.[0] || ""}`.toUpperCase() || "?";
const memeId = (a, b) => String(a) === String(b);

// Pièces jointes : mêmes règles que le serveur
const TYPES_PIECES = [
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
  ".csv",
  ".zip",
];
const MAX_PIECES = 5;
const TAILLE_MAX = 10 * 1024 * 1024;
const extension = (fichier) =>
  `.${fichier.name.split(".").pop().toLowerCase()}`;
const tailleLisible = (octets) =>
  octets < 1024 * 1024
    ? `${Math.max(1, Math.round(octets / 1024))} Ko`
    : `${(octets / 1024 / 1024).toFixed(1)} Mo`;
const apercuMessage = (m) =>
  !m
    ? "Aucun message"
    : m.contenu ||
      (m.pieces_jointes?.length
        ? `Pièce jointe : ${m.pieces_jointes[0].nom}`
        : "");

function Avatar({ p }) {
  return p?.photo ? (
    <img className="dash-avatar petit" src={urlFichier(p.photo)} alt="" />
  ) : (
    <div className="dash-avatar petit">
      {p ? initiales(p) : <Icone nom="users" taille={16} />}
    </div>
  );
}

const quand = (d) => {
  const jour = new Date(d);
  return jour.toDateString() === new Date().toDateString()
    ? heure(d)
    : dateFr(d, { day: "2-digit", month: "short" });
};

// Pièce jointe d'un message : les fichiers sont protégés, on les charge avec le token
function PieceJointe({ messageId, piece }) {
  const chemin = `/conversations/messages/${messageId}/pieces/${piece._id}`;
  const estImage = piece.type?.startsWith("image/");
  const [apercu, setApercu] = useState(null);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    if (!estImage) return undefined;
    let annule = false;
    let objet = null;
    blobFichier(chemin)
      .then((blob) => {
        if (annule) return;
        objet = URL.createObjectURL(blob);
        setApercu(objet);
      })
      .catch(() => {});
    return () => {
      annule = true;
      if (objet) URL.revokeObjectURL(objet);
    };
  }, [chemin, estImage]);

  const telecharger = async () => {
    setErreur("");
    try {
      const blob = await blobFichier(chemin);
      const lien = document.createElement("a");
      lien.href = URL.createObjectURL(blob);
      lien.download = piece.nom;
      document.body.appendChild(lien);
      lien.click();
      lien.remove();
      setTimeout(() => URL.revokeObjectURL(lien.href), 2000);
    } catch {
      setErreur("Téléchargement impossible");
    }
  };

  return (
    <>
      {estImage && apercu && (
        <button
          type="button"
          className="dash-piece-img-bouton"
          onClick={telecharger}
          title={`Télécharger ${piece.nom}`}
          style={{ background: "none", border: 0, padding: 0 }}
        >
          <img className="dash-piece-img" src={apercu} alt={piece.nom} />
        </button>
      )}
      {(!estImage || !apercu) && (
        <button
          type="button"
          className="dash-piece"
          onClick={telecharger}
          title="Télécharger"
        >
          <Icone nom={estImage ? "eye" : "file"} taille={16} />
          <span>
            {piece.nom}
            <small>{tailleLisible(piece.taille)}</small>
          </span>
          <Icone nom="download" taille={14} />
        </button>
      )}
      {erreur && <small style={{ color: "#ffb4b4" }}>{erreur}</small>}
    </>
  );
}

export default function Messagerie() {
  const { user } = useAuth();
  const estAdmin = ["admin", "super_admin"].includes(user.role);
  const [conversations, setConversations] = useState(null);
  const [choisie, setChoisie] = useState(null);
  const [messages, setMessages] = useState([]);
  const [texte, setTexte] = useState("");
  const [fichiers, setFichiers] = useState([]);
  const [envoi, setEnvoi] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [nouvelle, setNouvelle] = useState(null);
  const [erreur, setErreur] = useState("");
  const bas = useRef(null);
  const dejaChoisi = useRef(false);

  const autre = (c) =>
    c.type === "groupe"
      ? null
      : c.participants.find((p) => !memeId(p._id, user.id)) ||
        c.participants[0];
  const titre = (c) => (c.type === "groupe" ? c.nom : nom(autre(c)));

  const chargerListe = useCallback(
    () =>
      api("/conversations")
        .then(setConversations)
        .catch((e) => setErreur(e.message)),
    [],
  );

  // Charge les messages, puis marque comme lus ceux des autres
  const chargerMessages = useCallback(
    async (id) => {
      try {
        const liste = await api(`/conversations/${id}/messages`);
        setMessages(liste);
        const nonLu = liste.some(
          (m) =>
            !memeId(m.auteur?._id, user.id) &&
            !(m.lu_par || []).some((u) => memeId(u, user.id)),
        );
        if (nonLu) {
          await api(`/conversations/${id}/lu`, { method: "PUT" });
          chargerListe();
        }
      } catch (err) {
        setErreur(err.message);
      }
    },
    [user.id, chargerListe],
  );

  useEffect(() => {
    chargerListe();
    const t = setInterval(chargerListe, 10000);
    return () => clearInterval(t);
  }, [chargerListe]);

  // Ouvre la première conversation au premier chargement
  useEffect(() => {
    if (conversations?.length && !dejaChoisi.current) {
      dejaChoisi.current = true;
      setChoisie(conversations[0]._id);
    }
  }, [conversations]);

  useEffect(() => {
    if (!choisie) return undefined;
    setMessages([]);
    setFichiers([]);
    chargerMessages(choisie);
    const t = setInterval(() => chargerMessages(choisie), 8000);
    return () => clearInterval(t);
  }, [choisie, chargerMessages]);

  useEffect(() => {
    bas.current?.scrollIntoView({ block: "end" });
  }, [messages.length, choisie]);

  // ----- Pièces jointes -----
  const choisirFichiers = (e) => {
    const choisis = Array.from(e.target.files || []);
    e.target.value = "";
    if (!choisis.length) return;
    if (fichiers.length + choisis.length > MAX_PIECES)
      return setErreur(`${MAX_PIECES} fichiers maximum par message`);
    const interdit = choisis.find((f) => !TYPES_PIECES.includes(extension(f)));
    if (interdit)
      return setErreur(`Type de fichier non autorisé : ${interdit.name}`);
    const trop = choisis.find((f) => f.size > TAILLE_MAX);
    if (trop) return setErreur(`${trop.name} dépasse 10 Mo`);
    setErreur("");
    setFichiers((l) => [...l, ...choisis]);
  };

  const retirerFichier = (i) => setFichiers((l) => l.filter((_, n) => n !== i));

  const envoyer = async (e) => {
    e.preventDefault();
    const contenu = texte.trim();
    if ((!contenu && fichiers.length === 0) || !choisie) return;
    setEnvoi(true);
    setErreur("");
    try {
      let body = { contenu };
      if (fichiers.length) {
        body = new FormData();
        body.append("contenu", contenu);
        fichiers.forEach((f) => body.append("fichiers", f));
      }
      const m = await api(`/conversations/${choisie}/messages`, {
        method: "POST",
        body,
      });
      setMessages((l) => [...l, m]);
      setTexte("");
      setFichiers([]);
      chargerListe();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = async (m) => {
    if (!window.confirm("Supprimer ce message ?")) return;
    try {
      await api(`/conversations/messages/${m._id}`, { method: "DELETE" });
      setMessages((l) => l.filter((x) => x._id !== m._id));
      chargerListe();
    } catch (err) {
      setErreur(err.message);
    }
  };

  // ----- Nouvelle conversation ou nouveau groupe -----
  const ouvrirNouvelle = (mode = "direct") =>
    setNouvelle({
      mode,
      q: "",
      role: "",
      contacts: [],
      choix: [],
      nom: "",
      erreur: "",
    });

  useEffect(() => {
    if (!nouvelle) return undefined;
    const t = setTimeout(() => {
      api("/conversations/contacts", {
        params: { q: nouvelle.q, role: nouvelle.role },
      })
        .then((contacts) => setNouvelle((n) => n && { ...n, contacts }))
        .catch((err) => setNouvelle((n) => n && { ...n, erreur: err.message }));
    }, 250);
    return () => clearTimeout(t);
  }, [nouvelle?.q, nouvelle?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const changerMode = (mode) =>
    setNouvelle((n) => ({
      ...n,
      mode,
      choix: mode === "direct" ? n.choix.slice(0, 1) : n.choix,
      erreur: "",
    }));

  const basculer = (id) =>
    setNouvelle((n) => {
      if (n.mode === "direct")
        return { ...n, choix: n.choix.includes(id) ? [] : [id] };
      return {
        ...n,
        choix: n.choix.includes(id)
          ? n.choix.filter((x) => x !== id)
          : [...n.choix, id],
      };
    });

  const creer = async (e) => {
    e.preventDefault();
    const groupe = nouvelle.mode === "groupe";
    const erreurSaisie = groupe
      ? !nouvelle.nom.trim()
        ? "Donnez un nom au groupe"
        : nouvelle.choix.length < 2
          ? "Choisissez au moins 2 personnes pour créer un groupe"
          : ""
      : nouvelle.choix.length !== 1
        ? "Choisissez une personne"
        : "";
    if (erreurSaisie)
      return setNouvelle((n) => ({ ...n, erreur: erreurSaisie }));
    try {
      const c = await api("/conversations", {
        method: "POST",
        body: {
          type: groupe ? "groupe" : "direct",
          nom: groupe ? nouvelle.nom.trim() : undefined,
          participants: nouvelle.choix,
        },
      });
      await chargerListe();
      setChoisie(c._id);
      setNouvelle(null);
    } catch (err) {
      setNouvelle((n) => ({ ...n, erreur: err.message }));
    }
  };

  const visibles = (conversations || []).filter((c) =>
    `${titre(c)} ${apercuMessage(c.dernier_message)}`
      .toLowerCase()
      .includes(recherche.toLowerCase()),
  );
  const active = (conversations || []).find((c) => c._id === choisie);
  let jourPrecedent = "";

  return (
    <>
      <h1 className="dash-titre">Messagerie</h1>
      <p className="dash-sous">
        Échangez avec les enseignants, l'administration et vos camarades.
      </p>
      {erreur && (
        <div className="alert alert-danger" role="alert">
          {erreur}
        </div>
      )}

      <div className="dash-msg">
        <section className="dash-msg-liste">
          <h2>
            Messages
            <span style={{ display: "inline-flex", gap: 6 }}>
              <button
                type="button"
                className="dash-btn petit"
                onClick={() => ouvrirNouvelle("direct")}
              >
                <Icone nom="plus" taille={14} /> Nouveau
              </button>
              <button
                type="button"
                className="dash-btn petit"
                onClick={() => ouvrirNouvelle("groupe")}
              >
                <Icone nom="users" taille={14} /> Groupe
              </button>
            </span>
          </h2>
          <input
            className="form-control"
            placeholder="Rechercher une conversation…"
            aria-label="Rechercher une conversation"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
          />
          <div className="dash-conv-liste">
            {conversations === null && <p className="dash-vide">Chargement…</p>}
            {conversations && visibles.length === 0 && (
              <p className="dash-vide">
                {conversations.length
                  ? "Aucun résultat."
                  : "Aucune conversation. Cliquez sur « Nouveau » ou « Groupe » pour commencer."}
              </p>
            )}
            {visibles.map((c) => (
              <button
                type="button"
                key={c._id}
                className={`dash-conv${c._id === choisie ? " actif" : ""}`}
                onClick={() => setChoisie(c._id)}
              >
                <Avatar p={autre(c)} />
                <span className="texte">
                  <strong>{titre(c)}</strong>
                  <small>{apercuMessage(c.dernier_message)}</small>
                </span>
                <span className="meta">
                  <span>
                    {c.dernier_message
                      ? quand(c.dernier_message.createdAt)
                      : ""}
                  </span>
                  {c.non_lus > 0 && (
                    <span className="dash-pastille-nb">{c.non_lus}</span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="dash-msg-chat">
          {!active && (
            <p className="dash-vide" style={{ margin: "auto" }}>
              Sélectionnez une conversation.
            </p>
          )}
          {active && (
            <>
              <div className="dash-msg-tete">
                <Avatar p={autre(active)} />
                <div>
                  <strong>{titre(active)}</strong>
                  {active.type === "groupe" ? (
                    <small
                      className="membres"
                      title={active.participants.map(nom).join(", ")}
                    >
                      {active.participants.length} participants ·{" "}
                      {active.participants
                        .map((p) => p.prenom || p.nom)
                        .join(", ")}
                    </small>
                  ) : (
                    <small>{ROLES[autre(active)?.role] || ""}</small>
                  )}
                </div>
              </div>

              <div className="dash-msg-corps">
                {messages.length === 0 && (
                  <p className="dash-vide">
                    Aucun message. Écrivez le premier !
                  </p>
                )}
                {messages.map((m) => {
                  const moi = memeId(m.auteur?._id, user.id);
                  const jour = new Date(m.createdAt).toDateString();
                  const separateur = jour !== jourPrecedent;
                  jourPrecedent = jour;
                  return (
                    <div key={m._id} style={{ display: "contents" }}>
                      {separateur && (
                        <div className="dash-jour-sep">
                          {dateFr(m.createdAt, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                          })}
                        </div>
                      )}
                      <div className={`dash-bulle${moi ? " moi" : ""}`}>
                        <span className="auteur">{nom(m.auteur)}</span>
                        {m.contenu}
                        {m.pieces_jointes?.length > 0 && (
                          <div className="dash-pieces">
                            {m.pieces_jointes.map((pj) => (
                              <PieceJointe
                                key={pj._id}
                                messageId={m._id}
                                piece={pj}
                              />
                            ))}
                          </div>
                        )}
                        <small>
                          <span>{heure(m.createdAt)}</span>
                          {(moi || estAdmin) && (
                            <button type="button" onClick={() => supprimer(m)}>
                              Supprimer
                            </button>
                          )}
                        </small>
                      </div>
                    </div>
                  );
                })}
                <div ref={bas} />
              </div>

              {fichiers.length > 0 && (
                <div className="dash-pieces-choisies">
                  {fichiers.map((f, i) => (
                    <span key={`${f.name}-${i}`}>
                      <Icone nom="file" taille={12} />
                      <em title={f.name}>{f.name}</em>
                      <small>{tailleLisible(f.size)}</small>
                      <button
                        type="button"
                        aria-label={`Retirer ${f.name}`}
                        onClick={() => retirerFichier(i)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <form className="dash-msg-saisie" onSubmit={envoyer}>
                <label
                  className="dash-btn petit dash-joindre"
                  title="Joindre des fichiers (5 maximum, 10 Mo chacun)"
                >
                  <Icone nom="file" taille={14} /> Joindre
                  <input
                    type="file"
                    multiple
                    hidden
                    accept={TYPES_PIECES.join(",")}
                    onChange={choisirFichiers}
                    disabled={envoi}
                  />
                </label>
                <textarea
                  className="form-control"
                  rows="1"
                  maxLength={2000}
                  placeholder="Écrivez votre message…"
                  aria-label="Votre message"
                  value={texte}
                  onChange={(e) => setTexte(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) envoyer(e);
                  }}
                />
                <button
                  className="dash-btn principal"
                  disabled={envoi || (!texte.trim() && fichiers.length === 0)}
                >
                  {envoi ? "Envoi…" : "Envoyer"}
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {nouvelle && (
        <Modale
          titre={
            nouvelle.mode === "groupe"
              ? "Nouveau groupe"
              : "Nouvelle conversation"
          }
          envoi={nouvelle.mode === "groupe" ? "Créer le groupe" : "Démarrer"}
          onSubmit={creer}
          onClose={() => setNouvelle(null)}
          erreur={nouvelle.erreur}
        >
          <div
            className="dash-mode"
            role="tablist"
            aria-label="Type de conversation"
          >
            <button
              type="button"
              className={nouvelle.mode === "direct" ? "actif" : ""}
              onClick={() => changerMode("direct")}
            >
              Discussion
            </button>
            <button
              type="button"
              className={nouvelle.mode === "groupe" ? "actif" : ""}
              onClick={() => changerMode("groupe")}
            >
              Groupe
            </button>
          </div>
          {nouvelle.mode === "groupe" && (
            <Champ id="nc-nom" label="Nom du groupe">
              <input
                id="nc-nom"
                className="form-control"
                maxLength={80}
                placeholder="Ex : Projet tuteuré"
                value={nouvelle.nom}
                onChange={(e) =>
                  setNouvelle({ ...nouvelle, nom: e.target.value })
                }
              />
            </Champ>
          )}
          <div className="row">
            <Champ
              id="nc-q"
              label="Rechercher une personne"
              className="col-sm-7 mb-0"
            >
              <input
                id="nc-q"
                className="form-control"
                placeholder="Nom ou prénom"
                value={nouvelle.q}
                onChange={(e) =>
                  setNouvelle({ ...nouvelle, q: e.target.value })
                }
              />
            </Champ>
            <Champ id="nc-role" label="Rôle" className="col-sm-5 mb-0">
              <select
                id="nc-role"
                className="form-select"
                value={nouvelle.role}
                onChange={(e) =>
                  setNouvelle({ ...nouvelle, role: e.target.value })
                }
              >
                <option value="">Tous</option>
                <option value="enseignant">Enseignants</option>
                <option value="etudiant">Étudiants</option>
                <option value="admin">Administration</option>
              </select>
            </Champ>
          </div>
          <div className="dash-liste-contacts">
            {nouvelle.contacts.length === 0 && (
              <p className="dash-vide">Aucune personne trouvée.</p>
            )}
            {nouvelle.contacts.map((c) => (
              <label key={c._id}>
                <input
                  type={nouvelle.mode === "direct" ? "radio" : "checkbox"}
                  name="nc-choix"
                  checked={nouvelle.choix.includes(c._id)}
                  onChange={() => basculer(c._id)}
                />
                <span>
                  {nom(c)}{" "}
                  <small style={{ color: "#8c9bbd" }}>
                    · {ROLES[c.role] || c.role}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <p style={{ color: "#8c9bbd", fontSize: ".8rem" }}>
            {nouvelle.mode === "direct"
              ? nouvelle.choix.length === 0
                ? "Choisissez la personne avec qui discuter."
                : "Conversation directe."
              : nouvelle.choix.length < 2
                ? "Choisissez au moins 2 personnes pour créer le groupe."
                : `Groupe de ${nouvelle.choix.length + 1} personnes (vous compris).`}
          </p>
        </Modale>
      )}
    </>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import {
  UserPlus,
  Calendar,
  MapPin,
  Flag,
  Mail,
  Phone,
  Building2,
  Wallet,
  ShieldCheck,
  FileText,
  Plus,
  Eye,
  Trash2,
  CheckCircle2,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import DocumentViewerModal from "./DocumentViewerModal";
import type { ViewerDocument } from "./DocumentViewerModal";
import { RoomStatusBadge } from "@/components/kaizen/room-status-badge";
import type { Bien, Chambre } from "./types";
import { TYPES_DOCUMENT_LOCATAIRE } from "./types";

interface InvitationOut {
  id: number;
  code: string;
  nom: string;
  prenom: string;
  email: string;
  date_expiration: string | null;
}

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

const DOCUMENTS_RECOMMANDES = ["Pièce d'identité", "Justificatif de domicile", "Contrat de travail", "Bulletin de salaire"];

function fmt(montant: number): string {
  return `${new Intl.NumberFormat("fr-FR").format(montant)} €`;
}

interface PendingDocument {
  localId: string;
  type: string;
  file: File;
}

async function uploaderJustificatif(invitationId: number, typeDocument: string, fichier: File) {
  const formData = new FormData();
  formData.append("type_document", typeDocument);
  formData.append("fichier", fichier);
  await api.postForm(`/invitations/${invitationId}/documents`, formData);
}

export default function InviteLocataireModal({
  onClose,
  onInvited,
}: {
  onClose: () => void;
  onInvited: (invitation: InvitationOut, avertissements: string[]) => void;
}) {
  const [biens, setBiens] = useState<Bien[]>([]);
  const [chambresLibres, setChambresLibres] = useState<Chambre[]>([]);
  const [bienId, setBienId] = useState<string>("");
  const [chambreId, setChambreId] = useState<string>("");
  const [chambresLoading, setChambresLoading] = useState(false);

  const [identite, setIdentite] = useState({
    nom: "",
    prenom: "",
    date_naissance: "",
    lieu_naissance: "",
    nationalite: "",
    email: "",
    telephone: "",
  });

  const [dateEntree, setDateEntree] = useState("");

  const [conditions, setConditions] = useState({
    loyer_mensuel: "",
    charges: "",
    caution: "",
    echeance_jour_du_mois: "5",
    date_debut_contrat: "",
    date_fin_contrat: "",
    notes: "",
  });

  const [premierLoyerMode, setPremierLoyerMode] = useState<"mois_suivant" | "mois_complet" | "prorata">("mois_suivant");
  const [dateDebutLoyer, setDateDebutLoyer] = useState("");
  const [dateDebutLoyerModifieeManuellement, setDateDebutLoyerModifieeManuellement] = useState(false);

  // La date de début du loyer se recalcule automatiquement à partir de la
  // date d'entrée + du mode choisi, tant que le propriétaire ne l'a pas
  // modifiée lui-même à la main (auquel cas on respecte son choix).
  // Arithmétique sur les composants "YYYY-MM-DD" directement (jamais via
  // `new Date(string)` + `toISOString()`, qui traversent UTC et peuvent
  // décaler la date d'un jour selon le fuseau horaire du navigateur).
  useEffect(() => {
    if (dateDebutLoyerModifieeManuellement) return;
    if (!dateEntree) {
      setDateDebutLoyer("");
      return;
    }
    const [anneeEntree, moisEntree] = dateEntree.split("-").map(Number);
    let annee = anneeEntree;
    let mois = moisEntree;
    if (premierLoyerMode === "mois_suivant") {
      mois += 1;
      if (mois > 12) {
        mois = 1;
        annee += 1;
      }
    }
    setDateDebutLoyer(`${annee}-${String(mois).padStart(2, "0")}-01`);
  }, [dateEntree, premierLoyerMode, dateDebutLoyerModifieeManuellement]);

  const [typeDocCourant, setTypeDocCourant] = useState(TYPES_DOCUMENT_LOCATAIRE[0]);
  const [documents, setDocuments] = useState<PendingDocument[]>([]);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get<Bien[]>("/biens").then(setBiens).catch(() => setError("Impossible de charger vos biens."));
  }, []);

  useEffect(() => {
    if (!bienId) {
      setChambresLibres([]);
      setChambreId("");
      return;
    }
    setChambresLoading(true);
    setChambreId("");
    api
      .get<Chambre[]>(`/biens/${bienId}/chambres`)
      .then((data) => setChambresLibres(data.filter((c) => c.statut === "Libre")))
      .catch(() => setError("Impossible de charger les chambres de ce bien."))
      .finally(() => setChambresLoading(false));
  }, [bienId]);

  const bienSelectionne = biens.find((b) => String(b.id) === bienId);
  const chambreSelectionnee = chambresLibres.find((c) => String(c.id) === chambreId);

  // Les conditions locatives se pré-remplissent avec les valeurs déjà
  // connues de la chambre, mais restent modifiables (la caution négociée
  // pour ce locataire précis peut différer du tarif affiché de la chambre).
  useEffect(() => {
    if (chambreSelectionnee) {
      setConditions((c) => ({
        ...c,
        loyer_mensuel: chambreSelectionnee.loyer_mensuel,
        charges: chambreSelectionnee.charges,
        caution: chambreSelectionnee.caution,
        echeance_jour_du_mois: String(chambreSelectionnee.echeance_jour_du_mois),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chambreId]);

  const totalMensuel = (Number(conditions.loyer_mensuel) || 0) + (Number(conditions.charges) || 0);

  function ajouterDocument() {
    const input = window.document.createElement("input");
    input.type = "file";
    input.accept = ".pdf,.jpg,.jpeg,.png,.webp";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      setDocuments((docs) => [...docs, { localId: `${Date.now()}-${Math.random()}`, type: typeDocCourant, file }]);
    };
    input.click();
  }

  function supprimerDocument(localId: string) {
    setDocuments((docs) => docs.filter((d) => d.localId !== localId));
    setViewerIndex(null);
  }

  const viewerDocuments: ViewerDocument[] = useMemo(
    () =>
      documents.map((d) => ({
        id: d.localId,
        label: d.type,
        name: d.file.name,
        source: { kind: "local", file: d.file },
      })),
    [documents]
  );

  const dossierChecklist = useMemo(() => {
    const typesPresents = new Set(documents.map((d) => d.type));
    const recommandes = DOCUMENTS_RECOMMANDES.map((type) => ({ type, present: typesPresents.has(type) }));
    const autres = documents
      .filter((d) => !DOCUMENTS_RECOMMANDES.includes(d.type))
      .map((d) => ({ type: d.type, present: true }));
    return [...recommandes, ...autres];
  }, [documents]);

  const pretAEnvoyer = Boolean(chambreId && identite.nom && identite.prenom && identite.email);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!chambreId) return;
    setLoading(true);
    setError("");

    let invitation: InvitationOut;
    try {
      invitation = await api.post<InvitationOut>(`/proprietaires/moi/chambres/${chambreId}/inviter-locataire`, {
        nom: identite.nom,
        prenom: identite.prenom,
        email: identite.email,
        telephone: identite.telephone || null,
        date_naissance: identite.date_naissance || null,
        lieu_naissance: identite.lieu_naissance || null,
        nationalite: identite.nationalite || null,
        date_entree: dateEntree || null,
        date_debut_contrat: conditions.date_debut_contrat || null,
        date_fin_contrat: conditions.date_fin_contrat || null,
        notes: conditions.notes || null,
        loyer_mensuel: conditions.loyer_mensuel ? Number(conditions.loyer_mensuel) : null,
        charges: conditions.charges ? Number(conditions.charges) : null,
        caution: conditions.caution ? Number(conditions.caution) : null,
        echeance_jour_du_mois: conditions.echeance_jour_du_mois ? Number(conditions.echeance_jour_du_mois) : null,
        date_debut_loyer: dateDebutLoyer || null,
        premier_loyer_mode: premierLoyerMode,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi de l'invitation.");
      setLoading(false);
      return;
    }

    // L'invitation est créée : on ne l'annule jamais si un upload échoue
    // ensuite (le code est déjà généré et envoyé). On collecte simplement
    // des avertissements clairs pour le propriétaire.
    const avertissements: string[] = [];
    for (const doc of documents) {
      try {
        await uploaderJustificatif(invitation.id, doc.type, doc.file);
      } catch (err) {
        avertissements.push(`${doc.type} : ${err instanceof ApiError ? err.message : "échec de l'envoi."}`);
      }
    }

    setLoading(false);
    onInvited(invitation, avertissements);
  }

  return (
    <Modal title="Nouveau locataire — dossier d'entrée locative" onClose={onClose} maxWidth="max-w-3xl">
      <form onSubmit={handleSubmit} className="grid gap-8">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <SectionTitre numero={1} titre="Identité du locataire" />
        <section className="-mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Prénom *">
              <input
                required
                value={identite.prenom}
                onChange={(e) => setIdentite((f) => ({ ...f, prenom: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Nom *">
              <input
                required
                value={identite.nom}
                onChange={(e) => setIdentite((f) => ({ ...f, nom: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Date de naissance" icon={Calendar}>
              <input
                type="date"
                value={identite.date_naissance}
                onChange={(e) => setIdentite((f) => ({ ...f, date_naissance: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Lieu de naissance" icon={MapPin}>
              <input
                value={identite.lieu_naissance}
                onChange={(e) => setIdentite((f) => ({ ...f, lieu_naissance: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Nationalité" icon={Flag}>
              <input
                value={identite.nationalite}
                onChange={(e) => setIdentite((f) => ({ ...f, nationalite: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Email *" icon={Mail}>
              <input
                required
                type="email"
                value={identite.email}
                onChange={(e) => setIdentite((f) => ({ ...f, email: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Téléphone" icon={Phone}>
              <input
                value={identite.telephone}
                onChange={(e) => setIdentite((f) => ({ ...f, telephone: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>
        </section>

        <SectionTitre numero={2} titre="Logement" />
        <section className="-mt-4 grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Bien *" icon={Building2}>
              <select required value={bienId} onChange={(e) => setBienId(e.target.value)} className={inputClass}>
                <option value="">Sélectionner...</option>
                {biens.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nom}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Chambre *">
              <select
                required
                disabled={!bienId || chambresLoading}
                value={chambreId}
                onChange={(e) => setChambreId(e.target.value)}
                className={`${inputClass} disabled:bg-stone-50 disabled:text-ink-700/40`}
              >
                <option value="">
                  {!bienId
                    ? "Choisir un bien d'abord"
                    : chambresLoading
                      ? "Chargement..."
                      : chambresLibres.length === 0
                        ? "Aucune chambre libre"
                        : "Sélectionner..."}
                </option>
                {chambresLibres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.numero}
                    {c.nom ? ` — ${c.nom}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {chambreSelectionnee && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-4">
              <RoomStatusBadge statut="Libre" />
              <span className="text-sm font-medium text-ink-900">
                {bienSelectionne?.nom}, chambre {chambreSelectionnee.numero}
              </span>
              <span className="text-xs text-ink-700/50">
                Loyer actuel de la chambre : {fmt(Number(chambreSelectionnee.loyer_mensuel))}
              </span>
            </div>
          )}

          <div className="w-1/2 pr-2">
            <Field label="Date d'entrée dans le logement" icon={Calendar}>
              <input type="date" value={dateEntree} onChange={(e) => setDateEntree(e.target.value)} className={inputClass} />
            </Field>
          </div>
        </section>

        <SectionTitre numero={3} titre="Conditions locatives" />
        <section className="-mt-4 grid gap-4">
          <div className="grid grid-cols-3 gap-4">
            <Field label="Loyer mensuel (€)" icon={Wallet}>
              <input
                type="number"
                min="0"
                value={conditions.loyer_mensuel}
                onChange={(e) => setConditions((c) => ({ ...c, loyer_mensuel: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Charges (€)">
              <input
                type="number"
                min="0"
                value={conditions.charges}
                onChange={(e) => setConditions((c) => ({ ...c, charges: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Caution / dépôt de garantie (€)" icon={ShieldCheck}>
              <input
                type="number"
                min="0"
                value={conditions.caution}
                onChange={(e) => setConditions((c) => ({ ...c, caution: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-ink-900 px-5 py-4 text-white">
            <div className="flex gap-8 text-sm">
              <span>
                Loyer <strong className="ml-1.5 font-serif text-base">{fmt(Number(conditions.loyer_mensuel) || 0)}</strong>
              </span>
              <span>
                Charges <strong className="ml-1.5 font-serif text-base">{fmt(Number(conditions.charges) || 0)}</strong>
              </span>
            </div>
            <div className="text-right">
              <p className="font-mono text-[10px] uppercase tracking-wide text-white/50">Total mensuel</p>
              <p className="font-serif text-xl font-semibold text-brass-300">{fmt(totalMensuel)}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <Field label="Échéance du loyer (jour du mois)">
              <input
                type="number"
                min="1"
                max="28"
                value={conditions.echeance_jour_du_mois}
                onChange={(e) => setConditions((c) => ({ ...c, echeance_jour_du_mois: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Date de début du contrat">
              <input
                type="date"
                value={conditions.date_debut_contrat}
                onChange={(e) => setConditions((c) => ({ ...c, date_debut_contrat: e.target.value }))}
                className={inputClass}
              />
            </Field>
            <Field label="Date de fin (si applicable)">
              <input
                type="date"
                value={conditions.date_fin_contrat}
                onChange={(e) => setConditions((c) => ({ ...c, date_fin_contrat: e.target.value }))}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="rounded-xl border border-stone-200 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-700/60">Premier loyer</p>
            <div className="flex flex-wrap gap-4 text-sm">
              {(
                [
                  { value: "mois_suivant", label: "À partir du mois suivant" },
                  { value: "mois_complet", label: "Mois complet" },
                  { value: "prorata", label: "Prorata" },
                ] as const
              ).map((option) => (
                <label key={option.value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="premier_loyer_mode"
                    checked={premierLoyerMode === option.value}
                    onChange={() => setPremierLoyerMode(option.value)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <div className="mt-3 max-w-xs">
              <Field label="Date de début du loyer" icon={Calendar}>
                <input
                  type="date"
                  value={dateDebutLoyer}
                  onChange={(e) => {
                    setDateDebutLoyer(e.target.value);
                    setDateDebutLoyerModifieeManuellement(true);
                  }}
                  className={inputClass}
                />
              </Field>
            </div>
            <p className="mt-2 text-xs text-ink-700/50">
              Les échéances et notifications de loyer commenceront à partir de cette date.
            </p>
          </div>

          <Field label="Autres informations utiles">
            <textarea
              rows={2}
              placeholder="Garant, modalités particulières, remarques..."
              value={conditions.notes}
              onChange={(e) => setConditions((c) => ({ ...c, notes: e.target.value }))}
              className={inputClass}
            />
          </Field>
        </section>

        <SectionTitre numero={4} titre="Dossier justificatif" />
        <section className="-mt-4 grid gap-4">
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-stone-50 p-4">
            <select
              value={typeDocCourant}
              onChange={(e) => setTypeDocCourant(e.target.value)}
              className={`${inputClass} w-auto flex-1`}
            >
              {TYPES_DOCUMENT_LOCATAIRE.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={ajouterDocument}
              className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600"
            >
              <Plus className="h-4 w-4" />
              Ajouter un document
            </button>
          </div>

          {documents.length === 0 ? (
            <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-ink-700/60">
              Aucun document ajouté pour le moment. Vous pouvez en ajouter autant que nécessaire.
            </p>
          ) : (
            <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
              {documents.map((d, i) => (
                <div key={d.localId} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-brass-600" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-700/50">{d.type}</p>
                      <p className="truncate text-sm font-medium">{d.file.name}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="flex items-center gap-1 whitespace-nowrap text-xs font-medium text-sage-600">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Prêt à l&apos;envoi
                    </span>
                    <button
                      type="button"
                      onClick={() => setViewerIndex(i)}
                      title="Voir"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => supprimerDocument(d.localId)}
                      title="Supprimer"
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <SectionTitre numero={5} titre="Résumé avant validation" />
        <section className="-mt-4 grid gap-4 rounded-2xl border border-stone-200 bg-stone-50 p-6">
          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Locataire</p>
              <p className="font-serif text-base">
                {identite.prenom || identite.nom ? `${identite.prenom} ${identite.nom}` : "—"}
              </p>
            </div>
            <div>
              <p className="mb-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Logement</p>
              <p className="font-serif text-base">
                {bienSelectionne ? bienSelectionne.nom : "—"}
                {chambreSelectionnee ? ` — Chambre ${chambreSelectionnee.numero}` : ""}
              </p>
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Conditions</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
              <span>
                Loyer <strong>{fmt(Number(conditions.loyer_mensuel) || 0)}</strong>
              </span>
              <span>
                Charges <strong>{fmt(Number(conditions.charges) || 0)}</strong>
              </span>
              <span>
                Total <strong>{fmt(totalMensuel)}</strong>
              </span>
              <span>
                Caution <strong>{fmt(Number(conditions.caution) || 0)}</strong>
              </span>
            </div>
            {dateEntree && (
              <p className="mt-1 text-sm text-ink-700/70">
                Entrée : <strong>{new Date(dateEntree).toLocaleDateString("fr-FR")}</strong>
              </p>
            )}
          </div>

          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Dossier</p>
            <div className="grid gap-1 text-sm">
              {dossierChecklist.map(({ type, present }) => (
                <span key={type} className={present ? "text-sage-600" : "text-ink-700/50"}>
                  {present ? "✓" : "⚠"} {type} {!present && <span className="italic">Manquant</span>}
                </span>
              ))}
            </div>
          </div>
        </section>

        <div className="flex justify-end gap-3 border-t border-stone-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading || !pretAEnvoyer}
            className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {loading ? "Création..." : "Créer le locataire"}
          </button>
        </div>
      </form>

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </Modal>
  );
}

function SectionTitre({ numero, titre }: { numero: number; titre: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ink-900 font-mono text-xs font-semibold text-white">
        {numero}
      </span>
      <h3 className="font-serif text-base">{titre}</h3>
      <div className="h-px flex-1 bg-stone-200" />
    </div>
  );
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string;
  icon?: typeof Calendar;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-ink-700/60">
        {Icon && <Icon className="h-3 w-3" />}
        {label}
      </span>
      {children}
    </label>
  );
}

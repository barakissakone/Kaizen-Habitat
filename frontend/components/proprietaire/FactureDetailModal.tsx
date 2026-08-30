"use client";

import { useEffect, useState } from "react";
import { Archive, Eye, RotateCcw, RotateCw, Upload } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import StatutFactureBadge from "./StatutFactureBadge";
import DocumentViewerModal from "./DocumentViewerModal";
import type { ViewerDocument } from "./DocumentViewerModal";
import { CATEGORIES_FACTURE } from "./types";
import type { Bien, DocumentItem, FactureItem } from "./types";

function fmt(montant: string | number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("fr-FR") : "—";
}

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60";

/** §9 : fiche facture en modal (jamais de navigation vers une autre page) —
 * réutilisée à la fois par /proprietaire/charges (factures actives) et par
 * la page Archives (factures archivées, où le bouton Archiver devient
 * Restaurer). */
export default function FactureDetailModal({
  facture,
  biens,
  onClose,
  onChanged,
  onArchiveToggled,
  onRequestDelete,
}: {
  facture: FactureItem;
  biens: Bien[];
  onClose: () => void;
  onChanged: (maj: FactureItem) => void;
  onArchiveToggled: () => void;
  onRequestDelete: (f: FactureItem) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [payer, setPayer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Champs d'édition.
  const [fournisseur, setFournisseur] = useState(facture.fournisseur);
  const [categorie, setCategorie] = useState(facture.categorie);
  const [dateEcheance, setDateEcheance] = useState(facture.date_echeance);
  const [montant, setMontant] = useState(facture.montant);
  const [description, setDescription] = useState(facture.description ?? "");

  // Paiement.
  const [montantPaye, setMontantPaye] = useState(facture.montant_restant);
  const [datePaiement, setDatePaiement] = useState(new Date().toISOString().slice(0, 10));

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    loadDocuments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facture.id]);

  async function loadDocuments() {
    setDocsLoading(true);
    try {
      setDocuments(await api.get<DocumentItem[]>(`/factures/${facture.id}/documents`));
    } catch {
      /* pas bloquant pour l'affichage du reste de la fiche */
    } finally {
      setDocsLoading(false);
    }
  }

  async function saveEdition(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const maj = await api.patch<FactureItem>(`/factures/${facture.id}`, {
        fournisseur,
        categorie,
        date_echeance: dateEcheance,
        montant: Number(montant),
        description: description || null,
      });
      setEditing(false);
      onChanged(maj);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la modification.");
    } finally {
      setSaving(false);
    }
  }

  async function enregistrerPaiement(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const maj = await api.post<FactureItem>(`/factures/${facture.id}/payer`, {
        montant_paye: Number(montantPaye),
        date_paiement: datePaiement,
      });
      setPayer(false);
      onChanged(maj);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'enregistrement du paiement.");
    } finally {
      setSaving(false);
    }
  }

  async function genererProchaineEcheance() {
    setSaving(true);
    setError("");
    try {
      await api.post(`/factures/${facture.id}/generer-prochaine-echeance`);
      const fraiche = await api.get<FactureItem>(`/factures/${facture.id}`);
      onChanged(fraiche);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la génération de l'échéance suivante.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleArchivage() {
    setSaving(true);
    setError("");
    try {
      const action = facture.archive_le ? "restaurer" : "archiver";
      await api.post(`/factures/${facture.id}/${action}`);
      onArchiveToggled();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du changement d'archivage.");
      setSaving(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("type_document", "Facture");
      formData.append("fichier", uploadFile);
      await api.postForm(`/factures/${facture.id}/documents`, formData);
      setUploadFile(null);
      await loadDocuments();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi du fichier.");
    } finally {
      setUploading(false);
    }
  }

  const viewerDocuments: ViewerDocument[] = documents.map((d) => ({
    id: d.id,
    label: d.type_document ?? "Justificatif",
    name: d.nom_fichier,
    source: {
      kind: "remote",
      fetchUrl: `/factures/${facture.id}/documents/${d.id}/telecharger?apercu=true`,
      downloadUrl: `/factures/${facture.id}/documents/${d.id}/telecharger`,
      mimeType: d.mime_type,
    },
  }));

  const peutPayer = facture.statut !== "Payée" && facture.statut !== "Annulée";
  const bien = biens.find((b) => b.id === facture.bien_id);

  return (
    <Modal title={editing ? "Modifier la facture" : facture.fournisseur} onClose={onClose} maxWidth="max-w-2xl">
      {error && (
        <div className="mb-4 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}

      {facture.archive_le && (
        <div className="mb-4 rounded-lg border-l-4 border-stone-300 bg-stone-100 px-4 py-2.5 text-sm text-ink-700/70">
          Facture archivée le {fmtDate(facture.archive_le)} — historique conservé, lecture recommandée.
        </div>
      )}

      {editing ? (
        <form onSubmit={saveEdition} className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className={labelClass}>Fournisseur</span>
              <input required value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Catégorie</span>
              <select value={categorie} onChange={(e) => setCategorie(e.target.value as typeof categorie)} className={inputClass}>
                {CATEGORIES_FACTURE.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className={labelClass}>Date d&apos;échéance</span>
              <input required type="date" value={dateEcheance} onChange={(e) => setDateEcheance(e.target.value)} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>Montant TTC</span>
              <input required type="number" min="0" step="0.01" value={montant} onChange={(e) => setMontant(e.target.value)} className={inputClass} />
            </label>
          </div>
          <label className="block">
            <span className={labelClass}>Description</span>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </label>
          <div className="mt-2 flex justify-end gap-3">
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200">
              Annuler
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60">
              {saving ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="mb-5 flex items-center justify-between">
            <span className="rounded-full bg-brass-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-brass-600">
              {facture.categorie}
            </span>
            <StatutFactureBadge statut={facture.statut} />
          </div>

          <dl className="mb-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <Champ label="Bien" value={bien?.nom ?? facture.bien_nom} />
            <Champ label="Chambre" value={facture.chambre_numero ? `Ch. ${facture.chambre_numero}` : "Bien entier"} />
            <Champ label="Période" value={new Date(facture.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })} />
            <Champ label="Date de facture" value={fmtDate(facture.date_facture)} />
            <Champ label="Date d'échéance" value={fmtDate(facture.date_echeance)} />
            <Champ label="Date de paiement" value={fmtDate(facture.date_paiement)} />
            {facture.montant_ht && <Champ label="Montant HT" value={fmt(facture.montant_ht)} />}
            {facture.montant_tva && <Champ label="TVA" value={fmt(facture.montant_tva)} />}
            <Champ label="Montant TTC" value={fmt(facture.montant)} />
            <Champ label="Montant payé" value={fmt(facture.montant_paye)} />
            <Champ label="Reste à payer" value={fmt(facture.montant_restant)} />
            {facture.is_recurring && (
              <Champ
                label="Récurrence"
                value={`${facture.frequence} — prochaine : ${fmtDate(facture.date_prochaine_echeance)}`}
              />
            )}
          </dl>

          {facture.description && (
            <p className="mb-6 rounded-lg bg-stone-50 p-4 text-sm text-ink-700/70">{facture.description}</p>
          )}

          {payer && (
            <form onSubmit={enregistrerPaiement} className="mb-6 grid gap-3 rounded-lg border border-brass-500/30 bg-brass-500/5 p-4">
              <p className="text-sm font-semibold text-ink-900">Enregistrer un paiement</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className={labelClass}>Montant payé</span>
                  <input required type="number" min="0" step="0.01" value={montantPaye} onChange={(e) => setMontantPaye(e.target.value)} className={inputClass} />
                </label>
                <label className="block">
                  <span className={labelClass}>Date de paiement</span>
                  <input type="date" value={datePaiement} onChange={(e) => setDatePaiement(e.target.value)} className={inputClass} />
                </label>
              </div>
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setPayer(false)} className="rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-stone-200">
                  Annuler
                </button>
                <button type="submit" disabled={saving} className="rounded-lg bg-sage-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sage-600 disabled:opacity-60">
                  {saving ? "Enregistrement..." : "Confirmer le paiement"}
                </button>
              </div>
            </form>
          )}

          <div className="mb-6">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Document justificatif</p>
            <div className="mb-3 overflow-hidden rounded-lg border border-stone-200">
              {docsLoading ? (
                <p className="px-4 py-6 text-center text-xs text-ink-700/50">Chargement...</p>
              ) : documents.length === 0 ? (
                <p className="px-4 py-6 text-center text-xs text-ink-700/60">Aucun justificatif pour le moment.</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {documents.map((doc, i) => (
                    <li key={doc.id} className="flex items-center justify-between gap-3 px-4 py-3">
                      <p className="truncate text-sm font-medium">{doc.nom_fichier}</p>
                      <button
                        onClick={() => setViewerIndex(i)}
                        title="Voir"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 hover:bg-ink-900/10"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <form onSubmit={handleUpload} className="flex items-center gap-3 rounded-lg bg-stone-50 p-3">
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="flex-1 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
              />
              <button
                type="submit"
                disabled={!uploadFile || uploading}
                className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
              >
                <Upload className="h-4 w-4" />
                {uploading ? "Envoi..." : "Ajouter"}
              </button>
            </form>
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-stone-200 pt-5">
            {facture.is_recurring && (
              <button
                onClick={genererProchaineEcheance}
                disabled={saving}
                className="flex items-center gap-2 rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-stone-200 disabled:opacity-60"
              >
                <RotateCw className="h-4 w-4" />
                Générer la prochaine échéance
              </button>
            )}
            <button
              onClick={toggleArchivage}
              disabled={saving}
              className="flex items-center gap-2 rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-stone-200 disabled:opacity-60"
            >
              {facture.archive_le ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
              {facture.archive_le ? "Restaurer" : "Archiver"}
            </button>
            {peutPayer && (
              <button onClick={() => setPayer(true)} className="rounded-lg bg-sage-500 px-4 py-2 text-sm font-semibold text-white hover:bg-sage-600">
                Marquer comme payée
              </button>
            )}
            <button onClick={() => setEditing(true)} className="rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600">
              Modifier
            </button>
            <button onClick={() => onRequestDelete(facture)} className="rounded-lg bg-brick-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brick-600">
              Supprimer
            </button>
          </div>
        </>
      )}

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </Modal>
  );
}

function Champ({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</dt>
      <dd className="mt-0.5 font-medium text-ink-900">{value}</dd>
    </div>
  );
}

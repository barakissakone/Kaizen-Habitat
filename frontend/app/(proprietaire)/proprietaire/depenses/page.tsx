"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Wallet, Trash2, Upload, Eye, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "@/components/proprietaire/Modal";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import DocumentViewerModal from "@/components/proprietaire/DocumentViewerModal";
import type { ViewerDocument } from "@/components/proprietaire/DocumentViewerModal";
import { CATEGORIES_DEPENSE } from "@/components/proprietaire/types";
import type { DepenseItem, Bien, Chambre, DocumentItem } from "@/components/proprietaire/types";

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function DepensesPage() {
  const [depenses, setDepenses] = useState<DepenseItem[]>([]);
  const [biens, setBiens] = useState<Bien[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  const [bienFiltre, setBienFiltre] = useState("");
  const [categorieFiltre, setCategorieFiltre] = useState("");
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<DepenseItem | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [justificatifsPour, setJustificatifsPour] = useState<DepenseItem | null>(null);

  useEffect(() => {
    api.get<Bien[]>("/biens").then(setBiens).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bienFiltre, categorieFiltre]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (bienFiltre) params.set("bien_id", bienFiltre);
      if (categorieFiltre) params.set("categorie", categorieFiltre);
      setDepenses(await api.get<DepenseItem[]>(`/depenses?${params.toString()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les dépenses.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/depenses/${deleting.id}`);
      setFlash("Dépense supprimée.");
      setDeleting(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  const total = useMemo(() => depenses.reduce((sum, d) => sum + Number(d.montant), 0), [depenses]);

  const selectClass =
    "rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Dépenses</h1>
          <p className="text-sm text-ink-700/60">Suivi des dépenses liées à vos biens</p>
        </div>
        <button
          onClick={() => setCreating(true)}
          className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600"
        >
          <Plus className="h-4 w-4" />
          Ajouter une dépense
        </button>
      </header>

      <div className="px-10 py-8">
        {flash && (
          <div className="mb-6 flex items-center justify-between rounded-lg border-l-4 border-sage-500 bg-sage-200/40 px-5 py-3 text-sm font-medium text-sage-600">
            {flash}
            <button onClick={() => setFlash("")} aria-label="Fermer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {error && (
          <div className="mb-6 flex items-center justify-between rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
            <button onClick={() => setError("")} aria-label="Fermer">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="mb-6 rounded-2xl bg-white p-6 shadow-sm">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brick-500 text-white">
            <Wallet className="h-5 w-5" />
          </div>
          <p className="mt-3 font-serif text-2xl font-semibold">{fmt(String(total))}</p>
          <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">
            Total {depenses.length > 0 ? "sur la sélection" : ""}
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Historique</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {depenses.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select value={bienFiltre} onChange={(e) => setBienFiltre(e.target.value)} className={selectClass}>
                <option value="">Tous les biens</option>
                {biens.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nom}
                  </option>
                ))}
              </select>
              <select value={categorieFiltre} onChange={(e) => setCategorieFiltre(e.target.value)} className={selectClass}>
                <option value="">Toutes catégories</option>
                {CATEGORIES_DEPENSE.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : depenses.length === 0 ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/60">Aucune dépense pour ces filtres.</p>
          ) : (
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Date", "Bien / Chambre", "Catégorie", "Description", "Montant", "Actions"].map((h) => (
                    <th
                      key={h}
                      className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {depenses.map((d) => (
                  <tr key={d.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                    <td className="px-8 py-4 text-sm text-ink-700/70">
                      {new Date(d.date_depense).toLocaleDateString("fr-FR")}
                    </td>
                    <td className="px-8 py-4 text-sm">
                      {d.bien_nom}
                      {d.chambre_numero ? ` — Ch. ${d.chambre_numero}` : ""}
                    </td>
                    <td className="px-8 py-4">
                      <span className="rounded-full bg-brass-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-brass-600">
                        {d.categorie}
                      </span>
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">{d.description ?? "—"}</td>
                    <td className="px-8 py-4 text-sm font-medium">{fmt(d.montant)}</td>
                    <td className="px-8 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => setJustificatifsPour(d)}
                          title="Justificatifs"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                        >
                          <Eye className="h-4 w-4" />
                          {d.nb_justificatifs > 0 && (
                            <span className="ml-0.5 text-[10px] font-bold">{d.nb_justificatifs}</span>
                          )}
                        </button>
                        <button
                          onClick={() => setDeleting(d)}
                          title="Supprimer"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {creating && (
        <NouvelleDepenseModal
          biens={biens}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setFlash("Dépense ajoutée.");
            load();
          }}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          itemName={`la dépense « ${deleting.categorie} — ${fmt(deleting.montant)} »`}
          loading={deleteLoading}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}

      {justificatifsPour && (
        <JustificatifsModal depense={justificatifsPour} onClose={() => setJustificatifsPour(null)} onChanged={load} />
      )}
    </div>
  );
}

function NouvelleDepenseModal({
  biens,
  onClose,
  onCreated,
}: {
  biens: Bien[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [bienId, setBienId] = useState("");
  const [chambres, setChambres] = useState<Chambre[]>([]);
  const [chambreId, setChambreId] = useState("");
  const [categorie, setCategorie] = useState(CATEGORIES_DEPENSE[0]);
  const [montant, setMontant] = useState("");
  const [dateDepense, setDateDepense] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!bienId) {
      setChambres([]);
      setChambreId("");
      return;
    }
    api.get<Chambre[]>(`/biens/${bienId}/chambres`).then(setChambres).catch(() => setChambres([]));
  }, [bienId]);

  const inputClass =
    "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.post("/depenses", {
        bien_id: Number(bienId),
        chambre_id: chambreId ? Number(chambreId) : null,
        categorie,
        montant: Number(montant),
        date_depense: dateDepense,
        description: description || null,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'ajout de la dépense.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Nouvelle dépense" onClose={onClose}>
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Bien</span>
            <select required value={bienId} onChange={(e) => setBienId(e.target.value)} className={inputClass}>
              <option value="">Sélectionner...</option>
              {biens.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nom}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
              Chambre (optionnel)
            </span>
            <select
              disabled={!bienId}
              value={chambreId}
              onChange={(e) => setChambreId(e.target.value)}
              className={`${inputClass} disabled:bg-stone-50 disabled:text-ink-700/40`}
            >
              <option value="">Bien entier</option>
              {chambres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Catégorie</span>
            <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={inputClass}>
              {CATEGORIES_DEPENSE.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Montant (€)</span>
            <input required type="number" min="0" value={montant} onChange={(e) => setMontant(e.target.value)} className={inputClass} />
          </label>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Date</span>
          <input required type="date" value={dateDepense} onChange={(e) => setDateDepense(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
            Description (optionnel)
          </span>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </label>
        <div className="mt-2 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200">
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading || !bienId || !montant}
            className="rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            {loading ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function JustificatifsModal({
  depense,
  onClose,
  onChanged,
}: {
  depense: DepenseItem;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load() {
    setLoading(true);
    try {
      setDocuments(await api.get<DocumentItem[]>(`/depenses/${depense.id}/documents`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les justificatifs.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("type_document", "Justificatif");
      formData.append("fichier", file);
      await api.postForm(`/depenses/${depense.id}/documents`, formData);
      setFile(null);
      await load();
      onChanged();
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
      fetchUrl: `/depenses/${depense.id}/documents/${d.id}/telecharger?apercu=true`,
      downloadUrl: `/depenses/${depense.id}/documents/${d.id}/telecharger`,
      mimeType: d.mime_type,
    },
  }));

  return (
    <Modal title={`Justificatifs — ${depense.categorie}`} onClose={onClose}>
      {error && (
        <div className="mb-3 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2 text-xs font-medium text-brick-600">
          {error}
        </div>
      )}

      <div className="mb-4 overflow-hidden rounded-lg border border-stone-200">
        {loading ? (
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

      <form onSubmit={handleUpload} className="flex items-center gap-3 rounded-lg bg-stone-50 p-4">
        <input
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="flex-1 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
        />
        <button
          type="submit"
          disabled={!file || uploading}
          className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
        >
          <Upload className="h-4 w-4" />
          {uploading ? "Envoi..." : "Ajouter"}
        </button>
      </form>

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </Modal>
  );
}

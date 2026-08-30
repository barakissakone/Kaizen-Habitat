"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  ReceiptEuro,
  Wallet,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Trash2,
  Eye,
  X,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "@/components/proprietaire/Modal";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import StatutFactureBadge from "@/components/proprietaire/StatutFactureBadge";
import FactureDetailModal from "@/components/proprietaire/FactureDetailModal";
import { CATEGORIES_FACTURE, FREQUENCES_RECURRENCE } from "@/components/proprietaire/types";
import type { Bien, Chambre, FactureItem, FrequenceRecurrence, StatutFacture } from "@/components/proprietaire/types";

const STATUTS_FACTURE: StatutFacture[] = ["À payer", "Payée", "En retard", "Annulée"];

function fmt(montant: string | number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

function fmtDate(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString("fr-FR") : "—";
}

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";
const selectClass =
  "rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60";

export default function ChargesPage() {
  const [factures, setFactures] = useState<FactureItem[]>([]);
  const [toutesFactures, setToutesFactures] = useState<FactureItem[]>([]);
  const [biens, setBiens] = useState<Bien[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  const [recherche, setRecherche] = useState("");
  const [anneeFiltre, setAnneeFiltre] = useState("");
  const [moisFiltre, setMoisFiltre] = useState("");
  const [bienFiltre, setBienFiltre] = useState("");
  const [categorieFiltre, setCategorieFiltre] = useState("");
  const [statutFiltre, setStatutFiltre] = useState("");

  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState<FactureItem | null>(null);
  const [deleting, setDeleting] = useState<FactureItem | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    api.get<Bien[]>("/biens").then(setBiens).catch(() => {});
    loadStats();
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recherche, anneeFiltre, moisFiltre, bienFiltre, categorieFiltre, statutFiltre]);

  function buildParams() {
    const params = new URLSearchParams();
    if (recherche) params.set("fournisseur", recherche);
    if (anneeFiltre) params.set("annee", anneeFiltre);
    if (moisFiltre) params.set("mois", moisFiltre);
    if (bienFiltre) params.set("bien_id", bienFiltre);
    if (categorieFiltre) params.set("categorie", categorieFiltre);
    if (statutFiltre) params.set("statut", statutFiltre);
    return params;
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      setFactures(await api.get<FactureItem[]>(`/factures?${buildParams().toString()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les factures.");
    } finally {
      setLoading(false);
    }
  }

  async function loadStats() {
    try {
      setToutesFactures(await api.get<FactureItem[]>("/factures"));
    } catch {
      /* les cartes statistiques restent simplement vides en cas d'échec */
    }
  }

  function refreshAll() {
    load();
    loadStats();
  }

  function resetFiltres() {
    setRecherche("");
    setAnneeFiltre("");
    setMoisFiltre("");
    setBienFiltre("");
    setCategorieFiltre("");
    setStatutFiltre("");
  }

  const filtresActifs = Boolean(recherche || anneeFiltre || moisFiltre || bienFiltre || categorieFiltre || statutFiltre);

  const stats = useMemo(() => {
    const maintenant = new Date();
    const duMois = toutesFactures.filter((f) => {
      const d = new Date(f.periode);
      return d.getFullYear() === maintenant.getFullYear() && d.getMonth() === maintenant.getMonth();
    });
    const montantTotal = duMois.reduce((s, f) => s + Number(f.montant), 0);
    const aPayer = duMois.filter((f) => f.statut === "À payer").reduce((s, f) => s + Number(f.montant_restant), 0);
    const paye = duMois.reduce((s, f) => s + Number(f.montant_paye), 0);
    const enRetard = duMois.filter((f) => f.statut === "En retard").reduce((s, f) => s + Number(f.montant_restant), 0);
    return { nb: duMois.length, montantTotal, aPayer, paye, enRetard };
  }, [toutesFactures]);

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/factures/${deleting.id}`);
      setFlash("Facture supprimée.");
      setDeleting(null);
      setSelected(null);
      refreshAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Charges & Factures</h1>
          <p className="text-sm text-ink-700/60">Suivez les charges et factures liées à vos biens</p>
        </div>
        <button
          onClick={() => setCreating(true)}
          className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600"
        >
          <Plus className="h-4 w-4" />
          Ajouter une facture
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

        <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-5">
          <StatCard icon={ReceiptEuro} label="Factures du mois" value={String(stats.nb)} tone="ink" />
          <StatCard icon={Wallet} label="Montant total" value={fmt(stats.montantTotal)} tone="brass" />
          <StatCard icon={Clock} label="À payer" value={fmt(stats.aPayer)} tone="brass" />
          <StatCard icon={CheckCircle2} label="Payé" value={fmt(stats.paye)} tone="sage" />
          <StatCard icon={AlertTriangle} label="En retard" value={fmt(stats.enRetard)} tone="brick" />
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Factures</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {factures.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-700/40" />
                <input
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Fournisseur..."
                  className={`${inputClass} w-40 pl-8`}
                />
              </div>
              <input
                type="number"
                value={anneeFiltre}
                onChange={(e) => setAnneeFiltre(e.target.value)}
                placeholder="Année"
                className={`${selectClass} w-24`}
              />
              <select value={moisFiltre} onChange={(e) => setMoisFiltre(e.target.value)} className={selectClass}>
                <option value="">Tous les mois</option>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2000, m - 1, 1).toLocaleDateString("fr-FR", { month: "long" })}
                  </option>
                ))}
              </select>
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
                {CATEGORIES_FACTURE.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select value={statutFiltre} onChange={(e) => setStatutFiltre(e.target.value)} className={selectClass}>
                <option value="">Tous statuts</option>
                {STATUTS_FACTURE.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {filtresActifs && (
                <button
                  onClick={resetFiltres}
                  className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-stone-200"
                >
                  Réinitialiser
                </button>
              )}
            </div>
          </div>

          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : factures.length === 0 ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/60">Aucune facture pour ces filtres.</p>
          ) : (
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Fournisseur", "Catégorie", "Bien", "Période", "Échéance", "Montant", "Statut", "Actions"].map((h) => (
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
                {factures.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelected(f)}
                    className="cursor-pointer border-t border-stone-200 transition-colors hover:bg-stone-50"
                  >
                    <td className="px-8 py-4 text-sm font-medium">{f.fournisseur}</td>
                    <td className="px-8 py-4">
                      <span className="rounded-full bg-brass-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-brass-600">
                        {f.categorie}
                      </span>
                    </td>
                    <td className="px-8 py-4 text-sm">
                      {f.bien_nom}
                      {f.chambre_numero ? ` — Ch. ${f.chambre_numero}` : ""}
                    </td>
                    <td className="px-8 py-4 text-sm capitalize text-ink-700/70">
                      {new Date(f.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">{fmtDate(f.date_echeance)}</td>
                    <td className="px-8 py-4 text-sm font-medium">{fmt(f.montant)}</td>
                    <td className="px-8 py-4">
                      <StatutFactureBadge statut={f.statut} />
                    </td>
                    <td className="px-8 py-4" onClick={(e) => e.stopPropagation()}>
                      <div className="flex gap-2">
                        <button
                          onClick={() => setSelected(f)}
                          title="Voir"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setDeleting(f)}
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
        <NouvelleFactureModal
          biens={biens}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            setFlash("Facture ajoutée.");
            refreshAll();
          }}
        />
      )}

      {selected && (
        <FactureDetailModal
          facture={selected}
          biens={biens}
          onClose={() => setSelected(null)}
          onChanged={(maj) => {
            setSelected(maj);
            refreshAll();
          }}
          onArchiveToggled={() => {
            setSelected(null);
            setFlash(selected.archive_le ? "Facture restaurée." : "Facture archivée.");
            refreshAll();
          }}
          onRequestDelete={(f) => setDeleting(f)}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          itemName={`la facture « ${deleting.fournisseur} — ${fmt(deleting.montant)} »`}
          loading={deleteLoading}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "brass",
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  tone?: "brass" | "sage" | "ink" | "brick";
}) {
  const toneStyles = {
    brass: "bg-brass-500 text-white",
    sage: "bg-sage-500 text-white",
    ink: "bg-ink-900 text-white",
    brick: "bg-brick-500 text-white",
  }[tone];

  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm transition-transform hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-serif text-xl font-semibold">{value}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function NouvelleFactureModal({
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
  const [fournisseur, setFournisseur] = useState("");
  const [categorie, setCategorie] = useState(CATEGORIES_FACTURE[0]);
  const [periode, setPeriode] = useState(new Date().toISOString().slice(0, 7));
  const [dateFacture, setDateFacture] = useState("");
  const [dateEcheance, setDateEcheance] = useState("");
  const [montantHt, setMontantHt] = useState("");
  const [montantTva, setMontantTva] = useState("");
  const [montant, setMontant] = useState("");
  const [description, setDescription] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [frequence, setFrequence] = useState<FrequenceRecurrence>("Mensuelle");
  const [dateProchaineEcheance, setDateProchaineEcheance] = useState("");
  const [file, setFile] = useState<File | null>(null);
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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const facture = await api.post<{ id: number }>("/factures", {
        bien_id: Number(bienId),
        chambre_id: chambreId ? Number(chambreId) : null,
        fournisseur,
        categorie,
        periode: `${periode}-01`,
        date_facture: dateFacture || null,
        date_echeance: dateEcheance,
        montant_ht: montantHt ? Number(montantHt) : null,
        montant_tva: montantTva ? Number(montantTva) : null,
        montant: Number(montant),
        description: description || null,
        is_recurring: isRecurring,
        frequence: isRecurring ? frequence : null,
        date_prochaine_echeance: isRecurring && dateProchaineEcheance ? dateProchaineEcheance : null,
      });

      if (file) {
        try {
          const formData = new FormData();
          formData.append("type_document", "Facture");
          formData.append("fichier", file);
          await api.postForm(`/factures/${facture.id}/documents`, formData);
        } catch {
          // La facture est créée même si l'envoi du justificatif échoue —
          // le propriétaire pourra le rajouter depuis le détail de la facture.
        }
      }
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'ajout de la facture.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Ajouter une facture" onClose={onClose} maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className={labelClass}>Fournisseur</span>
            <input required value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} className={inputClass} placeholder="EDF, Orange..." />
          </label>
          <label className="block">
            <span className={labelClass}>Catégorie</span>
            <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={inputClass}>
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
            <span className={labelClass}>Bien</span>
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
            <span className={labelClass}>Chambre (optionnel)</span>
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

        <div className="grid grid-cols-3 gap-4">
          <label className="block">
            <span className={labelClass}>Période</span>
            <input required type="month" value={periode} onChange={(e) => setPeriode(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Date de facture</span>
            <input type="date" value={dateFacture} onChange={(e) => setDateFacture(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Date d&apos;échéance</span>
            <input required type="date" value={dateEcheance} onChange={(e) => setDateEcheance(e.target.value)} className={inputClass} />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <label className="block">
            <span className={labelClass}>Montant HT (optionnel)</span>
            <input type="number" min="0" step="0.01" value={montantHt} onChange={(e) => setMontantHt(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>TVA (optionnel)</span>
            <input type="number" min="0" step="0.01" value={montantTva} onChange={(e) => setMontantTva(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className={labelClass}>Montant TTC</span>
            <input required type="number" min="0" step="0.01" value={montant} onChange={(e) => setMontant(e.target.value)} className={inputClass} />
          </label>
        </div>

        <label className="block">
          <span className={labelClass}>Description (optionnel)</span>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </label>

        <div className="rounded-lg bg-stone-50 p-4">
          <label className="flex items-center gap-2.5 text-sm font-medium text-ink-900">
            <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} className="h-4 w-4 rounded border-stone-300" />
            Facture récurrente
          </label>
          {isRecurring && (
            <div className="mt-3 grid grid-cols-2 gap-4">
              <label className="block">
                <span className={labelClass}>Fréquence</span>
                <select value={frequence} onChange={(e) => setFrequence(e.target.value as FrequenceRecurrence)} className={inputClass}>
                  {FREQUENCES_RECURRENCE.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={labelClass}>Prochaine échéance (optionnel)</span>
                <input type="date" value={dateProchaineEcheance} onChange={(e) => setDateProchaineEcheance(e.target.value)} className={inputClass} />
              </label>
            </div>
          )}
        </div>

        <label className="block">
          <span className={labelClass}>Justificatif (optionnel)</span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
          />
          {file && (
            <p className="mt-1 text-xs text-ink-700/50">
              {file.name} — {(file.size / 1024).toFixed(0)} Ko
            </p>
          )}
        </label>

        <div className="mt-2 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200">
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading || !bienId || !fournisseur || !dateEcheance || !montant}
            className="rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            {loading ? "Enregistrement..." : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

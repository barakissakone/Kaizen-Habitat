"use client";

import { useEffect, useMemo, useState } from "react";
import { Archive, RotateCcw, Trash2, Eye, X, MapPin, User as UserIcon, ReceiptEuro } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import ArchiveLocataireDetailModal from "@/components/proprietaire/ArchiveLocataireDetailModal";
import FactureDetailModal from "@/components/proprietaire/FactureDetailModal";
import StatutFactureBadge from "@/components/proprietaire/StatutFactureBadge";
import IncidentDetailModal from "@/components/proprietaire/IncidentDetailModal";
import StatutIncidentBadge from "@/components/proprietaire/StatutIncidentBadge";
import PrioriteIncidentBadge from "@/components/proprietaire/PrioriteIncidentBadge";
import type { Bien as BienPourFacture, FactureItem, IncidentItem } from "@/components/proprietaire/types";

type TypeBien = "Maison" | "Appartement" | "Immeuble" | "Résidence" | "Logement individuel";

interface Bien {
  id: number;
  nom: string;
  type_bien: TypeBien;
  adresse: string | null;
  ville: string | null;
  archive_le: string | null;
  nb_chambres: number;
  nb_chambres_libres: number;
}

interface LocataireArchive {
  id: number;
  nom: string;
  prenom: string;
  archive_le: string;
}

type Onglet = "biens" | "locataires" | "factures" | "incidents";

function fmtMontant(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function ArchivesPage() {
  const [onglet, setOnglet] = useState<Onglet>("biens");

  const [biens, setBiens] = useState<Bien[]>([]);
  const [loadingBiens, setLoadingBiens] = useState(true);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [deletingBien, setDeletingBien] = useState<Bien | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const [locataires, setLocataires] = useState<LocataireArchive[]>([]);
  const [loadingLocataires, setLoadingLocataires] = useState(true);
  const [voirLocataire, setVoirLocataire] = useState<LocataireArchive | null>(null);

  const [factures, setFactures] = useState<FactureItem[]>([]);
  const [loadingFactures, setLoadingFactures] = useState(true);
  const [biensPourFacture, setBiensPourFacture] = useState<BienPourFacture[]>([]);
  const [anneeFiltre, setAnneeFiltre] = useState("");
  const [moisFiltre, setMoisFiltre] = useState("");
  const [restoringFactureId, setRestoringFactureId] = useState<number | null>(null);
  const [selectedFacture, setSelectedFacture] = useState<FactureItem | null>(null);
  const [deletingFacture, setDeletingFacture] = useState<FactureItem | null>(null);
  const [deleteFactureLoading, setDeleteFactureLoading] = useState(false);

  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loadingIncidents, setLoadingIncidents] = useState(true);
  const [anneeFiltreIncidents, setAnneeFiltreIncidents] = useState("");
  const [moisFiltreIncidents, setMoisFiltreIncidents] = useState("");
  const [restoringIncidentId, setRestoringIncidentId] = useState<number | null>(null);
  const [voirIncidentId, setVoirIncidentId] = useState<number | null>(null);

  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  useEffect(() => {
    loadBiens();
    loadLocataires();
    api.get<BienPourFacture[]>("/biens").then(setBiensPourFacture).catch(() => {});
  }, []);

  useEffect(() => {
    loadFactures();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anneeFiltre, moisFiltre]);

  useEffect(() => {
    loadIncidents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anneeFiltreIncidents, moisFiltreIncidents]);

  async function loadBiens() {
    setLoadingBiens(true);
    setError("");
    try {
      setBiens(await api.get<Bien[]>("/biens/archives"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les archives.");
    } finally {
      setLoadingBiens(false);
    }
  }

  async function loadLocataires() {
    setLoadingLocataires(true);
    try {
      setLocataires(await api.get<LocataireArchive[]>("/proprietaires/moi/locataires/archives"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les locataires archivés.");
    } finally {
      setLoadingLocataires(false);
    }
  }

  async function restore(bien: Bien) {
    setRestoringId(bien.id);
    try {
      await api.post(`/biens/${bien.id}/restaurer`);
      setFlash(`« ${bien.nom} » a été désarchivé.`);
      await loadBiens();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du désarchivage.");
    } finally {
      setRestoringId(null);
    }
  }

  async function loadFactures() {
    setLoadingFactures(true);
    try {
      const params = new URLSearchParams();
      if (anneeFiltre) params.set("annee", anneeFiltre);
      if (moisFiltre) params.set("mois", moisFiltre);
      setFactures(await api.get<FactureItem[]>(`/factures/archives?${params.toString()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les factures archivées.");
    } finally {
      setLoadingFactures(false);
    }
  }

  async function restoreFacture(facture: FactureItem) {
    setRestoringFactureId(facture.id);
    try {
      await api.post(`/factures/${facture.id}/restaurer`);
      setFlash(`Facture « ${facture.fournisseur} » restaurée.`);
      await loadFactures();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la restauration.");
    } finally {
      setRestoringFactureId(null);
    }
  }

  async function confirmDeleteFacture() {
    if (!deletingFacture) return;
    setDeleteFactureLoading(true);
    try {
      await api.delete(`/factures/${deletingFacture.id}`);
      setFlash("Facture supprimée.");
      setDeletingFacture(null);
      setSelectedFacture(null);
      await loadFactures();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
      setDeletingFacture(null);
    } finally {
      setDeleteFactureLoading(false);
    }
  }

  async function loadIncidents() {
    setLoadingIncidents(true);
    try {
      const params = new URLSearchParams();
      if (anneeFiltreIncidents) params.set("annee", anneeFiltreIncidents);
      if (moisFiltreIncidents) params.set("mois", moisFiltreIncidents);
      setIncidents(await api.get<IncidentItem[]>(`/incidents/archives?${params.toString()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les incidents archivés.");
    } finally {
      setLoadingIncidents(false);
    }
  }

  async function restoreIncident(incident: IncidentItem) {
    setRestoringIncidentId(incident.id);
    try {
      await api.post(`/incidents/${incident.id}/restaurer`);
      setFlash(`Incident « ${incident.titre} » restauré.`);
      await loadIncidents();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la restauration.");
    } finally {
      setRestoringIncidentId(null);
    }
  }

  async function confirmDeleteBien() {
    if (!deletingBien) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/biens/${deletingBien.id}`);
      setFlash(`« ${deletingBien.nom} » a été supprimé définitivement.`);
      setDeletingBien(null);
      await loadBiens();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
      setDeletingBien(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }),
    []
  );

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Archives</h1>
          <p className="text-sm text-ink-700/60">Biens et locataires archivés — l&apos;historique reste consultable</p>
        </div>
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

        <div className="mb-6 flex gap-1 rounded-lg bg-stone-100 p-1" style={{ width: "fit-content" }}>
          <button
            onClick={() => setOnglet("biens")}
            className={`rounded-md px-5 py-2 text-sm font-semibold transition-colors ${
              onglet === "biens" ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
            }`}
          >
            Biens ({biens.length})
          </button>
          <button
            onClick={() => setOnglet("locataires")}
            className={`rounded-md px-5 py-2 text-sm font-semibold transition-colors ${
              onglet === "locataires" ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
            }`}
          >
            Locataires ({locataires.length})
          </button>
          <button
            onClick={() => setOnglet("factures")}
            className={`rounded-md px-5 py-2 text-sm font-semibold transition-colors ${
              onglet === "factures" ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
            }`}
          >
            Factures ({factures.length})
          </button>
          <button
            onClick={() => setOnglet("incidents")}
            className={`rounded-md px-5 py-2 text-sm font-semibold transition-colors ${
              onglet === "incidents" ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
            }`}
          >
            Incidents ({incidents.length})
          </button>
        </div>

        {onglet === "factures" && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input
              type="number"
              value={anneeFiltre}
              onChange={(e) => setAnneeFiltre(e.target.value)}
              placeholder="Année"
              className="w-24 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
            />
            <select
              value={moisFiltre}
              onChange={(e) => setMoisFiltre(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
            >
              <option value="">Tous les mois</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2000, m - 1, 1).toLocaleDateString("fr-FR", { month: "long" })}
                </option>
              ))}
            </select>
            {(anneeFiltre || moisFiltre) && (
              <button
                onClick={() => {
                  setAnneeFiltre("");
                  setMoisFiltre("");
                }}
                className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-stone-200"
              >
                Réinitialiser
              </button>
            )}
          </div>
        )}

        {onglet === "incidents" && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input
              type="number"
              value={anneeFiltreIncidents}
              onChange={(e) => setAnneeFiltreIncidents(e.target.value)}
              placeholder="Année"
              className="w-24 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
            />
            <select
              value={moisFiltreIncidents}
              onChange={(e) => setMoisFiltreIncidents(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
            >
              <option value="">Tous les mois</option>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  {new Date(2000, m - 1, 1).toLocaleDateString("fr-FR", { month: "long" })}
                </option>
              ))}
            </select>
            {(anneeFiltreIncidents || moisFiltreIncidents) && (
              <button
                onClick={() => {
                  setAnneeFiltreIncidents("");
                  setMoisFiltreIncidents("");
                }}
                className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-stone-200"
              >
                Réinitialiser
              </button>
            )}
          </div>
        )}

        {onglet === "biens" ? (
          <div className="overflow-hidden rounded-2xl bg-white shadow-md">
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Bien", "Type", "Adresse", "Archivé le", "Actions"].map((h) => (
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
                {loadingBiens ? (
                  <tr>
                    <td colSpan={5} className="px-8 py-14 text-center text-sm text-ink-700/50">
                      Chargement des archives...
                    </td>
                  </tr>
                ) : biens.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-8 py-14 text-center text-sm text-ink-700/60">
                      Aucun bien archivé pour le moment.
                    </td>
                  </tr>
                ) : (
                  biens.map((bien) => (
                    <tr key={bien.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                      <td className="px-8 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-300 text-ink-900">
                            <Archive className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="font-medium">{bien.nom}</p>
                            <p className="text-xs text-ink-700/50">{bien.ville ?? "Ville non renseignée"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-4 text-sm">{bien.type_bien}</td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">
                        <span className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-700/40" />
                          {bien.adresse ?? "—"}
                        </span>
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">
                        {bien.archive_le ? dateFmt.format(new Date(bien.archive_le)) : "—"}
                      </td>
                      <td className="px-8 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => restore(bien)}
                            disabled={restoringId === bien.id}
                            title="Désarchiver"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600 disabled:opacity-50"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeletingBien(bien)}
                            title="Supprimer définitivement"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : onglet === "locataires" ? (
          <div className="overflow-hidden rounded-2xl bg-white shadow-md">
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Locataire", "Archivé le", "Actions"].map((h) => (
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
                {loadingLocataires ? (
                  <tr>
                    <td colSpan={3} className="px-8 py-14 text-center text-sm text-ink-700/50">
                      Chargement des archives...
                    </td>
                  </tr>
                ) : locataires.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-8 py-14 text-center text-sm text-ink-700/60">
                      Aucun locataire archivé pour le moment.
                    </td>
                  </tr>
                ) : (
                  locataires.map((l) => (
                    <tr key={l.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                      <td className="px-8 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-300 text-ink-900">
                            <UserIcon className="h-5 w-5" />
                          </div>
                          <p className="font-medium">
                            {l.prenom} {l.nom}
                          </p>
                        </div>
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">{dateFmt.format(new Date(l.archive_le))}</td>
                      <td className="px-8 py-4">
                        <button
                          onClick={() => setVoirLocataire(l)}
                          title="Voir le dossier"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : onglet === "factures" ? (
          <div className="overflow-hidden rounded-2xl bg-white shadow-md">
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Fournisseur", "Catégorie", "Bien", "Période", "Montant", "Statut", "Archivé le", "Actions"].map((h) => (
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
                {loadingFactures ? (
                  <tr>
                    <td colSpan={8} className="px-8 py-14 text-center text-sm text-ink-700/50">
                      Chargement des archives...
                    </td>
                  </tr>
                ) : factures.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-8 py-14 text-center text-sm text-ink-700/60">
                      Aucune facture archivée pour ces filtres.
                    </td>
                  </tr>
                ) : (
                  factures.map((f) => (
                    <tr key={f.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                      <td className="px-8 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-stone-300 text-ink-900">
                            <ReceiptEuro className="h-5 w-5" />
                          </div>
                          <p className="font-medium">{f.fournisseur}</p>
                        </div>
                      </td>
                      <td className="px-8 py-4">
                        <span className="rounded-full bg-brass-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-brass-600">
                          {f.categorie}
                        </span>
                      </td>
                      <td className="px-8 py-4 text-sm">{f.bien_nom}</td>
                      <td className="px-8 py-4 text-sm capitalize text-ink-700/70">
                        {new Date(f.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                      </td>
                      <td className="px-8 py-4 text-sm font-medium">{fmtMontant(f.montant)}</td>
                      <td className="px-8 py-4">
                        <StatutFactureBadge statut={f.statut} />
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">
                        {f.archive_le ? dateFmt.format(new Date(f.archive_le)) : "—"}
                      </td>
                      <td className="px-8 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setSelectedFacture(f)}
                            title="Voir"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => restoreFacture(f)}
                            disabled={restoringFactureId === f.id}
                            title="Restaurer"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600 disabled:opacity-50"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl bg-white shadow-md">
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Priorité", "Incident", "Bien", "Chambre", "Locataire", "Archivé le", "Actions"].map((h) => (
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
                {loadingIncidents ? (
                  <tr>
                    <td colSpan={7} className="px-8 py-14 text-center text-sm text-ink-700/50">
                      Chargement des archives...
                    </td>
                  </tr>
                ) : incidents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-8 py-14 text-center text-sm text-ink-700/60">
                      Aucun incident archivé pour ces filtres.
                    </td>
                  </tr>
                ) : (
                  incidents.map((i) => (
                    <tr key={i.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                      <td className="px-8 py-4">
                        <PrioriteIncidentBadge priorite={i.priorite} />
                      </td>
                      <td className="px-8 py-4">
                        <p className="font-medium">{i.titre}</p>
                        <div className="mt-1">
                          <StatutIncidentBadge statut={i.statut} />
                        </div>
                      </td>
                      <td className="px-8 py-4 text-sm">{i.bien_nom}</td>
                      <td className="px-8 py-4 text-sm">{i.chambre_numero}</td>
                      <td className="px-8 py-4 text-sm">
                        {i.locataire_prenom} {i.locataire_nom}
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">
                        {i.archive_le ? dateFmt.format(new Date(i.archive_le)) : "—"}
                      </td>
                      <td className="px-8 py-4">
                        <div className="flex gap-2">
                          <button
                            onClick={() => setVoirIncidentId(i.id)}
                            title="Voir"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => restoreIncident(i)}
                            disabled={restoringIncidentId === i.id}
                            title="Restaurer"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600 disabled:opacity-50"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {deletingBien && (
        <ConfirmDeleteModal
          itemName={deletingBien.nom}
          warning="Cette action est irréversible et définitive."
          loading={deleteLoading}
          onConfirm={confirmDeleteBien}
          onClose={() => setDeletingBien(null)}
        />
      )}

      {voirLocataire && (
        <ArchiveLocataireDetailModal
          locataireId={voirLocataire.id}
          nom={voirLocataire.nom}
          prenom={voirLocataire.prenom}
          archiveLe={voirLocataire.archive_le}
          onClose={() => setVoirLocataire(null)}
        />
      )}

      {selectedFacture && (
        <FactureDetailModal
          facture={selectedFacture}
          biens={biensPourFacture}
          onClose={() => setSelectedFacture(null)}
          onChanged={(maj) => setSelectedFacture(maj)}
          onArchiveToggled={() => {
            setSelectedFacture(null);
            setFlash("Facture restaurée.");
            loadFactures();
          }}
          onRequestDelete={(f) => setDeletingFacture(f)}
        />
      )}

      {deletingFacture && (
        <ConfirmDeleteModal
          itemName={`la facture « ${deletingFacture.fournisseur} — ${fmtMontant(deletingFacture.montant)} »`}
          warning="Cette action est irréversible et définitive."
          loading={deleteFactureLoading}
          onConfirm={confirmDeleteFacture}
          onClose={() => setDeletingFacture(null)}
        />
      )}

      {voirIncidentId !== null && (
        <IncidentDetailModal
          incidentId={voirIncidentId}
          role="proprietaire"
          onClose={() => setVoirIncidentId(null)}
          onUpdated={loadIncidents}
        />
      )}
    </div>
  );
}

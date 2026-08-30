"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Plus, Eye, X, Upload } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import StatutIncidentBadge from "@/components/proprietaire/StatutIncidentBadge";
import PrioriteIncidentBadge from "@/components/proprietaire/PrioriteIncidentBadge";
import IncidentDetailModal from "@/components/proprietaire/IncidentDetailModal";
import { CATEGORIES_INCIDENT, PRIORITES_INCIDENT } from "@/components/proprietaire/types";
import type { IncidentItem, PrioriteIncident } from "@/components/proprietaire/types";

export default function MesIncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [voirId, setVoirId] = useState<number | null>(null);
  const [signaler, setSignaler] = useState(false);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setIncidents(await api.get<IncidentItem[]>("/incidents/moi"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos signalements.");
    } finally {
      setLoading(false);
    }
  }

  function handleSignale() {
    setSignaler(false);
    setFlash("Votre signalement a bien été transmis.");
    load();
  }

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Mes signalements</h1>
          <p className="text-sm text-ink-700/60">Suivez l&apos;évolution des problèmes que vous avez signalés</p>
        </div>
        <button
          onClick={() => setSignaler(true)}
          className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600"
        >
          <Plus className="h-4 w-4" />
          Signaler un problème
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
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white p-14 text-center text-sm text-ink-700/50 shadow-sm">Chargement...</div>
        ) : incidents.length === 0 ? (
          <div className="rounded-2xl bg-white p-14 text-center shadow-sm">
            <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
            <p className="text-sm text-ink-700/60">Aucun problème signalé pour le moment.</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {incidents.map((i) => (
              <div key={i.id} className="flex items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
                <div className="min-w-0">
                  <div className="mb-1.5 flex items-center gap-2">
                    <StatutIncidentBadge statut={i.statut} />
                    <PrioriteIncidentBadge priorite={i.priorite} />
                    <span className="text-xs text-ink-700/50">{i.categorie}</span>
                  </div>
                  <p className="font-serif text-base">{i.titre}</p>
                  <p className="mt-1 text-xs text-ink-700/50">
                    Signalé le {new Date(i.date_creation).toLocaleDateString("fr-FR")}
                  </p>
                </div>
                <button
                  onClick={() => setVoirId(i.id)}
                  className="flex shrink-0 items-center gap-2 rounded-lg bg-ink-900/5 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-ink-900/10"
                >
                  <Eye className="h-4 w-4" />
                  Suivre
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {signaler && <SignalerModal onClose={() => setSignaler(false)} onSignale={handleSignale} />}

      {voirId !== null && (
        <IncidentDetailModal incidentId={voirId} role="locataire" onClose={() => setVoirId(null)} onUpdated={load} />
      )}
    </div>
  );
}

function SignalerModal({ onClose, onSignale }: { onClose: () => void; onSignale: () => void }) {
  const [categorie, setCategorie] = useState(CATEGORIES_INCIDENT[0]);
  const [priorite, setPriorite] = useState<PrioriteIncident>("Normale");
  const [titre, setTitre] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const incident = await api.post<{ id: number }>("/incidents", {
        categorie,
        priorite,
        titre,
        description: description || null,
      });
      for (const photo of photos) {
        const formData = new FormData();
        formData.append("type_document", "Photo");
        formData.append("fichier", photo);
        try {
          await api.postForm(`/incidents/${incident.id}/documents`, formData);
        } catch {
          // Le signalement reste valide même si une photo échoue à l'envoi.
        }
      }
      onSignale();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi du signalement.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink-900/50 px-4 py-16" onClick={onClose}>
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-stone-200 px-7 py-5">
          <h3 className="font-serif text-lg">Signaler un problème</h3>
          <button onClick={onClose} className="text-ink-700/50 hover:text-ink-900" aria-label="Fermer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="grid gap-4 px-7 py-6">
          {error && (
            <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
              {error}
            </div>
          )}
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Catégorie</span>
            <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={inputClass}>
              {CATEGORIES_INCIDENT.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Priorité</span>
            <select value={priorite} onChange={(e) => setPriorite(e.target.value as PrioriteIncident)} className={inputClass}>
              {PRIORITES_INCIDENT.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">Titre</span>
            <input required value={titre} onChange={(e) => setTitre(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
              Description (optionnel)
            </span>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60">
              Photo(s) (optionnel)
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => setPhotos(Array.from(e.target.files ?? []))}
              className="text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-stone-200 file:px-3 file:py-1.5 file:text-xs file:font-semibold"
            />
          </label>
          <div className="mt-2 flex justify-end gap-3">
            <button type="button" onClick={onClose} className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200">
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || !titre.trim()}
              className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
            >
              <Upload className="h-4 w-4" />
              {loading ? "Envoi..." : "Envoyer le signalement"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

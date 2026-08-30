"use client";

import { useEffect, useState } from "react";
import { Send, Image as ImageIcon, Eye, Wrench, Plus, Archive, RotateCcw, Clock } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import StatutIncidentBadge from "./StatutIncidentBadge";
import PrioriteIncidentBadge from "./PrioriteIncidentBadge";
import DocumentViewerModal from "./DocumentViewerModal";
import type { ViewerDocument } from "./DocumentViewerModal";
import { PRIORITES_INCIDENT, STATUTS_INTERVENTION, CATEGORIES_DEPENSE } from "./types";
import type { DocumentItem, IncidentDetail, InterventionItem, PrioriteIncident, StatutIncident, StatutIntervention } from "./types";

const STATUTS: StatutIncident[] = ["NOUVEAU", "PRIS_EN_CHARGE", "EN_COURS", "RESOLU"];

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR");
}

function fmtDateHeure(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-700/60";

export default function IncidentDetailModal({
  incidentId,
  role,
  onClose,
  onUpdated,
}: {
  incidentId: number;
  role: "proprietaire" | "locataire";
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [photos, setPhotos] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [enregistrement, setEnregistrement] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [nouvelleIntervention, setNouvelleIntervention] = useState(false);
  const [depensePourIntervention, setDepensePourIntervention] = useState<InterventionItem | null>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidentId]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [detail, docs] = await Promise.all([
        api.get<IncidentDetail>(`/incidents/${incidentId}`),
        api.get<DocumentItem[]>(`/incidents/${incidentId}/documents`),
      ]);
      setIncident(detail);
      setPhotos(docs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger l'incident.");
    } finally {
      setLoading(false);
    }
  }

  async function envoyerCommentaire() {
    if (!message.trim()) return;
    setEnvoi(true);
    try {
      await api.post(`/incidents/${incidentId}/commentaires`, { message: message.trim() });
      setMessage("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi.");
    } finally {
      setEnvoi(false);
    }
  }

  async function changerStatut(statut: StatutIncident) {
    setEnregistrement(true);
    try {
      await api.post(`/incidents/${incidentId}/statut`, { statut });
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du changement de statut.");
    } finally {
      setEnregistrement(false);
    }
  }

  async function changerPriorite(priorite: PrioriteIncident) {
    setEnregistrement(true);
    try {
      await api.post(`/incidents/${incidentId}/priorite`, { priorite });
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du changement de priorité.");
    } finally {
      setEnregistrement(false);
    }
  }

  async function toggleArchivage() {
    if (!incident) return;
    setEnregistrement(true);
    try {
      const action = incident.archive_le ? "restaurer" : "archiver";
      await api.post(`/incidents/${incidentId}/${action}`);
      await load();
      onUpdated?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du changement d'archivage.");
    } finally {
      setEnregistrement(false);
    }
  }

  const viewerDocuments: ViewerDocument[] = photos.map((p) => ({
    id: p.id,
    label: p.type_document ?? "Photo",
    name: p.nom_fichier,
    source: {
      kind: "remote",
      fetchUrl: `/incidents/${incidentId}/documents/${p.id}/telecharger?apercu=true`,
      downloadUrl: `/incidents/${incidentId}/documents/${p.id}/telecharger`,
      mimeType: p.mime_type,
    },
  }));

  return (
    <Modal title={incident ? incident.titre : "Incident"} onClose={onClose} maxWidth="max-w-2xl">
      {loading ? (
        <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>
      ) : !incident ? (
        <p className="py-10 text-center text-sm text-brick-600">{error || "Incident introuvable."}</p>
      ) : (
        <div className="grid gap-6">
          {error && (
            <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
              {error}
            </div>
          )}

          {incident.archive_le && (
            <div className="rounded-lg border-l-4 border-stone-300 bg-stone-100 px-4 py-2.5 text-sm text-ink-700/70">
              Incident archivé le {fmtDate(incident.archive_le)} — historique conservé, lecture recommandée.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{incident.categorie}</p>
              {role === "proprietaire" && (
                <p className="text-sm text-ink-700/70">
                  {incident.bien_nom} — Chambre {incident.chambre_numero} · {incident.locataire_prenom}{" "}
                  {incident.locataire_nom}
                </p>
              )}
              <p className="mt-0.5 text-xs text-ink-700/50">Signalé le {fmtDate(incident.date_creation)}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {role === "proprietaire" ? (
                <>
                  <select
                    value={incident.priorite}
                    disabled={enregistrement}
                    onChange={(e) => changerPriorite(e.target.value as PrioriteIncident)}
                    className="rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
                  >
                    {PRIORITES_INCIDENT.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                  <select
                    value={incident.statut}
                    disabled={enregistrement}
                    onChange={(e) => changerStatut(e.target.value as StatutIncident)}
                    className="rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
                  >
                    {STATUTS.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <PrioriteIncidentBadge priorite={incident.priorite} />
                  <StatutIncidentBadge statut={incident.statut} />
                </>
              )}
            </div>
          </div>

          {incident.description && <p className="text-sm text-ink-700/80">{incident.description}</p>}

          {photos.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 font-serif text-base">
                <ImageIcon className="h-4 w-4 text-brass-600" /> Photos ({photos.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                {photos.map((p, i) => (
                  <button
                    key={p.id}
                    onClick={() => setViewerIndex(i)}
                    className="flex h-16 w-16 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-ink-700/50 hover:border-brass-500"
                    title={p.nom_fichier}
                  >
                    <Eye className="h-5 w-5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 font-serif text-base">
                <Wrench className="h-4 w-4 text-brass-600" /> Interventions ({incident.interventions.length})
              </h3>
              {role === "proprietaire" && (
                <button
                  onClick={() => setNouvelleIntervention(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-stone-100 px-3 py-1.5 text-xs font-semibold text-ink-900 hover:bg-stone-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Programmer une intervention
                </button>
              )}
            </div>
            {incident.interventions.length === 0 ? (
              <p className="text-sm text-ink-700/50">Aucune intervention programmée.</p>
            ) : role === "proprietaire" ? (
              <div className="grid gap-2">
                {incident.interventions.map((iv) => (
                  <InterventionRow
                    key={iv.id}
                    intervention={iv}
                    onChanged={load}
                    onAjouterDepense={() => setDepensePourIntervention(iv)}
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-2">
                {incident.interventions.map((iv) => (
                  <div key={iv.id} className="rounded-lg border border-stone-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold">{iv.prestataire}</p>
                        {iv.date_prevue && (
                          <p className="text-xs text-ink-700/50">Prévue le {new Date(iv.date_prevue).toLocaleDateString("fr-FR")}</p>
                        )}
                        {iv.description && <p className="mt-1 text-sm text-ink-700/70">{iv.description}</p>}
                      </div>
                      <span className="rounded-full bg-stone-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-700">
                        {iv.statut}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {incident.evenements.length > 0 && (
            <div>
              <h3 className="mb-2 flex items-center gap-1.5 font-serif text-base">
                <Clock className="h-4 w-4 text-brass-600" /> Historique
              </h3>
              <div className="grid gap-2 border-l-2 border-stone-200 pl-4">
                {incident.evenements.map((e) => (
                  <div key={e.id}>
                    <p className="text-xs text-ink-700/50">{fmtDateHeure(e.date_creation)}</p>
                    <p className="text-sm">{e.libelle}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-2 font-serif text-base">Échanges</h3>
            <div className="grid gap-2">
              {incident.commentaires.length === 0 ? (
                <p className="text-sm text-ink-700/50">Aucun échange pour le moment.</p>
              ) : (
                incident.commentaires.map((c) => (
                  <div key={c.id} className="rounded-lg bg-stone-50 p-3">
                    <div className="mb-1 flex items-center justify-between text-xs text-ink-700/50">
                      <span className="font-semibold text-ink-900">
                        {c.auteur_nom} · {c.auteur_role === "proprietaire" ? "Propriétaire" : "Locataire"}
                      </span>
                      <span>{fmtDateHeure(c.date_creation)}</span>
                    </div>
                    <p className="text-sm">{c.message}</p>
                  </div>
                ))
              )}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && envoyerCommentaire()}
                placeholder="Ajouter un message..."
                className="flex-1 rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
              />
              <button
                onClick={envoyerCommentaire}
                disabled={envoi || !message.trim()}
                className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </div>

          {role === "proprietaire" && incident.statut === "RESOLU" && (
            <div className="flex justify-end border-t border-stone-200 pt-4">
              <button
                onClick={toggleArchivage}
                disabled={enregistrement}
                className="flex items-center gap-2 rounded-lg bg-stone-100 px-4 py-2 text-sm font-semibold text-ink-900 hover:bg-stone-200 disabled:opacity-60"
              >
                {incident.archive_le ? <RotateCcw className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                {incident.archive_le ? "Restaurer" : "Archiver"}
              </button>
            </div>
          )}
        </div>
      )}

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}

      {nouvelleIntervention && incident && (
        <NouvelleInterventionModal
          incidentId={incident.id}
          onClose={() => setNouvelleIntervention(false)}
          onCreated={() => {
            setNouvelleIntervention(false);
            load();
            onUpdated?.();
          }}
        />
      )}

      {depensePourIntervention && incident && (
        <AjouterDepenseModal
          incidentId={incident.id}
          incidentTitre={incident.titre}
          bienId={incident.bien_id}
          chambreId={incident.chambre_id}
          intervention={depensePourIntervention}
          onClose={() => setDepensePourIntervention(null)}
          onCreated={() => {
            setDepensePourIntervention(null);
            load();
          }}
        />
      )}
    </Modal>
  );
}

function InterventionRow({
  intervention,
  onChanged,
  onAjouterDepense,
}: {
  intervention: InterventionItem;
  onChanged: () => void;
  onAjouterDepense: () => void;
}) {
  const [saving, setSaving] = useState(false);

  async function changerStatutIntervention(statut: StatutIntervention) {
    setSaving(true);
    try {
      await api.patch(`/interventions/${intervention.id}`, { statut });
      onChanged();
    } catch {
      // erreur affichée au niveau du parent au prochain rechargement
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-stone-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{intervention.prestataire}</p>
          {intervention.date_prevue && (
            <p className="text-xs text-ink-700/50">Prévue le {fmtDate(intervention.date_prevue)}</p>
          )}
          {intervention.description && <p className="mt-1 text-sm text-ink-700/70">{intervention.description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={intervention.statut}
            disabled={saving}
            onChange={(e) => changerStatutIntervention(e.target.value as StatutIntervention)}
            className="rounded-lg border border-stone-200 px-2 py-1.5 text-xs outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
          >
            {STATUTS_INTERVENTION.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            onClick={onAjouterDepense}
            className="rounded-lg bg-brass-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brass-600"
          >
            + Dépense
          </button>
        </div>
      </div>
      {intervention.nb_depenses > 0 && (
        <p className="mt-2 text-xs text-ink-700/50">
          {intervention.nb_depenses} dépense{intervention.nb_depenses > 1 ? "s" : ""} liée
          {intervention.nb_depenses > 1 ? "s" : ""}.
        </p>
      )}
    </div>
  );
}

function NouvelleInterventionModal({
  incidentId,
  onClose,
  onCreated,
}: {
  incidentId: number;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [prestataire, setPrestataire] = useState("");
  const [datePrevue, setDatePrevue] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.post(`/incidents/${incidentId}/interventions`, {
        prestataire,
        date_prevue: datePrevue || null,
        description: description || null,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la création de l'intervention.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title="Programmer une intervention" onClose={onClose}>
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}
        <label className="block">
          <span className={labelClass}>Prestataire</span>
          <input required value={prestataire} onChange={(e) => setPrestataire(e.target.value)} className={inputClass} placeholder="Plombier Martin" />
        </label>
        <label className="block">
          <span className={labelClass}>Date prévue (optionnel)</span>
          <input type="date" value={datePrevue} onChange={(e) => setDatePrevue(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Description (optionnel)</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </label>
        <div className="mt-2 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200">
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading || !prestataire.trim()}
            className="rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            {loading ? "Enregistrement..." : "Programmer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AjouterDepenseModal({
  incidentId,
  incidentTitre,
  bienId,
  chambreId,
  intervention,
  onClose,
  onCreated,
}: {
  incidentId: number;
  incidentTitre: string;
  bienId: number;
  chambreId: number;
  intervention: InterventionItem;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [categorie, setCategorie] = useState(CATEGORIES_DEPENSE[0]);
  const [montant, setMontant] = useState("");
  const [dateDepense, setDateDepense] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState(`${intervention.prestataire} — ${incidentTitre}`);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.post("/depenses", {
        bien_id: bienId,
        chambre_id: chambreId,
        categorie,
        montant: Number(montant),
        date_depense: dateDepense,
        description: description || null,
        incident_id: incidentId,
        intervention_id: intervention.id,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'ajout de la dépense.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal title={`Dépense — ${intervention.prestataire}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}
        <div className="grid grid-cols-2 gap-4">
          <label className="block">
            <span className={labelClass}>Catégorie</span>
            <select value={categorie} onChange={(e) => setCategorie(e.target.value)} className={inputClass}>
              {CATEGORIES_DEPENSE.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelClass}>Montant (€)</span>
            <input required type="number" min="0" step="0.01" value={montant} onChange={(e) => setMontant(e.target.value)} className={inputClass} />
          </label>
        </div>
        <label className="block">
          <span className={labelClass}>Date</span>
          <input required type="date" value={dateDepense} onChange={(e) => setDateDepense(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Description</span>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </label>
        <div className="mt-2 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="rounded-lg bg-stone-100 px-5 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-200">
            Annuler
          </button>
          <button
            type="submit"
            disabled={loading || !montant}
            className="rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            {loading ? "Enregistrement..." : "Ajouter la dépense"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

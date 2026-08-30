"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Search, Sparkles, Clock, CheckCircle2, Eye, MessageSquare, Image as ImageIcon } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import StatutIncidentBadge from "@/components/proprietaire/StatutIncidentBadge";
import PrioriteIncidentBadge from "@/components/proprietaire/PrioriteIncidentBadge";
import IncidentDetailModal from "@/components/proprietaire/IncidentDetailModal";
import { CATEGORIES_INCIDENT, PRIORITES_INCIDENT } from "@/components/proprietaire/types";
import type { Bien, IncidentItem, PrioriteIncident, StatutIncident } from "@/components/proprietaire/types";

const STATUTS: { value: StatutIncident | ""; label: string }[] = [
  { value: "", label: "Tous statuts" },
  { value: "NOUVEAU", label: "Nouveaux" },
  { value: "PRIS_EN_CHARGE", label: "Pris en charge" },
  { value: "EN_COURS", label: "En cours" },
  { value: "RESOLU", label: "Résolus" },
];

const selectClass =
  "rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";
const inputClass =
  "w-full rounded-lg border border-stone-200 px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [biens, setBiens] = useState<Bien[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [voirId, setVoirId] = useState<number | null>(null);

  const [recherche, setRecherche] = useState("");
  const [statutFiltre, setStatutFiltre] = useState<StatutIncident | "">("");
  const [prioriteFiltre, setPrioriteFiltre] = useState<PrioriteIncident | "">("");
  const [bienFiltre, setBienFiltre] = useState("");
  const [categorieFiltre, setCategorieFiltre] = useState("");

  useEffect(() => {
    api.get<Bien[]>("/biens").then(setBiens).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recherche, statutFiltre, prioriteFiltre, bienFiltre]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (recherche) params.set("recherche", recherche);
      if (statutFiltre) params.set("statut", statutFiltre);
      if (prioriteFiltre) params.set("priorite", prioriteFiltre);
      if (bienFiltre) params.set("bien_id", bienFiltre);
      setIncidents(await api.get<IncidentItem[]>(`/incidents?${params.toString()}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les incidents.");
    } finally {
      setLoading(false);
    }
  }

  const filtres = useMemo(
    () => (categorieFiltre ? incidents.filter((i) => i.categorie === categorieFiltre) : incidents),
    [incidents, categorieFiltre]
  );

  const stats = useMemo(
    () => ({
      nouveaux: incidents.filter((i) => i.statut === "NOUVEAU").length,
      enCours: incidents.filter((i) => i.statut === "EN_COURS" || i.statut === "PRIS_EN_CHARGE").length,
      urgents: incidents.filter((i) => i.priorite === "Urgente" && i.statut !== "RESOLU").length,
      resolus: incidents.filter((i) => i.statut === "RESOLU").length,
    }),
    [incidents]
  );

  const filtresActifs = Boolean(recherche || statutFiltre || prioriteFiltre || bienFiltre || categorieFiltre);

  function resetFiltres() {
    setRecherche("");
    setStatutFiltre("");
    setPrioriteFiltre("");
    setBienFiltre("");
    setCategorieFiltre("");
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Incidents</h1>
        <p className="text-sm text-ink-700/60">Problèmes signalés par vos locataires</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
          <StatCard icon={Sparkles} label="Nouveaux" value={stats.nouveaux} tone="brass" />
          <StatCard icon={Clock} label="En cours" value={stats.enCours} tone="ink" />
          <StatCard icon={AlertTriangle} label="Urgents" value={stats.urgents} tone="brick" />
          <StatCard icon={CheckCircle2} label="Résolus" value={stats.resolus} tone="sage" />
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-700/40" />
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher un titre..."
              className={`${inputClass} w-52 pl-8`}
            />
          </div>
          <select value={statutFiltre} onChange={(e) => setStatutFiltre(e.target.value as StatutIncident | "")} className={selectClass}>
            {STATUTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <select value={prioriteFiltre} onChange={(e) => setPrioriteFiltre(e.target.value as PrioriteIncident | "")} className={selectClass}>
            <option value="">Toutes priorités</option>
            {PRIORITES_INCIDENT.map((p) => (
              <option key={p} value={p}>
                {p}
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
            {CATEGORIES_INCIDENT.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {filtresActifs && (
            <button onClick={resetFiltres} className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-semibold text-ink-700 hover:bg-stone-200">
              Réinitialiser
            </button>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : filtres.length === 0 ? (
            <div className="px-8 py-14 text-center">
              <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
              <p className="text-sm text-ink-700/60">Aucun incident pour ces filtres.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Priorité", "Incident", "Bien", "Chambre", "Locataire", "Date", "Statut", "Actions"].map((h) => (
                    <th key={h} className="px-6 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtres.map((i) => (
                  <tr key={i.id} onClick={() => setVoirId(i.id)} className="cursor-pointer border-t border-stone-200 transition-colors hover:bg-stone-50">
                    <td className="px-6 py-4">
                      <PrioriteIncidentBadge priorite={i.priorite} />
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-medium">{i.titre}</p>
                      <div className="mt-1 flex items-center gap-3 text-xs text-ink-700/50">
                        <span>{i.categorie}</span>
                        {i.nb_commentaires > 0 && (
                          <span className="flex items-center gap-1">
                            <MessageSquare className="h-3 w-3" /> {i.nb_commentaires}
                          </span>
                        )}
                        {i.nb_photos > 0 && (
                          <span className="flex items-center gap-1">
                            <ImageIcon className="h-3 w-3" /> {i.nb_photos}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm">{i.bien_nom}</td>
                    <td className="px-6 py-4 text-sm">{i.chambre_numero}</td>
                    <td className="px-6 py-4 text-sm">
                      {i.locataire_prenom} {i.locataire_nom}
                    </td>
                    <td className="px-6 py-4 text-sm text-ink-700/70">{new Date(i.date_creation).toLocaleDateString("fr-FR")}</td>
                    <td className="px-6 py-4">
                      <StatutIncidentBadge statut={i.statut} />
                    </td>
                    <td className="px-6 py-4" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => setVoirId(i.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {voirId !== null && (
        <IncidentDetailModal incidentId={voirId} role="proprietaire" onClose={() => setVoirId(null)} onUpdated={load} />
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
  icon: typeof AlertTriangle;
  label: string;
  value: number;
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
          <p className="font-serif text-2xl font-semibold">{value}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

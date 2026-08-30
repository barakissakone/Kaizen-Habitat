"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import DocumentsSection from "./DocumentsSection";
import StatutEcheanceBadge from "./StatutEcheanceBadge";
import StatutEnvoiBadge from "./StatutEnvoiBadge";
import StatutIncidentBadge from "./StatutIncidentBadge";
import type { EcheanceLoyer, Recu, Contrat, IncidentItem } from "./types";

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

type Onglet = "loyers" | "recus" | "contrats" | "documents" | "incidents";

export default function ArchiveLocataireDetailModal({
  locataireId,
  nom,
  prenom,
  archiveLe,
  onClose,
}: {
  locataireId: number;
  nom: string;
  prenom: string;
  archiveLe: string;
  onClose: () => void;
}) {
  const [onglet, setOnglet] = useState<Onglet>("loyers");

  return (
    <Modal title={`${prenom} ${nom} — dossier archivé`} onClose={onClose} maxWidth="max-w-2xl">
      <p className="mb-4 text-sm text-ink-700/60">
        Archivé le {new Date(archiveLe).toLocaleDateString("fr-FR")} — historique conservé, lecture seule.
      </p>

      <div className="mb-6 flex gap-1 rounded-lg bg-stone-100 p-1">
        {(
          [
            ["loyers", "Loyers"],
            ["recus", "Reçus"],
            ["contrats", "Contrats"],
            ["documents", "Documents"],
            ["incidents", "Incidents"],
          ] as [Onglet, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setOnglet(key)}
            className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
              onglet === key ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {onglet === "loyers" && <OngletLoyersArchive locataireId={locataireId} />}
      {onglet === "recus" && <OngletRecusArchive locataireId={locataireId} />}
      {onglet === "contrats" && <OngletContratsArchive locataireId={locataireId} />}
      {onglet === "documents" && <DocumentsSection locataireId={locataireId} />}
      {onglet === "incidents" && <OngletIncidentsArchive locataireId={locataireId} />}
    </Modal>
  );
}

function OngletLoyersArchive({ locataireId }: { locataireId: number }) {
  const [echeances, setEcheances] = useState<EcheanceLoyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<EcheanceLoyer[]>(`/proprietaires/moi/locataires/${locataireId}/loyers`)
      .then(setEcheances)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les loyers."))
      .finally(() => setLoading(false));
  }, [locataireId]);

  if (loading) return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  if (error) return <p className="py-10 text-center text-sm text-brick-600">{error}</p>;
  if (echeances.length === 0) return <p className="py-10 text-center text-sm text-ink-700/60">Aucune échéance.</p>;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {echeances.map((e) => (
        <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm capitalize">
            {new Date(e.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
          </span>
          <span className="text-sm text-ink-700/60">
            {fmt(e.montant_paye)} / {fmt(e.montant_attendu)}
          </span>
          <StatutEcheanceBadge statut={e.statut} payeALavance={e.paye_a_lavance} />
        </div>
      ))}
    </div>
  );
}

function OngletRecusArchive({ locataireId }: { locataireId: number }) {
  const [recus, setRecus] = useState<Recu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<Recu[]>(`/recus/locataires/${locataireId}`)
      .then(setRecus)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les reçus."))
      .finally(() => setLoading(false));
  }, [locataireId]);

  if (loading) return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  if (error) return <p className="py-10 text-center text-sm text-brick-600">{error}</p>;
  if (recus.length === 0) return <p className="py-10 text-center text-sm text-ink-700/60">Aucun reçu.</p>;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {recus.map((r) => (
        <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="font-mono text-xs text-ink-700/50">{r.numero_unique}</span>
          <span className="text-sm capitalize">
            {new Date(r.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
          </span>
          <span className="text-sm font-medium">{fmt(r.montant_paye)}</span>
          <StatutEnvoiBadge statut={r.statut_envoi} />
          <button
            onClick={() => api.download(`/recus/${r.id}/telecharger`, `${r.numero_unique}.pdf`)}
            className="text-xs font-semibold text-brass-600 hover:text-brass-700"
          >
            Télécharger
          </button>
        </div>
      ))}
    </div>
  );
}

function OngletContratsArchive({ locataireId }: { locataireId: number }) {
  const [contrats, setContrats] = useState<Contrat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<Contrat[]>(`/contrats?locataire_id=${locataireId}`)
      .then(setContrats)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les contrats."))
      .finally(() => setLoading(false));
  }, [locataireId]);

  if (loading) return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  if (error) return <p className="py-10 text-center text-sm text-brick-600">{error}</p>;
  if (contrats.length === 0) return <p className="py-10 text-center text-sm text-ink-700/60">Aucun contrat.</p>;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {contrats.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm">Débuté le {new Date(c.date_debut).toLocaleDateString("fr-FR")}</span>
          <span className="text-sm text-ink-700/60">{c.statut}</span>
          {c.chemin_pdf && (
            <button
              onClick={() => api.download(`/contrats/${c.id}/telecharger`, `contrat-${c.id}.pdf`)}
              className="text-xs font-semibold text-brass-600 hover:text-brass-700"
            >
              Télécharger
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function OngletIncidentsArchive({ locataireId }: { locataireId: number }) {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<IncidentItem[]>(`/incidents?locataire_id=${locataireId}`)
      .then(setIncidents)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les incidents."))
      .finally(() => setLoading(false));
  }, [locataireId]);

  if (loading) return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  if (error) return <p className="py-10 text-center text-sm text-brick-600">{error}</p>;
  if (incidents.length === 0) return <p className="py-10 text-center text-sm text-ink-700/60">Aucun incident.</p>;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {incidents.map((i) => (
        <div key={i.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm font-medium">{i.titre}</span>
          <StatutIncidentBadge statut={i.statut} />
        </div>
      ))}
    </div>
  );
}

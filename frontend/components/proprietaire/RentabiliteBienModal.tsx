"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import StatutEcheanceBadge from "./StatutEcheanceBadge";
import StatutFactureBadge from "./StatutFactureBadge";
import StatutIncidentBadge from "./StatutIncidentBadge";
import type { DepenseItem, EcheanceLoyer, FactureItem, IncidentItem, RentabiliteBien } from "./types";

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

type Onglet = "loyers" | "charges" | "depenses" | "incidents";

export default function RentabiliteBienModal({
  rentabilite,
  annee,
  mois,
  onClose,
}: {
  rentabilite: RentabiliteBien;
  annee: number;
  mois: number;
  onClose: () => void;
}) {
  const [onglet, setOnglet] = useState<Onglet>("loyers");

  return (
    <Modal title={rentabilite.bien_nom} onClose={onClose} maxWidth="max-w-3xl">
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Indicateur label="Revenus encaissés" value={fmt(rentabilite.revenus_encaisses)} />
        <Indicateur label="Charges" value={fmt(rentabilite.charges)} tone="brick" />
        <Indicateur label="Dépenses" value={fmt(rentabilite.depenses)} tone="brick" />
        <Indicateur
          label="Revenu net estimé"
          value={fmt(rentabilite.revenu_net)}
          tone={Number(rentabilite.revenu_net) >= 0 ? "sage" : "brick"}
        />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 text-center text-xs text-ink-700/60">
        <p>
          {rentabilite.nb_chambres_occupees} / {rentabilite.nb_chambres_occupees + rentabilite.nb_chambres_libres} chambres —{" "}
          <strong className="text-ink-900">{rentabilite.taux_occupation}%</strong> occupées
          {rentabilite.nb_chambres_indisponibles > 0 && ` (${rentabilite.nb_chambres_indisponibles} indisponible(s) exclue(s))`}
        </p>
        <p>
          Encaissement : <strong className="text-ink-900">{rentabilite.taux_encaissement}%</strong>
        </p>
        <p>
          Restant à encaisser : <strong className="text-ink-900">{fmt(rentabilite.loyers_restants)}</strong>
        </p>
        <p>
          Retards : <strong className="text-ink-900">{rentabilite.nb_loyers_en_retard}</strong> (
          {fmt(rentabilite.montant_en_retard)})
        </p>
      </div>
      <p className="mb-6 text-center text-xs text-ink-700/50">
        Performance nette (net ÷ revenus attendus) : <strong className="text-ink-900">{rentabilite.performance_nette}%</strong>
      </p>

      <div className="mb-6 flex gap-1 rounded-lg bg-stone-100 p-1">
        {(
          [
            ["loyers", "Loyers"],
            ["charges", "Charges & factures"],
            ["depenses", "Dépenses"],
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

      {onglet === "loyers" && <OngletLoyers bienId={rentabilite.bien_id} annee={annee} mois={mois} />}
      {onglet === "charges" && <OngletCharges bienId={rentabilite.bien_id} annee={annee} mois={mois} />}
      {onglet === "depenses" && <OngletDepenses bienId={rentabilite.bien_id} annee={annee} mois={mois} />}
      {onglet === "incidents" && <OngletIncidents bienId={rentabilite.bien_id} />}
    </Modal>
  );
}

function Indicateur({
  label,
  value,
  tone = "ink",
}: {
  label: string;
  value: string;
  tone?: "ink" | "sage" | "brick";
}) {
  const toneClass = { ink: "text-ink-900", sage: "text-sage-600", brick: "text-brick-600" }[tone];
  return (
    <div className="rounded-xl bg-stone-50 p-3 text-center">
      <p className={`font-serif text-lg font-semibold ${toneClass}`}>{value}</p>
      <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</p>
    </div>
  );
}

/** Fonction simple (pas un composant) : un élément JSX est toujours "truthy",
 * donc un composant <EtatChargement/> appelé via `if (etat) return etat`
 * s'exécuterait systématiquement, y compris quand il n'y a rien à afficher
 * (il retournerait alors son propre `null` interne au lieu de laisser la
 * liste réelle s'afficher plus bas). */
function etatChargement(loading: boolean, vide: boolean, error: string): React.ReactNode | null {
  if (loading) return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  if (error) return <p className="py-10 text-center text-sm text-brick-600">{error}</p>;
  if (vide) return <p className="py-10 text-center text-sm text-ink-700/60">Rien à afficher pour ce mois.</p>;
  return null;
}

function OngletLoyers({ bienId, annee, mois }: { bienId: number; annee: number; mois: number }) {
  const [echeances, setEcheances] = useState<EcheanceLoyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    api
      .get<EcheanceLoyer[]>(`/proprietaires/moi/loyers?annee=${annee}&mois=${mois}&bien_id=${bienId}`)
      .then(setEcheances)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les loyers."))
      .finally(() => setLoading(false));
  }, [bienId, annee, mois]);

  const etat = etatChargement(loading, echeances.length === 0, error);
  if (etat) return etat;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {echeances.map((e) => (
        <div key={e.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm">
            {e.locataire_prenom} {e.locataire_nom} — ch. {e.chambre_numero}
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

function OngletCharges({ bienId, annee, mois }: { bienId: number; annee: number; mois: number }) {
  const [factures, setFactures] = useState<FactureItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    api
      .get<FactureItem[]>(`/factures?bien_id=${bienId}&annee=${annee}&mois=${mois}`)
      .then(setFactures)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les factures."))
      .finally(() => setLoading(false));
  }, [bienId, annee, mois]);

  const etat = etatChargement(loading, factures.length === 0, error);
  if (etat) return etat;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {factures.map((f) => (
        <div key={f.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm font-medium">{f.fournisseur}</span>
          <span className="text-xs text-ink-700/50">{f.categorie}</span>
          <span className="text-sm text-ink-700/60">{fmt(f.montant)}</span>
          <StatutFactureBadge statut={f.statut} />
        </div>
      ))}
    </div>
  );
}

function OngletDepenses({ bienId, annee, mois }: { bienId: number; annee: number; mois: number }) {
  const [depenses, setDepenses] = useState<DepenseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    api
      .get<DepenseItem[]>(`/depenses?bien_id=${bienId}&annee=${annee}&mois=${mois}`)
      .then(setDepenses)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les dépenses."))
      .finally(() => setLoading(false));
  }, [bienId, annee, mois]);

  const etat = etatChargement(loading, depenses.length === 0, error);
  if (etat) return etat;

  return (
    <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
      {depenses.map((d) => (
        <div key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm font-medium">{d.categorie}</span>
          <span className="text-xs text-ink-700/50">{d.description ?? "—"}</span>
          <span className="text-sm text-ink-700/60">{fmt(d.montant)}</span>
        </div>
      ))}
    </div>
  );
}

function OngletIncidents({ bienId }: { bienId: number }) {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get<IncidentItem[]>(`/incidents?bien_id=${bienId}`)
      .then(setIncidents)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Impossible de charger les incidents."))
      .finally(() => setLoading(false));
  }, [bienId]);

  const etat = etatChargement(loading, incidents.length === 0, error);
  if (etat) return etat;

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

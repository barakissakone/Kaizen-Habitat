"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Hourglass,
  DoorClosed,
  DoorOpen,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  FileWarning,
  Clock,
  FileText,
  Wrench,
  ReceiptEuro,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { getName } from "@/lib/auth";
import type { TableauDeBord } from "@/components/proprietaire/types";

const MOIS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

const ICONES_A_TRAITER: Record<string, typeof AlertTriangle> = {
  loyer_retard: AlertTriangle,
  paiement_partiel: Clock,
  document_manquant: FileWarning,
  contrat_a_envoyer: FileText,
  incident: Wrench,
  incident_urgent: AlertTriangle,
  compte_en_attente: Hourglass,
  facture_a_payer: ReceiptEuro,
  facture_en_retard: ReceiptEuro,
};

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function ProprietaireDashboard() {
  const [prenom, setPrenom] = useState("");
  const aujourdhui = new Date();
  const [annee, setAnnee] = useState(aujourdhui.getFullYear());
  const [mois, setMois] = useState(aujourdhui.getMonth() + 1);
  const [tableau, setTableau] = useState<TableauDeBord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setPrenom((getName() ?? "").split(" ")[0] || "");
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annee, mois]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setTableau(await api.get<TableauDeBord>(`/proprietaires/moi/tableau-de-bord?annee=${annee}&mois=${mois}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger le tableau de bord.");
    } finally {
      setLoading(false);
    }
  }

  function moisPrecedent() {
    if (mois === 1) {
      setAnnee((a) => a - 1);
      setMois(12);
    } else {
      setMois((m) => m - 1);
    }
  }

  function moisSuivant() {
    if (mois === 12) {
      setAnnee((a) => a + 1);
      setMois(1);
    } else {
      setMois((m) => m + 1);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">👋 Bienvenue{prenom ? `, ${prenom}` : ""} !</h1>
          <p className="text-sm text-ink-700/60">Vue d&apos;ensemble de votre gestion locative</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-stone-100 p-1">
          <button onClick={moisPrecedent} title="Mois précédent" className="flex h-8 w-8 items-center justify-center rounded-md text-ink-700 hover:bg-white">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[150px] text-center font-serif text-sm font-medium uppercase tracking-wide">
            {MOIS_FR[mois - 1]} {annee}
          </span>
          <button onClick={moisSuivant} title="Mois suivant" className="flex h-8 w-8 items-center justify-center rounded-md text-ink-700 hover:bg-white">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        {loading || !tableau ? (
          <div className="rounded-2xl bg-white p-14 text-center text-sm text-ink-700/50 shadow-sm">Chargement...</div>
        ) : (
          <>
            <div className="mb-6 grid grid-cols-1 gap-5 sm:grid-cols-3 lg:grid-cols-6">
              <StatCard icon={Users} label="Locataires" value={tableau.nb_locataires} tone="ink" />
              <StatCard icon={Hourglass} label="Comptes en attente" value={tableau.nb_locataires_en_attente} tone="brass" />
              <StatCard icon={DoorClosed} label="Chambres occupées" value={tableau.nb_chambres_occupees} tone="sage" />
              <StatCard icon={DoorOpen} label="Chambres disponibles" value={tableau.nb_chambres_disponibles} tone="brass" />
              <StatCard icon={AlertTriangle} label="Incidents ouverts" value={tableau.nb_incidents_ouverts} tone="brick" />
              <StatCard icon={FileWarning} label="Dossiers incomplets" value={tableau.nb_dossiers_incomplets} tone="brass" />
            </div>

            <div className="mb-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Loyers du mois</p>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div>
                    <p className="font-serif text-xl font-semibold">{fmt(tableau.loyers_attendus)}</p>
                    <p className="mt-1 text-xs text-ink-700/50">Attendus</p>
                  </div>
                  <div>
                    <p className="font-serif text-xl font-semibold text-sage-600">{fmt(tableau.loyers_encaisses)}</p>
                    <p className="mt-1 text-xs text-ink-700/50">Encaissés</p>
                  </div>
                  <div>
                    <p className="font-serif text-xl font-semibold text-brick-600">{fmt(tableau.loyers_restants)}</p>
                    <p className="mt-1 text-xs text-ink-700/50">Restants</p>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-2">
                <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Situation des paiements</p>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-sage-200/40 p-4">
                    <p className="font-serif text-xl font-semibold text-sage-600">{tableau.nb_payes}</p>
                    <p className="mt-1 text-xs text-ink-700/60">✓ Payés</p>
                  </div>
                  <div className="rounded-xl bg-brass-500/10 p-4">
                    <p className="font-serif text-xl font-semibold text-brass-600">{tableau.nb_partiels}</p>
                    <p className="mt-1 text-xs text-ink-700/60">🟠 Partiels</p>
                  </div>
                  <div className="rounded-xl bg-brick-200/40 p-4">
                    <p className="font-serif text-xl font-semibold text-brick-600">{tableau.nb_en_retard}</p>
                    <p className="mt-1 text-xs text-ink-700/60">🔴 En retard</p>
                  </div>
                </div>
              </div>
            </div>

            <Link href="/proprietaire/rentabilite" className="mb-8 block rounded-2xl bg-white p-6 shadow-sm transition-transform hover:-translate-y-0.5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Revenu net estimé du mois</p>
                  <p className={`mt-1 font-serif text-3xl font-semibold ${Number(tableau.revenu_net_estime) >= 0 ? "text-sage-600" : "text-brick-600"}`}>
                    {fmt(tableau.revenu_net_estime)}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-6 text-center">
                  <div>
                    <p className="font-serif text-lg font-semibold text-sage-600">{fmt(tableau.loyers_encaisses)}</p>
                    <p className="mt-1 text-xs text-ink-700/50">Revenus</p>
                  </div>
                  <div>
                    <p className="font-serif text-lg font-semibold text-brick-600">{fmt(tableau.charges_du_mois)}</p>
                    <p className="mt-1 text-xs text-ink-700/50">Charges</p>
                  </div>
                  <div>
                    <p className="font-serif text-lg font-semibold text-brick-600">{fmt(tableau.depenses_du_mois)}</p>
                    <p className="mt-1 text-xs text-ink-700/50">Dépenses</p>
                  </div>
                </div>
                <span className="text-sm font-semibold text-brass-600 hover:text-brass-700">Voir la rentabilité →</span>
              </div>
            </Link>

            <Link href="/proprietaire/charges" className="mb-8 block rounded-2xl bg-white p-6 shadow-sm transition-transform hover:-translate-y-0.5">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Charges & factures du mois</p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="font-serif text-xl font-semibold">{fmt(tableau.charges_du_mois)}</p>
                  <p className="mt-1 text-xs text-ink-700/50">Charges du mois</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-brass-600">{fmt(tableau.montant_factures_a_payer)}</p>
                  <p className="mt-1 text-xs text-ink-700/50">Factures à payer</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-brick-600">{fmt(tableau.montant_factures_en_retard)}</p>
                  <p className="mt-1 text-xs text-ink-700/50">Factures en retard</p>
                </div>
              </div>
            </Link>

            <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-stone-200 px-8 py-6">
                <h2 className="font-serif text-lg">À traiter</h2>
                {tableau.a_traiter.length > 0 && (
                  <span className="rounded-full bg-brick-500 px-3 py-1 font-mono text-[11px] text-white">
                    {tableau.a_traiter.length}
                  </span>
                )}
              </div>
              {tableau.a_traiter.length === 0 ? (
                <div className="px-8 py-14 text-center">
                  <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-sage-500" />
                  <p className="text-sm text-ink-700/60">Rien à traiter — tout est à jour.</p>
                </div>
              ) : (
                <div className="divide-y divide-stone-100">
                  {tableau.a_traiter.map((a, i) => {
                    const Icon = ICONES_A_TRAITER[a.type] ?? AlertTriangle;
                    return (
                      <Link key={i} href={a.lien} className="flex items-center gap-4 px-8 py-4 hover:bg-stone-50">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brick-200/50 text-brick-600">
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium">{a.titre}</p>
                          <p className="text-xs text-ink-700/50">{a.description}</p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end">
              <Link href="/proprietaire/biens" className="text-sm font-semibold text-brass-600 hover:text-brass-700">
                Voir tous mes biens →
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "brass",
}: {
  icon: typeof Users;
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
          <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</p>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

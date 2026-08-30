"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, CheckCircle2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import LoyersTable from "@/components/proprietaire/LoyersTable";
import PaiementFormModal from "@/components/proprietaire/PaiementFormModal";
import MarquerPayeModal from "@/components/proprietaire/MarquerPayeModal";
import type { EcheanceLoyer, Paiement } from "@/components/proprietaire/types";

const MOIS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

export default function LoyersPage() {
  const aujourdhui = new Date();
  const [annee, setAnnee] = useState(aujourdhui.getFullYear());
  const [mois, setMois] = useState(aujourdhui.getMonth() + 1);

  const [echeances, setEcheances] = useState<EcheanceLoyer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  const [paiementPour, setPaiementPour] = useState<EcheanceLoyer | null>(null);
  const [marquerPayePour, setMarquerPayePour] = useState<EcheanceLoyer | null>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annee, mois]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<EcheanceLoyer[]>(`/proprietaires/moi/loyers?annee=${annee}&mois=${mois}`);
      setEcheances(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les loyers.");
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

  function handlePaiementEnregistre(paiement: Paiement) {
    setPaiementPour(null);
    setFlash(`Paiement de ${new Intl.NumberFormat("fr-FR").format(Number(paiement.montant))} € enregistré.`);
    load();
  }

  const resume = useMemo(() => {
    let attendus = 0;
    let encaisses = 0;
    let payes = 0;
    let partiels = 0;
    let enRetard = 0;
    for (const e of echeances) {
      attendus += Number(e.montant_attendu);
      encaisses += Number(e.montant_paye);
      if (e.statut === "Payé") payes += 1;
      else if (e.statut === "Partiel") partiels += 1;
      else if (e.statut === "En retard") enRetard += 1;
    }
    return { attendus, encaisses, restants: attendus - encaisses, payes, partiels, enRetard };
  }, [echeances]);

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Loyers</h1>
          <p className="text-sm text-ink-700/60">Suivi des échéances mensuelles de vos locataires</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg bg-stone-100 p-1">
          <button
            onClick={moisPrecedent}
            title="Mois précédent"
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-700 transition-colors hover:bg-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[150px] text-center font-serif text-sm font-medium">
            {MOIS_FR[mois - 1]} {annee}
          </span>
          <button
            onClick={moisSuivant}
            title="Mois suivant"
            className="flex h-8 w-8 items-center justify-center rounded-md text-ink-700 transition-colors hover:bg-white"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="px-10 py-8">
        {flash && (
          <div className="mb-6 flex items-center justify-between rounded-lg border-l-4 border-sage-500 bg-sage-200/40 px-5 py-3 text-sm font-medium text-sage-600">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {flash}
            </span>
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

        {!loading && echeances.length > 0 && (
          <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-2xl bg-white p-6 shadow-sm">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">
                {echeances.length} échéance{echeances.length > 1 ? "s" : ""} — {MOIS_FR[mois - 1]} {annee}
              </p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="font-serif text-xl font-semibold text-sage-600">{resume.payes}</p>
                  <p className="mt-1 text-xs text-ink-700/50">✓ Payées</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-brass-600">{resume.partiels}</p>
                  <p className="mt-1 text-xs text-ink-700/50">🟠 Partielles</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-brick-600">{resume.enRetard}</p>
                  <p className="mt-1 text-xs text-ink-700/50">🔴 En retard</p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl bg-white p-6 shadow-sm">
              <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Montants</p>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="font-serif text-xl font-semibold">{new Intl.NumberFormat("fr-FR").format(resume.attendus)} €</p>
                  <p className="mt-1 text-xs text-ink-700/50">Attendus</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-sage-600">{new Intl.NumberFormat("fr-FR").format(resume.encaisses)} €</p>
                  <p className="mt-1 text-xs text-ink-700/50">Encaissés</p>
                </div>
                <div>
                  <p className="font-serif text-xl font-semibold text-brick-600">{new Intl.NumberFormat("fr-FR").format(resume.restants)} €</p>
                  <p className="mt-1 text-xs text-ink-700/50">Restants</p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Échéances du mois</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {echeances.length}
              </span>
            </div>
          </div>

          <LoyersTable
            echeances={echeances}
            loading={loading}
            onEnregistrerPaiement={setPaiementPour}
            onMarquerPaye={setMarquerPayePour}
          />
        </div>
      </div>

      {paiementPour && (
        <PaiementFormModal
          echeance={paiementPour}
          onClose={() => setPaiementPour(null)}
          onEnregistre={handlePaiementEnregistre}
        />
      )}

      {marquerPayePour && (
        <MarquerPayeModal
          echeance={marquerPayePour}
          onClose={() => setMarquerPayePour(null)}
          onConfirme={handlePaiementEnregistre}
        />
      )}
    </div>
  );
}

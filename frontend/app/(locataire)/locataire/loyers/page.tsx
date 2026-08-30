"use client";

import { useEffect, useMemo, useState } from "react";
import { Receipt } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "@/components/proprietaire/Modal";
import StatutEcheanceBadge from "@/components/proprietaire/StatutEcheanceBadge";
import type { EcheanceLoyer, Paiement, Recu, StatutEcheance } from "@/components/proprietaire/types";

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

const STATUTS: { value: StatutEcheance | ""; label: string }[] = [
  { value: "", label: "Tous statuts" },
  { value: "Payé", label: "Payé" },
  { value: "Partiel", label: "Partiel" },
  { value: "En retard", label: "En retard" },
  { value: "À venir", label: "À venir" },
];

const selectClass =
  "rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

export default function MesLoyersPage() {
  const [echeances, setEcheances] = useState<EcheanceLoyer[]>([]);
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [recus, setRecus] = useState<Recu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [anneeFiltre, setAnneeFiltre] = useState("");
  const [statutFiltre, setStatutFiltre] = useState<StatutEcheance | "">("");
  const [selectionnee, setSelectionnee] = useState<EcheanceLoyer | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [e, p, r] = await Promise.all([
        api.get<EcheanceLoyer[]>("/locataires/moi/loyers"),
        api.get<Paiement[]>("/locataires/moi/paiements"),
        api.get<Recu[]>("/locataires/moi/recus"),
      ]);
      setEcheances(e);
      setPaiements(p);
      setRecus(r);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos loyers.");
    } finally {
      setLoading(false);
    }
  }

  const annees = useMemo(
    () => Array.from(new Set(echeances.map((e) => new Date(e.periode).getFullYear()))).sort((a, b) => b - a),
    [echeances]
  );

  const filtrees = useMemo(
    () =>
      echeances.filter((e) => {
        if (anneeFiltre && new Date(e.periode).getFullYear() !== Number(anneeFiltre)) return false;
        if (statutFiltre && e.statut !== statutFiltre) return false;
        return true;
      }),
    [echeances, anneeFiltre, statutFiltre]
  );

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">Mes loyers</h1>
        <p className="text-sm text-ink-700/60">L&apos;historique complet de vos échéances</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select value={anneeFiltre} onChange={(e) => setAnneeFiltre(e.target.value)} className={selectClass}>
            <option value="">Toutes les années</option>
            {annees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          <select value={statutFiltre} onChange={(e) => setStatutFiltre(e.target.value as StatutEcheance | "")} className={selectClass}>
            {STATUTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : filtrees.length === 0 ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/60">Aucun loyer pour ces filtres.</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {filtrees.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSelectionnee(e)}
                  className="flex w-full items-center justify-between gap-4 px-8 py-5 text-left hover:bg-stone-50"
                >
                  <span className="font-serif text-base capitalize">
                    {new Date(e.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </span>
                  <span className="text-sm text-ink-700/60">{fmt(e.montant_attendu)}</span>
                  <StatutEcheanceBadge statut={e.statut} payeALavance={e.paye_a_lavance} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {selectionnee && (
        <DetailLoyerModal
          echeance={selectionnee}
          paiements={paiements}
          recu={recus.find((r) => r.periode === selectionnee.periode) ?? null}
          onClose={() => setSelectionnee(null)}
        />
      )}
    </div>
  );
}

function DetailLoyerModal({
  echeance,
  paiements,
  recu,
  onClose,
}: {
  echeance: EcheanceLoyer;
  paiements: Paiement[];
  recu: Recu | null;
  onClose: () => void;
}) {
  const datesPaiement = paiements
    .filter((p) => p.affectations.some((a) => a.echeance_id === echeance.id))
    .map((p) => p.date_paiement);

  return (
    <Modal
      title={new Date(echeance.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
      onClose={onClose}
    >
      <div className="grid gap-5">
        <div className="flex items-center justify-between">
          <span className="text-sm text-ink-700/60">Statut</span>
          <StatutEcheanceBadge statut={echeance.statut} payeALavance={echeance.paye_a_lavance} />
        </div>

        <div className="grid grid-cols-3 gap-4 rounded-xl bg-stone-50 p-4 text-center">
          <div>
            <p className="font-serif text-lg font-semibold">{fmt(echeance.montant_attendu)}</p>
            <p className="mt-1 text-xs text-ink-700/50">Attendu</p>
          </div>
          <div>
            <p className="font-serif text-lg font-semibold text-sage-600">{fmt(echeance.montant_paye)}</p>
            <p className="mt-1 text-xs text-ink-700/50">Payé</p>
          </div>
          <div>
            <p className="font-serif text-lg font-semibold text-brick-600">{fmt(echeance.montant_restant)}</p>
            <p className="mt-1 text-xs text-ink-700/50">Reste</p>
          </div>
        </div>

        <div className="flex items-center justify-between text-sm">
          <span className="text-ink-700/60">Date d&apos;échéance</span>
          <span className="font-medium">{new Date(echeance.date_echeance).toLocaleDateString("fr-FR")}</span>
        </div>

        {datesPaiement.length > 0 && (
          <div>
            <p className="mb-1.5 text-sm text-ink-700/60">Date(s) de paiement</p>
            <div className="grid gap-1">
              {datesPaiement.map((d, i) => (
                <p key={i} className="text-sm font-medium">
                  {new Date(d).toLocaleDateString("fr-FR")}
                </p>
              ))}
            </div>
          </div>
        )}

        {echeance.statut === "En retard" && (
          <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-3 text-sm text-brick-600">
            Effectuez le règlement directement selon les modalités convenues avec votre propriétaire.
          </div>
        )}

        {recu && (
          <a
            href="/locataire/recus"
            className="inline-flex w-fit items-center gap-2 rounded-lg bg-brass-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brass-600"
          >
            <Receipt className="h-4 w-4" />
            Voir le reçu {recu.numero_unique}
          </a>
        )}
      </div>
    </Modal>
  );
}

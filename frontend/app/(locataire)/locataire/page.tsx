"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  MapPin,
  Wallet,
  ShieldCheck,
  CalendarClock,
  FileText,
  Banknote,
  Receipt,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Wrench,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { getName } from "@/lib/auth";
import { RoomStatusBadge } from "@/components/kaizen/room-status-badge";
import StatutEcheanceBadge from "@/components/proprietaire/StatutEcheanceBadge";
import type { EcheanceLoyer, IncidentItem, MonContrat, Paiement } from "@/components/proprietaire/types";

interface MonLogement {
  bien_nom: string;
  bien_type: string;
  adresse: string | null;
  ville: string | null;
  code_postal: string | null;
  photo_principale: string | null;
  equipements: string | null;
  description: string | null;
  chambre_numero: string;
  chambre_nom: string | null;
  loyer_mensuel: string;
  charges: string;
  caution: string;
  echeance_jour_du_mois: number;
  statut: "Libre" | "Occupée" | "En travaux" | "Indisponible";
}

const RACCOURCIS = [
  { href: "/locataire/loyers", label: "Mes loyers", icon: Banknote, description: "Voir mon loyer et mon historique" },
  { href: "/locataire/recus", label: "Mes reçus", icon: Receipt, description: "Voir mon reçu" },
  { href: "/locataire/contrat", label: "Mon contrat", icon: FileText, description: "Voir mon contrat" },
  { href: "/locataire/incidents", label: "Signaler un problème", icon: AlertTriangle, description: "Signaler un problème" },
];

function fmt(montant: string | number): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

export default function LocataireDashboard() {
  const [prenom, setPrenom] = useState("");
  const [logement, setLogement] = useState<MonLogement | null>(null);
  const [echeances, setEcheances] = useState<EcheanceLoyer[]>([]);
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [contrats, setContrats] = useState<MonContrat[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    setPrenom((getName() ?? "").split(" ")[0] || "");
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [logementData, echeancesData, paiementsData, contratsData, incidentsData] = await Promise.all([
        api.get<MonLogement>("/locataires/moi/logement"),
        api.get<EcheanceLoyer[]>("/locataires/moi/loyers").catch(() => []),
        api.get<Paiement[]>("/locataires/moi/paiements").catch(() => []),
        api.get<MonContrat[]>("/contrats/moi").catch(() => []),
        api.get<IncidentItem[]>("/incidents/moi").catch(() => []),
      ]);
      setLogement(logementData);
      setEcheances(echeancesData);
      setPaiements(paiementsData);
      setContrats(contratsData);
      setIncidents(incidentsData);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404
          ? "Aucun logement n'est encore associé à votre compte."
          : err instanceof ApiError
            ? err.message
            : "Impossible de charger votre logement."
      );
    } finally {
      setLoading(false);
    }
  }

  const aujourdhui = new Date();
  const periodeCourante = `${aujourdhui.getFullYear()}-${String(aujourdhui.getMonth() + 1).padStart(2, "0")}-01`;
  const echeanceCourante = echeances.find((e) => e.periode === periodeCourante) ?? null;
  const echeanceSuivante = echeances.find((e) => new Date(e.periode) > aujourdhui) ?? null;
  const dernierPaiement = [...paiements].sort(
    (a, b) => new Date(b.date_paiement).getTime() - new Date(a.date_paiement).getTime()
  )[0];

  const joursDeRetard = (e: EcheanceLoyer) =>
    Math.max(0, Math.floor((aujourdhui.getTime() - new Date(e.date_echeance).getTime()) / 86_400_000));

  const contratDisponible = contrats.length > 0;
  const dernierRecuPeriode = echeances.find((e) => e.statut === "Payé")?.periode ?? null;
  const incidentsOuverts = incidents.filter((i) => i.statut !== "RESOLU").length;

  const loyerMensuel = logement ? Number(logement.loyer_mensuel) : 0;
  const charges = logement ? Number(logement.charges) : 0;
  const caution = logement ? Number(logement.caution) : 0;
  const loyerTotal = loyerMensuel + charges;

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <h1 className="text-2xl font-medium">👋 Bonjour{prenom ? `, ${prenom}` : ""}</h1>
        <p className="text-sm text-ink-700/60">Votre espace locataire Kaizen Habitat</p>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white p-10 text-center text-sm text-ink-700/50 shadow-sm">
            Chargement de votre logement...
          </div>
        ) : logement ? (
          <>
            {/* Votre logement */}
            <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 px-8 py-6">
                <div className="flex items-center gap-4">
                  {logement.photo_principale ? (
                    <img
                      src={logement.photo_principale}
                      alt={logement.bien_nom}
                      className="h-14 w-14 rounded-xl border border-stone-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-brass-500 text-white">
                      <Building2 className="h-6 w-6" />
                    </div>
                  )}
                  <div>
                    <h2 className="font-serif text-lg">{logement.bien_nom}</h2>
                    <p className="flex items-center gap-1.5 text-sm text-ink-700/60">
                      <MapPin className="h-3.5 w-3.5" />
                      {[logement.adresse, logement.code_postal, logement.ville].filter(Boolean).join(", ") || "Adresse non renseignée"}
                    </p>
                  </div>
                </div>
                <RoomStatusBadge statut={logement.statut} />
              </div>

              <div className="grid grid-cols-1 gap-5 p-8 sm:grid-cols-3">
                <InfoTile
                  icon={Wallet}
                  label="Loyer mensuel"
                  value={fmt(loyerTotal)}
                  hint={charges > 0 ? `dont ${fmt(charges)} de charges` : "charges comprises"}
                />
                <InfoTile
                  icon={CalendarClock}
                  label="Échéance"
                  value={`Le ${logement.echeance_jour_du_mois} du mois`}
                  hint="jour de prélèvement habituel"
                />
                <InfoTile
                  icon={ShieldCheck}
                  label="Caution versée"
                  value={fmt(caution)}
                  hint={`Chambre ${logement.chambre_numero}${logement.chambre_nom ? ` — ${logement.chambre_nom}` : ""}`}
                />
              </div>

              {logement.equipements && (
                <div className="border-t border-stone-200 px-8 py-5 text-sm text-ink-700/70">
                  <span className="font-medium text-ink-900">Équipements : </span>
                  {logement.equipements}
                </div>
              )}
            </div>

            {/* Votre situation financière */}
            <div className="mb-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
              {echeanceCourante && (
                <div
                  className={`rounded-2xl p-6 shadow-sm lg:col-span-1 ${
                    echeanceCourante.statut === "En retard" ? "bg-brick-600 text-white" : "bg-ink-900 text-white"
                  }`}
                >
                  <p className="font-mono text-[11px] uppercase tracking-wide text-white/50">
                    Loyer{" "}
                    {new Date(echeanceCourante.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </p>

                  {echeanceCourante.statut === "Partiel" ? (
                    <>
                      <p className="mt-1 font-serif text-2xl font-semibold">
                        {fmt(echeanceCourante.montant_paye)} / {fmt(echeanceCourante.montant_attendu)}
                      </p>
                      <p className="mt-1 text-sm text-white/70">Reste à payer : {fmt(echeanceCourante.montant_restant)}</p>
                    </>
                  ) : (
                    <p className="mt-1 font-serif text-3xl font-semibold">{fmt(echeanceCourante.montant_attendu)}</p>
                  )}

                  <div className="mt-3">
                    <StatutEcheanceBadge statut={echeanceCourante.statut} payeALavance={echeanceCourante.paye_a_lavance} />
                  </div>

                  {echeanceCourante.statut === "En retard" && (
                    <div className="mt-4 rounded-lg bg-white/10 p-3 text-xs">
                      <p className="font-semibold">Retard : {joursDeRetard(echeanceCourante)} jour{joursDeRetard(echeanceCourante) > 1 ? "s" : ""}</p>
                      <p className="mt-1 text-white/70">
                        Effectuez le règlement directement selon les modalités convenues avec votre propriétaire.
                      </p>
                    </div>
                  )}

                  {echeanceCourante.statut === "Payé" && (
                    <Link href="/locataire/recus" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brass-300 hover:text-brass-200">
                      Voir mon reçu <ArrowRight className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              )}

              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Dernier paiement</p>
                {dernierPaiement ? (
                  <>
                    <p className="mt-1 font-serif text-2xl font-semibold">{fmt(dernierPaiement.montant)}</p>
                    <p className="mt-1 text-sm text-ink-700/60">
                      {new Date(dernierPaiement.date_paiement).toLocaleDateString("fr-FR")}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-ink-700/50">Aucun paiement enregistré pour le moment.</p>
                )}
              </div>

              {echeanceSuivante && (
                <div className="rounded-2xl bg-white p-6 shadow-sm">
                  <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Prochain loyer</p>
                  <p className="mt-1 font-serif text-xl font-semibold capitalize">
                    {new Date(echeanceSuivante.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                  </p>
                  <p className="mt-1 text-lg font-medium text-ink-700/80">{fmt(echeanceSuivante.montant_attendu)}</p>
                  <p className="mt-2 text-xs text-ink-700/50">
                    Échéance : {new Date(echeanceSuivante.date_echeance).toLocaleDateString("fr-FR")}
                  </p>
                </div>
              )}
            </div>

            {/* À retenir */}
            <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="border-b border-stone-200 px-8 py-5">
                <h2 className="font-serif text-lg">À retenir</h2>
              </div>
              <div className="divide-y divide-stone-100">
                <ARetenirItem
                  icon={FileText}
                  href="/locataire/contrat"
                  ok={contratDisponible}
                  texteOk="Votre contrat est disponible"
                  texteKo="Votre contrat n'est pas encore disponible"
                />
                <ARetenirItem
                  icon={Receipt}
                  href="/locataire/recus"
                  ok={!!dernierRecuPeriode}
                  texteOk="Votre dernier reçu est disponible"
                  texteKo="Aucun reçu pour le moment"
                />
                <ARetenirItem
                  icon={Wrench}
                  href="/locataire/incidents"
                  ok={incidentsOuverts === 0}
                  texteOk="Aucun incident en cours"
                  texteKo={`${incidentsOuverts} incident${incidentsOuverts > 1 ? "s" : ""} en cours`}
                />
              </div>
            </div>
          </>
        ) : null}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {RACCOURCIS.map(({ href, label, icon: Icon, description }) => (
            <Link
              key={href}
              href={href}
              className="group flex flex-col justify-between rounded-2xl bg-white p-6 shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <div>
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brass-500 text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-serif text-base">{label}</h3>
                <p className="mt-1 text-xs text-ink-700/60">{description}</p>
              </div>
              <span className="mt-4 flex items-center gap-1.5 text-xs font-semibold text-brass-600">
                Ouvrir <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function InfoTile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className="rounded-xl bg-stone-50 p-5">
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white">
        <Icon className="h-4 w-4" />
      </div>
      <p className="font-serif text-xl font-semibold">{value}</p>
      <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">{label}</p>
      <p className="mt-1 text-xs text-ink-700/50">{hint}</p>
    </div>
  );
}

function ARetenirItem({
  icon: Icon,
  href,
  ok,
  texteOk,
  texteKo,
}: {
  icon: typeof FileText;
  href: string;
  ok: boolean;
  texteOk: string;
  texteKo: string;
}) {
  return (
    <Link href={href} className="flex items-center gap-4 px-8 py-4 hover:bg-stone-50">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
          ok ? "bg-sage-200/50 text-sage-600" : "bg-brass-200/50 text-brass-600"
        }`}
      >
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <Icon className="h-4 w-4" />}
      </div>
      <p className="text-sm font-medium">{ok ? texteOk : texteKo}</p>
    </Link>
  );
}

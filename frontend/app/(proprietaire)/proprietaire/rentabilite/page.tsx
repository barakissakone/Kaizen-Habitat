"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertTriangle,
  DoorOpen,
  ArrowUpDown,
  Download,
  Info,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import RentabiliteBienModal from "@/components/proprietaire/RentabiliteBienModal";
import type {
  Bien,
  EvolutionPeriode,
  LoyerEnRetard,
  PeriodeEvolution,
  RentabiliteBien,
  RentabiliteGlobale,
} from "@/components/proprietaire/types";

const MOIS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

function fmt(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

function fmtPct(pct: string): string {
  return `${Math.round(Number(pct))} %`;
}

const selectClass =
  "rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20";

type ColonneTri = "revenu_net" | "revenus_encaisses" | "charges" | "depenses" | "taux_occupation" | "performance_nette";

const SERIES_EVOLUTION: { key: "revenus" | "charges" | "depenses" | "net"; label: string; classe: string }[] = [
  { key: "revenus", label: "Revenus encaissés", classe: "bg-sage-500" },
  { key: "charges", label: "Charges", classe: "bg-brick-500" },
  { key: "depenses", label: "Dépenses", classe: "bg-brick-600" },
  { key: "net", label: "Net", classe: "bg-ink-900" },
];

function exporterCsv(nomFichier: string, entetes: string[], lignes: (string | number)[][]) {
  const echapper = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const contenu = [entetes, ...lignes].map((ligne) => ligne.map(echapper).join(";")).join("\r\n");
  const blob = new Blob([`﻿${contenu}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichier;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function RentabilitePage() {
  const aujourdhui = new Date();
  const [annee, setAnnee] = useState(aujourdhui.getFullYear());
  const [mois, setMois] = useState(aujourdhui.getMonth() + 1);
  const [bienFiltre, setBienFiltre] = useState("");

  const [biens, setBiens] = useState<Bien[]>([]);
  const [globale, setGlobale] = useState<RentabiliteGlobale | null>(null);
  const [bienDetail, setBienDetail] = useState<RentabiliteBien | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [periodeEvolution, setPeriodeEvolution] = useState<PeriodeEvolution>("6mois");
  const [evolution, setEvolution] = useState<EvolutionPeriode[]>([]);
  const [evolutionLoading, setEvolutionLoading] = useState(true);
  const [serieAffichee, setSerieAffichee] = useState<"revenus" | "charges" | "depenses" | "net">("net");

  const [bienOuvert, setBienOuvert] = useState<RentabiliteBien | null>(null);
  const [tri, setTri] = useState<{ colonne: ColonneTri; desc: boolean }>({ colonne: "revenu_net", desc: true });

  useEffect(() => {
    api.get<Bien[]>("/biens").then(setBiens).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [annee, mois, bienFiltre]);

  useEffect(() => {
    loadEvolution();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodeEvolution, annee, bienFiltre]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      if (bienFiltre) {
        const detail = await api.get<RentabiliteBien>(`/rentabilite/biens/${bienFiltre}?annee=${annee}&mois=${mois}`);
        setBienDetail(detail);
        setGlobale(null);
      } else {
        setGlobale(await api.get<RentabiliteGlobale>(`/rentabilite?annee=${annee}&mois=${mois}`));
        setBienDetail(null);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger la rentabilité.");
    } finally {
      setLoading(false);
    }
  }

  async function loadEvolution() {
    setEvolutionLoading(true);
    try {
      const params = new URLSearchParams({ periode: periodeEvolution });
      if (periodeEvolution === "annee") params.set("annee", String(annee));
      if (bienFiltre) params.set("bien_id", bienFiltre);
      setEvolution(await api.get<EvolutionPeriode[]>(`/rentabilite/evolution?${params.toString()}`));
    } catch {
      setEvolution([]);
    } finally {
      setEvolutionLoading(false);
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

  function trierPar(colonne: ColonneTri) {
    setTri((t) => (t.colonne === colonne ? { colonne, desc: !t.desc } : { colonne, desc: true }));
  }

  // Vue unifiée : soit la globale (tous biens), soit le détail d'un seul —
  // mêmes champs financiers, ça évite de dupliquer l'affichage des
  // indicateurs. Les compteurs de chambres n'existent qu'au niveau d'un
  // bien côté backend (RentabiliteGlobaleOut ne les porte pas) : on les
  // agrège nous-mêmes ici pour la vue globale, sans requête supplémentaire.
  const vue = bienFiltre ? bienDetail : globale;
  const chambres = bienDetail
    ? {
        occupees: bienDetail.nb_chambres_occupees,
        libres: bienDetail.nb_chambres_libres,
        indisponibles: bienDetail.nb_chambres_indisponibles,
      }
    : {
        occupees: (globale?.biens ?? []).reduce((s, b) => s + b.nb_chambres_occupees, 0),
        libres: (globale?.biens ?? []).reduce((s, b) => s + b.nb_chambres_libres, 0),
        indisponibles: (globale?.biens ?? []).reduce((s, b) => s + b.nb_chambres_indisponibles, 0),
      };

  const biensComparaison = useMemo(() => {
    if (!globale) return [];
    const copie = [...globale.biens];
    copie.sort((a, b) => {
      const va = Number(a[tri.colonne]);
      const vb = Number(b[tri.colonne]);
      return tri.desc ? vb - va : va - vb;
    });
    return copie;
  }, [globale, tri]);

  const loyersEnRetard: LoyerEnRetard[] = globale?.loyers_en_retard ?? [];

  const maxAbsSerie = useMemo(
    () => Math.max(1, ...evolution.map((p) => Math.abs(Number(p[serieAffichee])))),
    [evolution, serieAffichee]
  );
  const maxAttenduEncaisse = useMemo(
    () => Math.max(1, ...evolution.map((p) => Math.max(Number(p.revenus_attendus), Number(p.revenus)))),
    [evolution]
  );

  function exporterPeriode() {
    if (!vue) return;
    const nomBien = bienFiltre ? biens.find((b) => String(b.id) === bienFiltre)?.nom ?? "bien" : "tous-les-biens";
    exporterCsv(
      `rentabilite-${nomBien}-${annee}-${String(mois).padStart(2, "0")}.csv`,
      ["Indicateur", "Valeur"],
      [
        ["Période", `${MOIS_FR[mois - 1]} ${annee}`],
        ["Revenus attendus", vue.revenus_attendus],
        ["Revenus encaissés", vue.revenus_encaisses],
        ["Reste à encaisser", vue.loyers_restants],
        ["Charges", vue.charges],
        ["Dépenses", vue.depenses],
        ["Revenu net", vue.revenu_net],
        ["Taux d'occupation (%)", vue.taux_occupation],
        ["Taux d'encaissement (%)", vue.taux_encaissement],
        ["Performance nette (%)", vue.performance_nette],
      ]
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-4 bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Pilotage &amp; rentabilité</h1>
          <p className="text-sm text-ink-700/60">Comprenez ce que vos biens vous rapportent réellement.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select value={bienFiltre} onChange={(e) => setBienFiltre(e.target.value)} className={selectClass}>
            <option value="">Tous les biens</option>
            {biens.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nom}
              </option>
            ))}
          </select>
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
          <button
            onClick={exporterPeriode}
            disabled={!vue}
            title="Exporter cette période en CSV"
            className="flex items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-ink-700 hover:bg-stone-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            Exporter
          </button>
        </div>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        {loading || !vue ? (
          <div className="rounded-2xl bg-white p-14 text-center text-sm text-ink-700/50 shadow-sm">Chargement...</div>
        ) : (
          <>
            {!bienFiltre && (
              <p className="mb-4 text-sm text-ink-700/60">
                {globale?.nb_biens ?? 0} bien{(globale?.nb_biens ?? 0) > 1 ? "s" : ""} analysé
                {(globale?.nb_biens ?? 0) > 1 ? "s" : ""} pour {MOIS_FR[mois - 1]} {annee}.
              </p>
            )}

            <div className="mb-6 grid grid-cols-2 gap-5 lg:grid-cols-4">
              <Carte label="Revenus attendus" value={fmt(vue.revenus_attendus)} icon={Wallet} tone="ink" />
              <Carte label="Revenus encaissés" value={fmt(vue.revenus_encaisses)} icon={TrendingUp} tone="sage" />
              <Carte label="Reste à encaisser" value={fmt(vue.loyers_restants)} icon={AlertTriangle} tone="brass" />
              <Carte label="Charges" value={fmt(vue.charges)} icon={TrendingDown} tone="brick" />
            </div>

            <div className="mb-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="mb-2 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Revenu net</p>
                <p className={`font-serif text-3xl font-semibold ${Number(vue.revenu_net) >= 0 ? "text-sage-600" : "text-brick-600"}`}>
                  {fmt(vue.revenu_net)}
                </p>
                <p className="mt-2 text-xs text-ink-700/50">Revenus encaissés − charges − dépenses ({fmt(vue.depenses)})</p>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="mb-1 flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">
                  Performance nette
                  <span title="Performance nette = revenu net ÷ revenus attendus. Ne remplace pas un ROI immobilier (n'intègre ni prix d'achat ni charges hors système).">
                    <Info className="h-3 w-3 cursor-help" />
                  </span>
                </p>
                <p className={`font-serif text-3xl font-semibold ${Number(vue.performance_nette) >= 0 ? "text-sage-600" : "text-brick-600"}`}>
                  {fmtPct(vue.performance_nette)}
                </p>
                <p className="mt-2 text-xs text-ink-700/50">Revenu net ÷ revenus attendus</p>
              </div>

              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="mb-3 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Occupation &amp; encaissement</p>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-xl bg-stone-50 p-4">
                    <p className="font-serif text-xl font-semibold">{fmtPct(vue.taux_occupation)}</p>
                    <p className="mt-1 text-xs text-ink-700/60">Occupation</p>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-4">
                    <p className="font-serif text-xl font-semibold">{fmtPct(vue.taux_encaissement)}</p>
                    <p className="mt-1 text-xs text-ink-700/60">Encaissement</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mb-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="rounded-2xl bg-white p-6 shadow-sm">
                <p className="mb-2 font-mono text-[11px] uppercase tracking-wide text-ink-700/50">Chambres</p>
                <p className="text-sm text-ink-700/80">
                  <strong className="font-serif text-lg text-ink-900">
                    {chambres.occupees + chambres.libres + chambres.indisponibles}
                  </strong>{" "}
                  au total — <strong className="text-sage-600">{chambres.occupees}</strong> occupée
                  {chambres.occupees > 1 ? "s" : ""}, <strong className="text-brass-600">{chambres.libres}</strong> disponible
                  {chambres.libres > 1 ? "s" : ""}
                  {chambres.indisponibles > 0 && (
                    <>
                      , <strong className="text-ink-700/60">{chambres.indisponibles}</strong> indisponible
                      {chambres.indisponibles > 1 ? "s" : ""} (travaux, etc.)
                    </>
                  )}
                </p>
              </div>

              <RepartitionCategories titre="Charges par catégorie" total={vue.charges} repartition={vue.charges_par_categorie} />
              <RepartitionCategories titre="Dépenses par catégorie" total={vue.depenses} repartition={vue.depenses_par_categorie} />
            </div>

            <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="flex items-center gap-3 border-b border-stone-200 px-8 py-6">
                <AlertTriangle className="h-4 w-4 text-brick-500" />
                <div>
                  <h2 className="font-serif text-lg">À surveiller</h2>
                  <p className="text-sm text-ink-700/60">Loyers actuellement en retard.</p>
                </div>
                {loyersEnRetard.length > 0 && (
                  <span className="ml-auto rounded-full bg-brick-500 px-3 py-1 font-mono text-[11px] text-white">
                    {loyersEnRetard.length}
                  </span>
                )}
              </div>
              {!bienFiltre && loyersEnRetard.length === 0 ? (
                <p className="px-8 py-8 text-center text-sm text-ink-700/60">Aucun loyer en retard pour cette période.</p>
              ) : bienFiltre ? (
                <p className="px-8 py-8 text-center text-sm text-ink-700/60">
                  Filtrez sur « Tous les biens » pour voir le détail des retards, ou consultez{" "}
                  <Link href="/proprietaire/loyers" className="font-medium text-brass-600 hover:text-brass-700">
                    la page Loyers
                  </Link>
                  .
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-stone-50">
                      <tr>
                        {["Locataire", "Bien", "Chambre", "Montant", "Retard"].map((h) => (
                          <th key={h} className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {loyersEnRetard.map((l) => (
                        <tr key={l.echeance_id} className="border-t border-stone-100">
                          <td className="px-8 py-3 text-sm font-medium">
                            {l.locataire_prenom} {l.locataire_nom}
                          </td>
                          <td className="px-8 py-3 text-sm text-ink-700/70">{l.bien_nom}</td>
                          <td className="px-8 py-3 text-sm text-ink-700/70">{l.chambre_numero}</td>
                          <td className="px-8 py-3 text-sm font-semibold text-brick-600">{fmt(l.montant_restant)}</td>
                          <td className="px-8 py-3">
                            <Link
                              href="/proprietaire/loyers"
                              className="rounded-full bg-brick-200/50 px-2.5 py-1 text-xs font-semibold text-brick-600 hover:bg-brick-200"
                            >
                              {l.jours_retard} jour{l.jours_retard > 1 ? "s" : ""} →
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {!bienFiltre && (
              <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm">
                <div className="border-b border-stone-200 px-8 py-6">
                  <h2 className="font-serif text-lg">Comparaison des biens</h2>
                  <p className="text-sm text-ink-700/60">Cliquez sur un bien pour voir le détail complet. Cliquez un en-tête pour trier.</p>
                </div>
                {biensComparaison.length === 0 ? (
                  <p className="px-8 py-8 text-center text-sm text-ink-700/60">Aucune donnée pour le moment.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-stone-50">
                        <tr>
                          <th className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60">
                            Bien
                          </th>
                          {(
                            [
                              ["taux_occupation", "Occupation"],
                              ["taux_encaissement", "Encaissement"],
                              ["charges", "Charges"],
                              ["depenses", "Dépenses"],
                              ["revenu_net", "Revenu net"],
                              ["performance_nette", "Performance"],
                            ] as [ColonneTri, string][]
                          ).map(([col, label]) => (
                            <th key={col} className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60">
                              <button onClick={() => trierPar(col)} className="flex items-center gap-1 hover:text-ink-900">
                                {label}
                                <ArrowUpDown className="h-3 w-3" />
                              </button>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {biensComparaison.map((b) => (
                          <tr
                            key={b.bien_id}
                            onClick={() => setBienOuvert(b)}
                            className="cursor-pointer border-t border-stone-200 transition-colors hover:bg-stone-50"
                          >
                            <td className="px-8 py-4">
                              <div className="flex items-center gap-2">
                                <DoorOpen className="h-4 w-4 shrink-0 text-ink-700/40" />
                                <span className="font-medium">{b.bien_nom}</span>
                              </div>
                            </td>
                            <td className="px-8 py-4 text-sm">
                              {b.nb_chambres_occupees}/{b.nb_chambres_occupees + b.nb_chambres_libres} — {fmtPct(b.taux_occupation)}
                            </td>
                            <td className="px-8 py-4 text-sm">{fmtPct(b.taux_encaissement)}</td>
                            <td className="px-8 py-4 text-sm text-ink-700/70">{fmt(b.charges)}</td>
                            <td className="px-8 py-4 text-sm text-ink-700/70">{fmt(b.depenses)}</td>
                            <td className={`px-8 py-4 text-sm font-semibold ${Number(b.revenu_net) >= 0 ? "text-sage-600" : "text-brick-600"}`}>
                              {fmt(b.revenu_net)}
                            </td>
                            <td className="px-8 py-4 text-sm font-semibold">{fmtPct(b.performance_nette)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {bienFiltre && bienDetail && (
              <div className="mb-8">
                <button
                  onClick={() => setBienOuvert(bienDetail)}
                  className="rounded-lg bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-ink-800"
                >
                  Voir le détail complet du bien →
                </button>
              </div>
            )}

            <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 px-8 py-6">
                <div>
                  <h2 className="font-serif text-lg">Évolution financière</h2>
                  <p className="text-sm text-ink-700/60">Revenus, charges, dépenses et net, mois par mois.</p>
                </div>
                <div className="flex gap-1 rounded-lg bg-stone-100 p-1">
                  {(
                    [
                      ["6mois", "6 derniers mois"],
                      ["12mois", "12 derniers mois"],
                      ["annee", "Année"],
                    ] as [PeriodeEvolution, string][]
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setPeriodeEvolution(key)}
                      className={`rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
                        periodeEvolution === key ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="px-8 py-6">
                {evolutionLoading ? (
                  <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>
                ) : evolution.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-700/60">Aucune donnée pour cette période.</p>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap gap-2">
                      {SERIES_EVOLUTION.map((s) => (
                        <button
                          key={s.key}
                          onClick={() => setSerieAffichee(s.key)}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                            serieAffichee === s.key ? "bg-ink-900 text-white" : "bg-stone-100 text-ink-700/60 hover:text-ink-900"
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${s.classe}`} />
                          {s.label}
                        </button>
                      ))}
                    </div>

                    <div className="mb-6 flex h-40 items-end gap-3">
                      {evolution.map((p) => {
                        const valeur = Number(p[serieAffichee]);
                        const hauteur = Math.max(4, (Math.abs(valeur) / maxAbsSerie) * 140);
                        const positif = valeur >= 0;
                        return (
                          <div key={`${p.annee}-${p.mois}`} className="flex flex-1 flex-col items-center gap-2">
                            <div className="flex h-full w-full items-end justify-center">
                              <div
                                title={`${p.libelle} — ${fmt(p[serieAffichee])}`}
                                style={{ height: `${hauteur}px` }}
                                className={`w-full max-w-[36px] rounded-t-md ${
                                  serieAffichee === "net" ? (positif ? "bg-sage-500" : "bg-brick-500") : SERIES_EVOLUTION.find((s) => s.key === serieAffichee)?.classe
                                }`}
                              />
                            </div>
                            <span className="text-center text-[11px] text-ink-700/50">{p.libelle}</span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-stone-50">
                          <tr>
                            {["Période", "Revenus", "Charges", "Dépenses", "Net"].map((h) => (
                              <th key={h} className="px-4 py-2 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {evolution.map((p) => (
                            <tr key={`${p.annee}-${p.mois}-row`} className="border-t border-stone-100">
                              <td className="px-4 py-2 text-sm capitalize">{p.libelle}</td>
                              <td className="px-4 py-2 text-sm text-sage-600">{fmt(p.revenus)}</td>
                              <td className="px-4 py-2 text-sm text-brick-600">{fmt(p.charges)}</td>
                              <td className="px-4 py-2 text-sm text-brick-600">{fmt(p.depenses)}</td>
                              <td className={`px-4 py-2 text-sm font-semibold ${Number(p.net) >= 0 ? "text-sage-600" : "text-brick-600"}`}>
                                {fmt(p.net)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
              <div className="border-b border-stone-200 px-8 py-6">
                <h2 className="font-serif text-lg">Revenus locatifs</h2>
                <p className="text-sm text-ink-700/60">Attendu comparé à encaissé, mois par mois — visualise l&apos;écart.</p>
              </div>
              <div className="px-8 py-6">
                {evolutionLoading ? (
                  <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>
                ) : evolution.length === 0 ? (
                  <p className="py-10 text-center text-sm text-ink-700/60">Aucune donnée pour cette période.</p>
                ) : (
                  <>
                    <div className="mb-3 flex gap-4 text-xs text-ink-700/60">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-stone-300" /> Attendu
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-sage-500" /> Encaissé
                      </span>
                    </div>
                    <div className="flex h-40 items-end gap-3">
                      {evolution.map((p) => {
                        const attendu = Number(p.revenus_attendus);
                        const encaisse = Number(p.revenus);
                        return (
                          <div key={`${p.annee}-${p.mois}-attendu`} className="flex flex-1 flex-col items-center gap-2">
                            <div className="flex h-full w-full items-end justify-center gap-1">
                              <div
                                title={`${p.libelle} — Attendu ${fmt(p.revenus_attendus)}`}
                                style={{ height: `${Math.max(4, (attendu / maxAttenduEncaisse) * 140)}px` }}
                                className="w-full max-w-[16px] rounded-t-md bg-stone-300"
                              />
                              <div
                                title={`${p.libelle} — Encaissé ${fmt(p.revenus)}`}
                                style={{ height: `${Math.max(4, (encaisse / maxAttenduEncaisse) * 140)}px` }}
                                className="w-full max-w-[16px] rounded-t-md bg-sage-500"
                              />
                            </div>
                            <span className="text-center text-[11px] text-ink-700/50">{p.libelle}</span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {bienOuvert && (
        <RentabiliteBienModal rentabilite={bienOuvert} annee={annee} mois={mois} onClose={() => setBienOuvert(null)} />
      )}
    </div>
  );
}

function Carte({
  label,
  value,
  icon: Icon,
  tone = "brass",
}: {
  label: string;
  value: string;
  icon: typeof Wallet;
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
          <p className="font-serif text-xl font-semibold">{value}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">{label}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function RepartitionCategories({
  titre,
  total,
  repartition,
}: {
  titre: string;
  total: string;
  repartition: Record<string, string>;
}) {
  const entrees = Object.entries(repartition).sort((a, b) => Number(b[1]) - Number(a[1]));

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <div className="mb-3 flex items-baseline justify-between">
        <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">{titre}</p>
        <p className="font-serif text-sm font-semibold">{fmt(total)}</p>
      </div>
      {entrees.length === 0 ? (
        <p className="text-sm text-ink-700/50">Aucune donnée pour le moment.</p>
      ) : (
        <div className="space-y-2">
          {entrees.map(([categorie, montant]) => {
            const part = Number(total) > 0 ? (Number(montant) / Number(total)) * 100 : 0;
            return (
              <div key={categorie}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="text-ink-700/70">{categorie}</span>
                  <span className="font-medium text-ink-900">{fmt(montant)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                  <div className="h-full rounded-full bg-brass-500" style={{ width: `${part}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

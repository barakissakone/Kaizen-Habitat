"use client";

import { useEffect, useState } from "react";
import {
  FileText,
  Send,
  Eye,
  Download,
  MapPin,
  Wallet,
  ShieldCheck,
  CalendarDays,
  Mail,
  Phone,
  CheckCircle2,
  RotateCw,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import Modal from "./Modal";
import DocumentsSection from "./DocumentsSection";
import DocumentViewerModal from "./DocumentViewerModal";
import type { ViewerDocument } from "./DocumentViewerModal";
import StatutEcheanceBadge from "./StatutEcheanceBadge";
import StatutEnvoiBadge from "./StatutEnvoiBadge";
import StatutCompteBadge from "./StatutCompteBadge";
import StatutIncidentBadge from "./StatutIncidentBadge";
import IncidentDetailModal from "./IncidentDetailModal";
import { RoomStatusBadge } from "@/components/kaizen/room-status-badge";
import type { LocataireItem, Contrat, EcheanceLoyer, Paiement, Recu, IncidentItem } from "./types";

type Onglet = "profil" | "loyers" | "documents" | "contrat" | "recus" | "incidents";

export default function LocataireDetailModal({
  locataire,
  onClose,
}: {
  locataire: LocataireItem;
  onClose: () => void;
}) {
  const [onglet, setOnglet] = useState<Onglet>("profil");

  return (
    <Modal title={`${locataire.prenom} ${locataire.nom}`} onClose={onClose} maxWidth="max-w-2xl">
      <div className="mb-4 flex items-center gap-2 text-sm text-ink-700/60">
        Statut du compte <StatutCompteBadge statut={locataire.statut_compte} />
      </div>

      <div className="mb-6 flex gap-1 rounded-lg bg-stone-100 p-1">
        {(
          [
            ["profil", "Profil"],
            ["loyers", "Loyers"],
            ["recus", "Reçus"],
            ["documents", "Documents"],
            ["contrat", "Contrat"],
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

      {onglet === "profil" && <OngletProfil locataire={locataire} />}
      {onglet === "loyers" && <OngletLoyers locataire={locataire} />}
      {onglet === "recus" && <OngletRecus locataire={locataire} />}
      {onglet === "documents" && <DocumentsSection locataireId={locataire.id} />}
      {onglet === "contrat" && <OngletContrat locataire={locataire} />}
      {onglet === "incidents" && <OngletIncidents locataire={locataire} />}
    </Modal>
  );
}

function OngletIncidents({ locataire }: { locataire: LocataireItem }) {
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [voirId, setVoirId] = useState<number | null>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locataire.id]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setIncidents(await api.get<IncidentItem[]>(`/incidents?locataire_id=${locataire.id}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les incidents.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}
      {incidents.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-ink-700/60">
          Aucun incident signalé par ce locataire.
        </p>
      ) : (
        <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
          {incidents.map((i) => (
            <button
              key={i.id}
              onClick={() => setVoirId(i.id)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-stone-50"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-700/50">{i.categorie}</p>
                <p className="truncate text-sm font-medium">{i.titre}</p>
                <p className="text-xs text-ink-700/50">{new Date(i.date_creation).toLocaleDateString("fr-FR")}</p>
              </div>
              <StatutIncidentBadge statut={i.statut} />
            </button>
          ))}
        </div>
      )}

      {voirId !== null && (
        <IncidentDetailModal incidentId={voirId} role="proprietaire" onClose={() => setVoirId(null)} onUpdated={load} />
      )}
    </div>
  );
}

function OngletProfil({ locataire }: { locataire: LocataireItem }) {
  const aDossierIdentite = locataire.date_naissance || locataire.lieu_naissance || locataire.nationalite;
  const aDossierBail =
    locataire.date_entree || locataire.date_debut_contrat || locataire.date_fin_contrat || locataire.date_debut_loyer;

  return (
    <div className="grid gap-6">
      <div>
        <h3 className="mb-3 font-serif text-base">Identité</h3>
        <div className="grid grid-cols-2 gap-4">
          <InfoRow label="Nom complet" value={`${locataire.prenom} ${locataire.nom}`} />
          <InfoRow icon={Mail} label="Email" value={locataire.email} />
          <InfoRow icon={Phone} label="Téléphone" value={locataire.telephone ?? "—"} />
          <InfoRow icon={CalendarDays} label="Locataire depuis" value={new Date(locataire.date_creation).toLocaleDateString("fr-FR")} />
          {aDossierIdentite && (
            <>
              <InfoRow
                icon={CalendarDays}
                label="Date de naissance"
                value={locataire.date_naissance ? new Date(locataire.date_naissance).toLocaleDateString("fr-FR") : "—"}
              />
              <InfoRow icon={MapPin} label="Lieu de naissance" value={locataire.lieu_naissance ?? "—"} />
              {locataire.nationalite && <InfoRow label="Nationalité" value={locataire.nationalite} />}
            </>
          )}
        </div>
      </div>

      <div>
        <h3 className="mb-3 font-serif text-base">Logement</h3>
        <div className="grid grid-cols-2 gap-4">
          <InfoRow icon={MapPin} label="Bien / Chambre" value={`${locataire.bien_nom} — Ch. ${locataire.chambre_numero}`} />
          <div className="rounded-xl bg-stone-50 p-4">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Statut de la chambre</p>
            <RoomStatusBadge statut={locataire.chambre_statut} />
          </div>
          <InfoRow
            icon={Wallet}
            label="Loyer mensuel"
            value={`${new Intl.NumberFormat("fr-FR").format(Number(locataire.loyer_mensuel))} €`}
          />
          <InfoRow
            icon={ShieldCheck}
            label="Caution"
            value={`${new Intl.NumberFormat("fr-FR").format(Number(locataire.caution))} €`}
          />
          {aDossierBail && (
            <>
              {locataire.date_entree && (
                <InfoRow
                  icon={CalendarDays}
                  label="Date d'entrée"
                  value={new Date(locataire.date_entree).toLocaleDateString("fr-FR")}
                />
              )}
              {locataire.date_debut_contrat && (
                <InfoRow
                  icon={CalendarDays}
                  label="Début du contrat"
                  value={new Date(locataire.date_debut_contrat).toLocaleDateString("fr-FR")}
                />
              )}
              {locataire.date_fin_contrat && (
                <InfoRow
                  icon={CalendarDays}
                  label="Fin du contrat"
                  value={new Date(locataire.date_fin_contrat).toLocaleDateString("fr-FR")}
                />
              )}
              {locataire.date_debut_loyer && (
                <InfoRow
                  icon={CalendarDays}
                  label="Début du loyer"
                  value={new Date(locataire.date_debut_loyer).toLocaleDateString("fr-FR")}
                />
              )}
            </>
          )}
        </div>
        {locataire.notes && (
          <div className="mt-4 rounded-xl bg-stone-50 p-4">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Autres informations</p>
            <p className="text-sm">{locataire.notes}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon?: typeof MapPin;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl bg-stone-50 p-4">
      <p className="mb-1 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wide text-ink-700/50">
        {Icon && <Icon className="h-3 w-3" />}
        {label}
      </p>
      <p className="text-sm font-medium">{value}</p>
    </div>
  );
}

function fmtMontant(montant: string): string {
  return `${new Intl.NumberFormat("fr-FR").format(Number(montant))} €`;
}

function OngletLoyers({ locataire }: { locataire: LocataireItem }) {
  const [echeances, setEcheances] = useState<EcheanceLoyer[]>([]);
  const [paiements, setPaiements] = useState<Paiement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locataire.id]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [e, p] = await Promise.all([
        api.get<EcheanceLoyer[]>(`/proprietaires/moi/locataires/${locataire.id}/loyers`),
        api.get<Paiement[]>(`/proprietaires/moi/locataires/${locataire.id}/paiements`),
      ]);
      setEcheances(e);
      setPaiements(p);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger l'historique des loyers.");
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  }

  return (
    <div className="grid gap-6">
      {error && (
        <div className="rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}

      <div>
        <h3 className="mb-3 font-serif text-base">Échéances</h3>
        {echeances.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-ink-700/60">
            Aucune échéance pour ce locataire.
          </p>
        ) : (
          <div className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200">
            {echeances.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <span className="capitalize text-ink-700/70">
                  {new Date(e.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                </span>
                <span className="text-ink-700/60">
                  {fmtMontant(e.montant_paye)} / {fmtMontant(e.montant_attendu)}
                </span>
                <StatutEcheanceBadge statut={e.statut} payeALavance={e.paye_a_lavance} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-3 font-serif text-base">Paiements reçus</h3>
        {paiements.length === 0 ? (
          <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm text-ink-700/60">
            Aucun paiement enregistré pour ce locataire.
          </p>
        ) : (
          <div className="divide-y divide-stone-200 overflow-hidden rounded-xl border border-stone-200">
            {paiements.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <span className="text-ink-700/70">{new Date(p.date_paiement).toLocaleDateString("fr-FR")}</span>
                <span className="font-medium">{fmtMontant(p.montant)}</span>
                <span className="rounded-full bg-stone-200 px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-700/70">
                  {p.mode_paiement}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function OngletRecus({ locataire }: { locataire: LocataireItem }) {
  const [recus, setRecus] = useState<Recu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [renvoiEnCoursId, setRenvoiEnCoursId] = useState<number | null>(null);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locataire.id]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      setRecus(await api.get<Recu[]>(`/recus/locataires/${locataire.id}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les reçus.");
    } finally {
      setLoading(false);
    }
  }

  async function renvoyer(recu: Recu) {
    setRenvoiEnCoursId(recu.id);
    setError("");
    try {
      const maj = await api.post<Recu>(`/recus/${recu.id}/renvoyer`);
      setRecus((prev) => prev.map((r) => (r.id === maj.id ? maj : r)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du renvoi du reçu.");
    } finally {
      setRenvoiEnCoursId(null);
    }
  }

  const viewerDocuments: ViewerDocument[] = recus.map((r) => ({
    id: r.id,
    label: r.numero_unique,
    name: `${r.numero_unique}.pdf`,
    source: {
      kind: "remote",
      fetchUrl: `/recus/${r.id}/telecharger?apercu=true`,
      downloadUrl: `/recus/${r.id}/telecharger`,
      mimeType: "application/pdf",
    },
  }));

  if (loading) {
    return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}

      {recus.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm text-ink-700/60">
          Aucun reçu pour le moment — un reçu est généré automatiquement à chaque paiement enregistré.
        </p>
      ) : (
        <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200">
          {recus.map((r, i) => (
            <div key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-ink-700/50">{r.numero_unique}</p>
                <p className="truncate text-sm font-medium capitalize">
                  {new Date(r.periode).toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
                </p>
                <p className="mt-0.5 text-xs text-ink-700/60">
                  {fmtMontant(r.montant_paye)} payé
                  {Number(r.montant_restant) > 0 && <> · {fmtMontant(r.montant_restant)} restant</>}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <StatutEnvoiBadge statut={r.statut_envoi} />
                <button
                  onClick={() => setViewerIndex(i)}
                  title="Voir"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-900/5 text-ink-700 transition-transform hover:scale-110 hover:bg-ink-900/10"
                >
                  <Eye className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => api.download(`/recus/${r.id}/telecharger`, `${r.numero_unique}.pdf`)}
                  title="Télécharger"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-sage-500 text-white transition-transform hover:scale-110 hover:bg-sage-600"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => renvoyer(r)}
                  disabled={renvoiEnCoursId === r.id}
                  title="Renvoyer par e-mail"
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600 disabled:opacity-50"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {viewerIndex !== null && (
        <DocumentViewerModal documents={viewerDocuments} initialIndex={viewerIndex} onClose={() => setViewerIndex(null)} />
      )}
    </div>
  );
}

function OngletContrat({ locataire }: { locataire: LocataireItem }) {
  const [contrats, setContrats] = useState<Contrat[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");

  useEffect(() => {
    load();
  }, [locataire.chambre_id]);

  async function load() {
    setLoading(true);
    try {
      const data = await api.get<Contrat[]>(`/contrats?chambre_id=${locataire.chambre_id}`);
      setContrats(data);
    } catch {
      setError("Impossible de charger les contrats existants.");
    } finally {
      setLoading(false);
    }
  }

  const contrat = contrats[0] ?? null;

  async function genererContrat() {
    setGenerating(true);
    setError("");
    setFlash("");
    try {
      const nouveau = await api.post<Contrat>("/contrats", { chambre_id: locataire.chambre_id });
      setContrats((prev) => [nouveau, ...prev]);
      setFlash("Contrat généré. Relisez-le avant de l'envoyer au locataire.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la génération du contrat.");
    } finally {
      setGenerating(false);
    }
  }

  async function voirContrat() {
    if (!contrat) return;
    try {
      await api.view(`/contrats/${contrat.id}/telecharger?apercu=true`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'aperçu.");
    }
  }

  async function envoyerContrat() {
    if (!contrat) return;
    setSending(true);
    setError("");
    setFlash("");
    try {
      const maj = await api.post<Contrat>(`/contrats/${contrat.id}/envoyer`);
      setContrats((prev) => [maj, ...prev.slice(1)]);
      setFlash(`Contrat envoyé à ${locataire.email}.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi du contrat.");
    } finally {
      setSending(false);
    }
  }

  async function archiverContrat() {
    if (!contrat) return;
    setArchiving(true);
    setError("");
    setFlash("");
    try {
      const maj = await api.post<Contrat>(`/contrats/${contrat.id}/archiver`);
      setContrats((prev) => [maj, ...prev.slice(1)]);
      setFlash("Contrat archivé.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'archivage du contrat.");
    } finally {
      setArchiving(false);
    }
  }

  if (loading) {
    return <p className="py-10 text-center text-sm text-ink-700/50">Chargement...</p>;
  }

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-4 py-2.5 text-sm font-medium text-brick-600">
          {error}
        </div>
      )}
      {flash && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border-l-4 border-sage-500 bg-sage-200/40 px-4 py-2.5 text-sm font-medium text-sage-600">
          <CheckCircle2 className="h-4 w-4" />
          {flash}
        </div>
      )}

      {!contrat ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center">
          <p className="mb-4 text-sm text-ink-700/60">Ce locataire ne possède pas encore de contrat.</p>
          <button
            onClick={genererContrat}
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
          >
            <FileText className="h-4 w-4" />
            {generating ? "Génération..." : "Générer le contrat de bail"}
          </button>
        </div>
      ) : (
        <div className="rounded-xl bg-stone-50 p-5">
          <div className="mb-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Contrat généré</p>
              <p className="flex items-center gap-1.5 font-medium text-sage-600">
                <CheckCircle2 className="h-4 w-4" /> {contrat.statut}
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Dernière génération</p>
              <p className="font-medium">{new Date(contrat.date_creation).toLocaleDateString("fr-FR")}</p>
            </div>
            <div className="col-span-2">
              <p className="font-mono text-[10px] uppercase tracking-wide text-ink-700/50">Envoyé au locataire</p>
              <p className="font-medium">
                {contrat.date_envoi
                  ? new Date(contrat.date_envoi).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })
                  : "Non"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={voirContrat}
              className="flex items-center gap-2 rounded-lg bg-ink-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-ink-800"
            >
              <Eye className="h-4 w-4" />
              Voir le contrat
            </button>
            <button
              onClick={envoyerContrat}
              disabled={sending}
              className="flex items-center gap-2 rounded-lg bg-brass-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brass-600 disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sending ? "Envoi..." : "Envoyer au locataire"}
            </button>
            {contrat.statut !== "Archivé" && (
              <button
                onClick={archiverContrat}
                disabled={archiving}
                className="flex items-center gap-2 rounded-lg bg-stone-200 px-4 py-2.5 text-sm font-semibold text-ink-900 hover:bg-stone-300 disabled:opacity-60"
              >
                {archiving ? "Archivage..." : "Archiver"}
              </button>
            )}
            <button
              onClick={genererContrat}
              disabled={generating}
              className="ml-auto text-xs font-semibold text-ink-700/60 hover:text-ink-900"
            >
              {generating ? "Génération..." : "Régénérer une nouvelle version"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

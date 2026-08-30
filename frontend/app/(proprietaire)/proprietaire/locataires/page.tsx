"use client";

import { useEffect, useMemo, useState } from "react";
import { UserPlus, CheckCircle2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import LocatairesTable from "@/components/proprietaire/LocatairesTable";
import InviteLocataireModal from "@/components/proprietaire/InviteLocataireModal";
import LocataireDetailModal from "@/components/proprietaire/LocataireDetailModal";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import PaiementFormModal from "@/components/proprietaire/PaiementFormModal";
import SearchInput from "@/components/proprietaire/SearchInput";
import type { LocataireItem, EcheanceLoyer, Paiement } from "@/components/proprietaire/types";

interface InvitationOut {
  code: string;
  nom: string;
  prenom: string;
  email: string;
}

export default function LocatairesPage() {
  const [locataires, setLocataires] = useState<LocataireItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [search, setSearch] = useState("");
  const [inviting, setInviting] = useState(false);
  const [viewing, setViewing] = useState<LocataireItem | null>(null);
  const [archiving, setArchiving] = useState<LocataireItem | null>(null);
  const [deleting, setDeleting] = useState<LocataireItem | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [ajouterLoyerPour, setAjouterLoyerPour] = useState<EcheanceLoyer | null>(null);
  const [renvoiEnCoursId, setRenvoiEnCoursId] = useState<number | null>(null);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<LocataireItem[]>("/proprietaires/moi/locataires");
      setLocataires(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos locataires.");
    } finally {
      setLoading(false);
    }
  }

  function handleInvited(invitation: InvitationOut, avertissements: string[]) {
    setInviting(false);
    setFlash(
      `Locataire créé avec succès. Une invitation contenant un code d'activation a été envoyée à son adresse email (${invitation.email}). Code : ${invitation.code}`
    );
    setError(avertissements.length > 0 ? `Certains justificatifs n'ont pas pu être enregistrés — ${avertissements.join(" ")}` : "");
    load();
  }

  async function handleAjouterLoyer(l: LocataireItem) {
    setError("");
    try {
      const aujourdhui = new Date();
      const echeances = await api.get<EcheanceLoyer[]>(
        `/proprietaires/moi/loyers?annee=${aujourdhui.getFullYear()}&mois=${aujourdhui.getMonth() + 1}`
      );
      const echeance = echeances.find((e) => e.locataire_id === l.id);
      if (!echeance) {
        setError("Impossible de préparer l'échéance de ce mois pour ce locataire.");
        return;
      }
      setAjouterLoyerPour(echeance);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger l'échéance de ce locataire.");
    }
  }

  function handlePaiementEnregistre(paiement: Paiement) {
    setAjouterLoyerPour(null);
    setFlash(`Paiement de ${new Intl.NumberFormat("fr-FR").format(Number(paiement.montant))} € enregistré.`);
  }

  async function handleRenvoyerInvitation(l: LocataireItem) {
    setRenvoiEnCoursId(l.id);
    setError("");
    try {
      await api.post(`/proprietaires/moi/locataires/${l.id}/renvoyer-invitation`);
      setFlash(`Invitation renvoyée à ${l.prenom} ${l.nom} (${l.email}).`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors du renvoi de l'invitation.");
    } finally {
      setRenvoiEnCoursId(null);
    }
  }

  async function confirmArchiver() {
    if (!archiving) return;
    setActionLoading(true);
    setActionError("");
    try {
      await api.post(`/proprietaires/moi/locataires/${archiving.id}/archiver`, {});
      setFlash(`${archiving.prenom} ${archiving.nom} a été archivé. Son historique reste conservé.`);
      setArchiving(null);
      load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Erreur lors de l'archivage.");
    } finally {
      setActionLoading(false);
    }
  }

  async function confirmSupprimer() {
    if (!deleting) return;
    setActionLoading(true);
    setActionError("");
    try {
      await api.delete(`/proprietaires/moi/locataires/${deleting.id}`);
      setFlash(`${deleting.prenom} ${deleting.nom} a été supprimé.`);
      setDeleting(null);
      load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
    } finally {
      setActionLoading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return locataires;
    return locataires.filter((l) =>
      [l.nom, l.prenom, l.email, l.bien_nom].some((v) => v.toLowerCase().includes(q))
    );
  }, [locataires, search]);

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Locataires</h1>
          <p className="text-sm text-ink-700/60">Gérez les locataires de vos biens</p>
        </div>
        <button
          onClick={() => setInviting(true)}
          className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brass-600"
        >
          <UserPlus className="h-4 w-4" />
          Nouveau locataire
        </button>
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

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Mes locataires</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {filtered.length}
              </span>
            </div>
            <SearchInput value={search} onChange={setSearch} placeholder="Rechercher un locataire..." />
          </div>

          <LocatairesTable
            locataires={filtered}
            loading={loading}
            hasSearch={search.trim().length > 0}
            onView={setViewing}
            onAjouterLoyer={handleAjouterLoyer}
            onRenvoyerInvitation={handleRenvoyerInvitation}
            renvoyerLoadingId={renvoiEnCoursId}
            onArchiver={setArchiving}
            onSupprimer={setDeleting}
          />
        </div>
      </div>

      {inviting && <InviteLocataireModal onClose={() => setInviting(false)} onInvited={handleInvited} />}

      {viewing && <LocataireDetailModal locataire={viewing} onClose={() => setViewing(null)} />}

      {ajouterLoyerPour && (
        <PaiementFormModal
          echeance={ajouterLoyerPour}
          onClose={() => setAjouterLoyerPour(null)}
          onEnregistre={handlePaiementEnregistre}
        />
      )}

      {archiving && (
        <ConfirmDeleteModal
          variant="archive"
          itemName={`${archiving.prenom} ${archiving.nom}`}
          message="Il disparaîtra de la liste des locataires actifs, sa chambre sera libérée pour un nouveau locataire, mais tout son historique (loyers, paiements, contrats, documents) restera conservé."
          loading={actionLoading}
          onConfirm={confirmArchiver}
          onClose={() => {
            setArchiving(null);
            setActionError("");
          }}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          variant="delete"
          itemName={`${deleting.prenom} ${deleting.nom}`}
          warning="Cette action est définitive. Si ce locataire a déjà des paiements, un contrat ou des documents enregistrés, la suppression sera refusée — archivez-le plutôt."
          loading={actionLoading}
          onConfirm={confirmSupprimer}
          onClose={() => {
            setDeleting(null);
            setActionError("");
          }}
        />
      )}

      {actionError && (archiving || deleting) && (
        <div className="fixed bottom-6 right-6 z-[60] max-w-sm rounded-lg border-l-4 border-brick-500 bg-white px-5 py-3 text-sm font-medium text-brick-600 shadow-xl">
          {actionError}
        </div>
      )}
    </div>
  );
}

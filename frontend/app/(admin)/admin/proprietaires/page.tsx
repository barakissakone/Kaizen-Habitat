"use client";

import { useEffect, useMemo, useState } from "react";
import { UserCog, MailPlus, Search, RotateCcw, XCircle, Pencil, UserX, UserCheck, Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import EditUserModal from "@/components/admin/EditUserModal";
import StatutProprietaireBadge, { statutProprietaire } from "@/components/admin/StatutProprietaireBadge";
import type { StatutProprietaire } from "@/components/admin/StatutProprietaireBadge";

interface Proprietaire {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  is_active: boolean;
  date_creation: string;
  archive_le: string | null;
}

interface Invitation {
  id: number;
  code: string;
  nom: string;
  prenom: string;
  email: string;
  utilisee: boolean;
  date_creation: string;
  date_expiration: string | null;
}

const FILTRES: { key: StatutProprietaire | "tous"; label: string }[] = [
  { key: "tous", label: "Tous" },
  { key: "ACTIF", label: "Actifs" },
  { key: "DESACTIVE", label: "Désactivés" },
  { key: "ARCHIVE", label: "Archivés" },
];

export default function ProprietairesPage() {
  const [proprietaires, setProprietaires] = useState<Proprietaire[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [search, setSearch] = useState("");
  const [statutFilter, setStatutFilter] = useState<StatutProprietaire | "tous">("tous");

  const [form, setForm] = useState({ nom: "", prenom: "", email: "", telephone: "" });
  const [inviteLoading, setInviteLoading] = useState(false);

  const [busyId, setBusyId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Proprietaire | null>(null);
  const [deactivating, setDeactivating] = useState<Proprietaire | null>(null);
  const [archiving, setArchiving] = useState<Proprietaire | null>(null);
  const [deleting, setDeleting] = useState<Proprietaire | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [props, invites] = await Promise.all([
        api.get<Proprietaire[]>("/admin/proprietaires"),
        api.get<Invitation[]>("/admin/invitations?type=proprietaire"),
      ]);
      setProprietaires(props);
      setInvitations(invites.filter((i) => !i.utilisee));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les propriétaires.");
    } finally {
      setLoading(false);
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteLoading(true);
    setError("");
    try {
      const invitation = await api.post<Invitation>("/admin/proprietaires/inviter", form);
      setFlash(`Invitation envoyée à ${form.prenom} ${form.nom} (${form.email}). Code : ${invitation.code}`);
      setForm({ nom: "", prenom: "", email: "", telephone: "" });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'envoi de l'invitation.");
    } finally {
      setInviteLoading(false);
    }
  }

  async function confirmDesactiver() {
    if (!deactivating) return;
    setActionLoading(true);
    setError("");
    try {
      await api.patch(`/admin/utilisateurs/${deactivating.id}/desactiver`);
      setFlash(`« ${deactivating.prenom} ${deactivating.nom} » a été désactivé. 🔴 Compte désactivé.`);
      setDeactivating(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la désactivation.");
    } finally {
      setActionLoading(false);
    }
  }

  async function reactiver(p: Proprietaire) {
    setBusyId(p.id);
    setError("");
    try {
      await api.patch(`/admin/utilisateurs/${p.id}/activer`);
      setFlash(`« ${p.prenom} ${p.nom} » a été réactivé.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la réactivation.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmArchiver() {
    if (!archiving) return;
    setActionLoading(true);
    setError("");
    try {
      await api.post(`/admin/utilisateurs/${archiving.id}/archiver`);
      setFlash(`« ${archiving.prenom} ${archiving.nom} » a été archivé.`);
      setArchiving(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'archivage.");
    } finally {
      setActionLoading(false);
    }
  }

  async function restaurer(p: Proprietaire) {
    setBusyId(p.id);
    setError("");
    try {
      await api.post(`/admin/utilisateurs/${p.id}/restaurer`);
      setFlash(`« ${p.prenom} ${p.nom} » a été restauré.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la restauration.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setActionLoading(true);
    setError("");
    try {
      await api.delete(`/admin/utilisateurs/${deleting.id}`);
      setFlash(`« ${deleting.prenom} ${deleting.nom} » a été supprimé.`);
      setDeleting(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
      setDeleting(null);
    } finally {
      setActionLoading(false);
    }
  }

  async function revoke(inv: Invitation) {
    setBusyId(inv.id);
    try {
      await api.post(`/admin/invitations/${inv.id}/revoquer`);
      setFlash(`Invitation de ${inv.prenom} ${inv.nom} révoquée.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la révocation.");
    } finally {
      setBusyId(null);
    }
  }

  async function regenerate(inv: Invitation) {
    setBusyId(inv.id);
    try {
      const updated = await api.post<Invitation>(`/admin/invitations/${inv.id}/regenerer-code`);
      setFlash(`Nouveau code pour ${inv.prenom} ${inv.nom} : ${updated.code}`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la régénération du code.");
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return proprietaires.filter((p) => {
      const matchesSearch = !q || [p.nom, p.prenom, p.email].some((v) => v.toLowerCase().includes(q));
      const matchesStatut = statutFilter === "tous" || statutProprietaire(p.is_active, p.archive_le) === statutFilter;
      return matchesSearch && matchesStatut;
    });
  }, [proprietaires, search, statutFilter]);

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between bg-paper px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Propriétaires</h1>
          <p className="text-sm text-ink-700/60">Administration des comptes propriétaires — pas de leur activité locative</p>
        </div>
      </header>

      <div className="px-10 py-8">
        {flash && (
          <div className="mb-6 flex items-center justify-between rounded-lg border-l-4 border-sage-500 bg-sage-200/40 px-5 py-3 text-sm font-medium text-sage-600">
            {flash}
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

        <div className="mb-8 rounded-2xl bg-white p-8 shadow-md">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brass-500/15 text-brass-600">
              <MailPlus className="h-5 w-5" />
            </div>
            <h2 className="font-serif text-lg">Inviter un propriétaire</h2>
          </div>
          <form onSubmit={handleInvite} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              required
              placeholder="Nom"
              value={form.nom}
              onChange={(e) => setForm((f) => ({ ...f, nom: e.target.value }))}
              className="input"
            />
            <input
              required
              placeholder="Prénom"
              value={form.prenom}
              onChange={(e) => setForm((f) => ({ ...f, prenom: e.target.value }))}
              className="input"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="input"
            />
            <input
              placeholder="Téléphone (optionnel)"
              value={form.telephone}
              onChange={(e) => setForm((f) => ({ ...f, telephone: e.target.value }))}
              className="input"
            />
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={inviteLoading}
                className="flex items-center gap-2 rounded-lg bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink-800 disabled:opacity-60"
              >
                <MailPlus className="h-4 w-4" />
                {inviteLoading ? "Envoi..." : "Envoyer l'invitation"}
              </button>
            </div>
          </form>
        </div>

        {invitations.length > 0 && (
          <div className="mb-8 overflow-hidden rounded-2xl bg-white shadow-md">
            <div className="border-b border-stone-200 px-8 py-6">
              <h2 className="font-serif text-lg">Invitations en attente</h2>
            </div>
            <table className="w-full">
              <thead className="bg-stone-50">
                <tr>
                  {["Invité", "Email", "Code", "Expire le", "Actions"].map((h) => (
                    <th
                      key={h}
                      className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                    <td className="px-8 py-4 font-medium">
                      {inv.prenom} {inv.nom}
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">{inv.email}</td>
                    <td className="px-8 py-4">
                      <span className="rounded-full bg-brass-500/15 px-3 py-1 font-mono text-[11px] text-brass-600">
                        🟠 {inv.code}
                      </span>
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">
                      {inv.date_expiration ? new Date(inv.date_expiration).toLocaleDateString("fr-FR") : "—"}
                    </td>
                    <td className="px-8 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => regenerate(inv)}
                          disabled={busyId === inv.id}
                          title="Régénérer le code"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-ink-900/5 text-ink-900 transition-transform hover:scale-110 hover:bg-ink-900/10 disabled:opacity-50"
                        >
                          <RotateCcw className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => revoke(inv)}
                          disabled={busyId === inv.id}
                          title="Révoquer"
                          className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500/10 text-brick-600 transition-transform hover:scale-110 hover:bg-brick-500/20 disabled:opacity-50"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl bg-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Comptes propriétaires</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {filtered.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1 rounded-lg bg-stone-100 p-1">
                {FILTRES.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setStatutFilter(key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statutFilter === key ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-700/40" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher un propriétaire..."
                  className="w-64 rounded-lg border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
                />
              </div>
            </div>
          </div>

          <table className="w-full">
            <thead className="bg-stone-50">
              <tr>
                {["Propriétaire", "Email", "Téléphone", "Statut", "Actions"].map((h) => (
                  <th
                    key={h}
                    className="px-8 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-wide text-ink-700/60"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-8 py-14 text-center text-sm text-ink-700/50">
                    Chargement...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-14 text-center text-sm text-ink-700/60">
                    {proprietaires.length === 0 ? "Aucun propriétaire pour le moment." : "Aucun résultat."}
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const archive = p.archive_le !== null;
                  return (
                    <tr key={p.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                      <td className="px-8 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-500/15 text-brass-600">
                            <UserCog className="h-5 w-5" />
                          </div>
                          <p className="font-medium">
                            {p.prenom} {p.nom}
                          </p>
                        </div>
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">{p.email}</td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">{p.telephone ?? "—"}</td>
                      <td className="px-8 py-4">
                        <StatutProprietaireBadge is_active={p.is_active} archive_le={p.archive_le} />
                      </td>
                      <td className="px-8 py-4">
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => setEditing(p)}
                            title="Modifier"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          {p.is_active ? (
                            <button
                              onClick={() => setDeactivating(p)}
                              title="Désactiver"
                              className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500/10 text-brick-600 transition-transform hover:scale-110 hover:bg-brick-500/20"
                            >
                              <UserX className="h-4 w-4" />
                            </button>
                          ) : (
                            !archive && (
                              <button
                                onClick={() => reactiver(p)}
                                disabled={busyId === p.id}
                                title="Réactiver"
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-200 text-sage-600 transition-transform hover:scale-110 hover:bg-sage-200/70 disabled:opacity-50"
                              >
                                <UserCheck className="h-4 w-4" />
                              </button>
                            )
                          )}
                          {archive ? (
                            <button
                              onClick={() => restaurer(p)}
                              disabled={busyId === p.id}
                              title="Restaurer"
                              className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-200 text-sage-600 transition-transform hover:scale-110 hover:bg-sage-200/70 disabled:opacity-50"
                            >
                              <ArchiveRestore className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => setArchiving(p)}
                              title="Archiver"
                              className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-200 text-ink-700 transition-transform hover:scale-110 hover:bg-stone-300"
                            >
                              <Archive className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setDeleting(p)}
                            title="Supprimer"
                            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <EditUserModal
          user={editing}
          onClose={() => setEditing(null)}
          onSaved={(updated) => {
            setProprietaires((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
            setFlash(`« ${updated.prenom} ${updated.nom} » a été mis à jour.`);
            setEditing(null);
          }}
        />
      )}

      {deactivating && (
        <ConfirmDeleteModal
          variant="archive"
          title="Confirmer la désactivation"
          itemName={`${deactivating.prenom} ${deactivating.nom}`}
          message="Êtes-vous sûr de vouloir désactiver ce compte ? Il ne pourra plus se connecter, mais aucune donnée ne sera supprimée (biens, locataires, contrats, paiements et historiques restent conservés)."
          loading={actionLoading}
          onConfirm={confirmDesactiver}
          onClose={() => setDeactivating(null)}
        />
      )}

      {archiving && (
        <ConfirmDeleteModal
          variant="archive"
          title="Confirmer l'archivage"
          itemName={`${archiving.prenom} ${archiving.nom}`}
          message="Ce compte ne sera plus considéré comme actif dans l'administration courante. Ses données restent conservées et il pourra être restauré à tout moment."
          loading={actionLoading}
          onConfirm={confirmArchiver}
          onClose={() => setArchiving(null)}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          variant="delete"
          itemName={`${deleting.prenom} ${deleting.nom}`}
          warning="Si ce compte possède encore des données associées (biens, locataires...), la suppression sera refusée — désactivez-le ou archivez-le plutôt."
          loading={actionLoading}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

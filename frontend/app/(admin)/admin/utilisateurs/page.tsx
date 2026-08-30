"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ShieldCheck, UserCog, User, UserCheck, UserX, Pencil, Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import EditUserModal from "@/components/admin/EditUserModal";
import StatutProprietaireBadge from "@/components/admin/StatutProprietaireBadge";

type Role = "admin" | "proprietaire" | "locataire";

interface Utilisateur {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  role: Role;
  is_active: boolean;
  date_creation: string;
  archive_le: string | null;
}

const ROLE_META: Record<Role, { label: string; icon: typeof User }> = {
  admin: { label: "Administrateur", icon: ShieldCheck },
  proprietaire: { label: "Propriétaire", icon: UserCog },
  locataire: { label: "Locataire", icon: User },
};

const ROLE_FILTERS: { key: Role | "tous"; label: string }[] = [
  { key: "tous", label: "Tous" },
  { key: "admin", label: "Administrateurs" },
  { key: "proprietaire", label: "Propriétaires" },
  { key: "locataire", label: "Locataires" },
];

export default function UtilisateursPage() {
  const [utilisateurs, setUtilisateurs] = useState<Utilisateur[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "tous">("tous");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [editing, setEditing] = useState<Utilisateur | null>(null);
  const [deactivating, setDeactivating] = useState<Utilisateur | null>(null);
  const [archiving, setArchiving] = useState<Utilisateur | null>(null);
  const [deleting, setDeleting] = useState<Utilisateur | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<Utilisateur[]>("/admin/utilisateurs");
      setUtilisateurs(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger les utilisateurs.");
    } finally {
      setLoading(false);
    }
  }

  // Toggle actif/inactif direct (sans confirmation) — réservé au compte
  // locataire : action générique de sécurité, jamais une action métier
  // (le propriétaire reste seul responsable de la gestion de ses locataires).
  async function toggleActiveLocataire(u: Utilisateur) {
    setBusyId(u.id);
    try {
      const endpoint = u.is_active ? "desactiver" : "activer";
      await api.patch(`/admin/utilisateurs/${u.id}/${endpoint}`);
      setFlash(`« ${u.prenom} ${u.nom} » a été ${u.is_active ? "désactivé" : "activé"}.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la mise à jour.");
    } finally {
      setBusyId(null);
    }
  }

  async function reactiverProprietaire(u: Utilisateur) {
    setBusyId(u.id);
    try {
      await api.patch(`/admin/utilisateurs/${u.id}/activer`);
      setFlash(`« ${u.prenom} ${u.nom} » a été réactivé.`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la réactivation.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDesactiver() {
    if (!deactivating) return;
    setActionLoading(true);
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

  async function confirmArchiver() {
    if (!archiving) return;
    setActionLoading(true);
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

  async function restaurerProprietaire(u: Utilisateur) {
    setBusyId(u.id);
    try {
      await api.post(`/admin/utilisateurs/${u.id}/restaurer`);
      setFlash(`« ${u.prenom} ${u.nom} » a été restauré.`);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return utilisateurs.filter((u) => {
      const matchesRole = roleFilter === "tous" || u.role === roleFilter;
      const matchesSearch = !q || [u.nom, u.prenom, u.email].some((v) => v.toLowerCase().includes(q));
      return matchesRole && matchesSearch;
    });
  }, [utilisateurs, roleFilter, search]);

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between bg-paper px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Utilisateurs</h1>
          <p className="text-sm text-ink-700/60">
            Tous les comptes de la plateforme — la gestion du dossier locataire reste réservée au propriétaire
          </p>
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

        <div className="overflow-hidden rounded-2xl bg-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Comptes</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {filtered.length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1 rounded-lg bg-stone-100 p-1">
                {ROLE_FILTERS.map(({ key, label }) => (
                  <button
                    key={key}
                    onClick={() => setRoleFilter(key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      roleFilter === key ? "bg-ink-900 text-white" : "text-ink-700/60 hover:text-ink-900"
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
                  placeholder="Rechercher..."
                  className="w-56 rounded-lg border border-stone-200 bg-stone-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-brass-500 focus:ring-2 focus:ring-brass-500/20"
                />
              </div>
            </div>
          </div>

          <table className="w-full">
            <thead className="bg-stone-50">
              <tr>
                {["Utilisateur", "Email", "Téléphone", "Rôle", "Statut", "Date de création", "Actions"].map((h) => (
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
                  <td colSpan={7} className="px-8 py-14 text-center text-sm text-ink-700/50">
                    Chargement...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-8 py-14 text-center text-sm text-ink-700/60">
                    Aucun utilisateur trouvé.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const meta = ROLE_META[u.role];
                  const RoleIcon = meta.icon;
                  const archive = u.archive_le !== null;
                  return (
                    <tr key={u.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                      <td className="px-8 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brass-500/15 text-brass-600">
                            <RoleIcon className="h-5 w-5" />
                          </div>
                          <p className="font-medium">
                            {u.prenom} {u.nom}
                          </p>
                        </div>
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">{u.email}</td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">{u.telephone ?? "—"}</td>
                      <td className="px-8 py-4 text-sm uppercase">{meta.label}</td>
                      <td className="px-8 py-4">
                        {u.role === "proprietaire" ? (
                          <StatutProprietaireBadge is_active={u.is_active} archive_le={u.archive_le} />
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`font-mono text-[11px] px-2.5 py-1 rounded-full ${
                                u.is_active ? "bg-sage-200 text-sage-600" : "bg-brick-200 text-brick-600"
                              }`}
                            >
                              {u.is_active ? "🟢 Actif" : "🔴 Inactif"}
                            </span>
                            {archive && (
                              <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-stone-200 text-ink-700/70">
                                🟡 Archivé
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-8 py-4 text-sm text-ink-700/70">
                        {new Date(u.date_creation).toLocaleDateString("fr-FR")}
                      </td>
                      <td className="px-8 py-4">
                        {u.role === "admin" ? (
                          <span className="text-xs text-ink-700/40">—</span>
                        ) : u.role === "locataire" ? (
                          // §8/§9 : aucune action métier — uniquement l'activation/désactivation
                          // générique du compte, jamais « voir le dossier », modifier, archiver ou supprimer.
                          <button
                            onClick={() => toggleActiveLocataire(u)}
                            disabled={busyId === u.id}
                            title={u.is_active ? "Désactiver" : "Activer"}
                            className={`flex h-9 w-9 items-center justify-center rounded-lg transition-transform hover:scale-110 disabled:opacity-50 ${
                              u.is_active
                                ? "bg-brick-500/10 text-brick-600 hover:bg-brick-500/20"
                                : "bg-sage-200 text-sage-600 hover:bg-sage-200/70"
                            }`}
                          >
                            {u.is_active ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                          </button>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => setEditing(u)}
                              title="Modifier"
                              className="flex h-9 w-9 items-center justify-center rounded-lg bg-brass-500 text-white transition-transform hover:scale-110 hover:bg-brass-600"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {u.is_active ? (
                              <button
                                onClick={() => setDeactivating(u)}
                                title="Désactiver"
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500/10 text-brick-600 transition-transform hover:scale-110 hover:bg-brick-500/20"
                              >
                                <UserX className="h-4 w-4" />
                              </button>
                            ) : (
                              !archive && (
                                <button
                                  onClick={() => reactiverProprietaire(u)}
                                  disabled={busyId === u.id}
                                  title="Réactiver"
                                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-200 text-sage-600 transition-transform hover:scale-110 hover:bg-sage-200/70 disabled:opacity-50"
                                >
                                  <UserCheck className="h-4 w-4" />
                                </button>
                              )
                            )}
                            {archive ? (
                              <button
                                onClick={() => restaurerProprietaire(u)}
                                disabled={busyId === u.id}
                                title="Restaurer"
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-sage-200 text-sage-600 transition-transform hover:scale-110 hover:bg-sage-200/70 disabled:opacity-50"
                              >
                                <ArchiveRestore className="h-4 w-4" />
                              </button>
                            ) : (
                              <button
                                onClick={() => setArchiving(u)}
                                title="Archiver"
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-stone-200 text-ink-700 transition-transform hover:scale-110 hover:bg-stone-300"
                              >
                                <Archive className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              onClick={() => setDeleting(u)}
                              title="Supprimer"
                              className="flex h-9 w-9 items-center justify-center rounded-lg bg-brick-500 text-white transition-transform hover:scale-110 hover:bg-brick-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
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
            setUtilisateurs((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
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
          message="Êtes-vous sûr de vouloir désactiver ce compte ? Il ne pourra plus se connecter, mais aucune donnée ne sera supprimée."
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
          itemName={`${deleting.prenom} ${deleting.nom}`}
          warning="Cette action est définitive. Réservée au compte propriétaire, et refusée s'il possède encore des données associées — désactivez-le ou archivez-le plutôt."
          loading={actionLoading}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

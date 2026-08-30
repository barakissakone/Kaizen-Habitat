"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Archive, Building2, DoorClosed, DoorOpen, CheckCircle2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { getName } from "@/lib/auth";
import BiensTable from "@/components/proprietaire/BiensTable";
import BienDetailModal from "@/components/proprietaire/BienDetailModal";
import BienFormModal from "@/components/proprietaire/BienFormModal";
import ChambresModal from "@/components/proprietaire/ChambresModal";
import ConfirmDeleteModal from "@/components/proprietaire/ConfirmDeleteModal";
import SearchInput from "@/components/proprietaire/SearchInput";
import type { Bien } from "@/components/proprietaire/types";

export default function BiensPage() {
  const [prenom, setPrenom] = useState("");
  const [biens, setBiens] = useState<Bien[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [search, setSearch] = useState("");

  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<Bien | null>(null);
  const [managingRooms, setManagingRooms] = useState<Bien | null>(null);
  const [archiving, setArchiving] = useState<Bien | null>(null);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [deleting, setDeleting] = useState<Bien | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => {
    setPrenom((getName() ?? "").split(" ")[0] || "");
    loadBiens();
  }, []);

  async function loadBiens() {
    setLoading(true);
    setError("");
    try {
      const data = await api.get<Bien[]>("/biens");
      setBiens(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos biens.");
    } finally {
      setLoading(false);
    }
  }

  function handleCreated(bien: Bien) {
    setCreating(false);
    setFlash(`« ${bien.nom} » a été ajouté à vos biens.`);
    loadBiens();
  }

  async function confirmArchive() {
    if (!archiving) return;
    setArchiveLoading(true);
    try {
      await api.post(`/biens/${archiving.id}/archiver`);
      setFlash(`« ${archiving.nom} » a été archivé. Retrouvez-le dans Archives.`);
      setArchiving(null);
      await loadBiens();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'archivage.");
      setArchiving(null);
    } finally {
      setArchiveLoading(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    try {
      await api.delete(`/biens/${deleting.id}`);
      setFlash(`« ${deleting.nom} » a été supprimé.`);
      setDeleting(null);
      await loadBiens();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de la suppression.");
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  }

  const stats = useMemo(() => {
    const totalChambres = biens.reduce((sum, b) => sum + b.nb_chambres, 0);
    const chambresLibres = biens.reduce((sum, b) => sum + b.nb_chambres_libres, 0);
    return { totalBiens: biens.length, totalChambres, chambresLibres };
  }, [biens]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return biens;
    return biens.filter((b) => [b.nom, b.ville, b.adresse].some((v) => (v ?? "").toLowerCase().includes(q)));
  }, [biens, search]);

  return (
    <div className="min-h-screen bg-neutral-50">
      <header className="sticky top-0 z-10 flex items-center justify-between bg-white px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">👋 Bienvenue, {prenom || "Propriétaire"} !</h1>
          <p className="text-sm text-ink-700/60">Gérez vos biens et leurs chambres</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/proprietaire/archives"
            className="flex items-center gap-2 rounded-lg bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink-800"
          >
            <Archive className="h-4 w-4" />
            Archives
          </Link>
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-2 rounded-lg bg-brass-500 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brass-600"
          >
            <Plus className="h-4 w-4" />
            Nouveau bien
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

        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
          <StatCard icon={Building2} label="Biens" value={stats.totalBiens} tone="brass" />
          <StatCard icon={DoorClosed} label="Chambres" value={stats.totalChambres} tone="sage" />
          <StatCard icon={DoorOpen} label="Chambres libres" value={stats.chambresLibres} tone="ink" />
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <div className="flex items-center gap-3">
              <h2 className="font-serif text-lg">Mes biens</h2>
              <span className="rounded-full bg-ink-900 px-3 py-1 font-mono text-[11px] text-white">
                {filtered.length}
              </span>
            </div>
            <SearchInput value={search} onChange={setSearch} placeholder="Rechercher un bien, une ville..." />
          </div>

          <BiensTable
            biens={filtered}
            loading={loading}
            hasSearch={search.trim().length > 0}
            onView={setViewing}
            onManageRooms={setManagingRooms}
            onArchive={setArchiving}
            onDelete={setDeleting}
          />
        </div>
      </div>

      {creating && <BienFormModal onClose={() => setCreating(false)} onCreated={handleCreated} />}

      {viewing && <BienDetailModal bien={viewing} onClose={() => setViewing(null)} />}

      {managingRooms && (
        <ChambresModal bien={managingRooms} onClose={() => setManagingRooms(null)} onChanged={loadBiens} />
      )}

      {archiving && (
        <ConfirmDeleteModal
          variant="archive"
          itemName={archiving.nom}
          message="Ce bien ne sera plus considéré comme actif. Ses chambres, locataires et historique restent conservés, et vous pourrez le restaurer depuis Archives."
          loading={archiveLoading}
          onConfirm={confirmArchive}
          onClose={() => setArchiving(null)}
        />
      )}

      {deleting && (
        <ConfirmDeleteModal
          itemName={deleting.nom}
          warning="Toutes ses chambres seront également supprimées. Cette action est irréversible — préférez l'archivage si ce bien a un historique."
          loading={deleteLoading}
          onConfirm={confirmDelete}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone = "brass",
}: {
  icon: typeof Building2;
  label: string;
  value: number;
  tone?: "brass" | "sage" | "ink";
}) {
  const toneStyles = {
    brass: "bg-brass-500 text-white",
    sage: "bg-sage-500 text-white",
    ink: "bg-ink-900 text-white",
  }[tone];

  return (
    <div className="rounded-2xl bg-white p-6 shadow-sm transition-transform hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div>
          <p className="font-serif text-2xl font-semibold">{value}</p>
          <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">{label}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

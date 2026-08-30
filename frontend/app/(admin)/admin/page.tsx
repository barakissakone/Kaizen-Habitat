"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { UserCog, UserCheck, UserX, Archive, MailPlus, Users, ArrowRight } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { getName } from "@/lib/auth";

interface DashboardAdmin {
  nb_proprietaires: number;
  nb_proprietaires_actifs: number;
  nb_proprietaires_desactives: number;
  nb_proprietaires_archives: number;
  utilisateurs_actifs: number;
  invitations_en_attente: number;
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

export default function AdminDashboard() {
  const [prenom, setPrenom] = useState("");
  const [stats, setStats] = useState<DashboardAdmin | null>(null);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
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
      const [dash, invites] = await Promise.all([
        api.get<DashboardAdmin>("/admin/dashboard"),
        api.get<Invitation[]>("/admin/invitations?type=proprietaire"),
      ]);
      setStats(dash);
      setInvitations(invites.filter((i) => !i.utilisee).slice(0, 5));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger le tableau de bord.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <header className="sticky top-0 z-10 flex items-center justify-between bg-paper px-10 py-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-medium">Bienvenue{prenom ? `, ${prenom}` : ""} 👋</h1>
          <p className="text-sm text-ink-700/60">Vue d&apos;ensemble de la plateforme Kaizen Habitat</p>
        </div>
        <Link
          href="/admin/proprietaires"
          className="flex items-center gap-2 rounded-lg bg-ink-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-ink-800"
        >
          <MailPlus className="h-4 w-4" />
          Inviter un propriétaire
        </Link>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        <div className="mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard icon={UserCog} label="Propriétaires" value={stats?.nb_proprietaires ?? "—"} tone="ink" />
          <StatCard icon={UserCheck} label="Propriétaires actifs" value={stats?.nb_proprietaires_actifs ?? "—"} tone="sage" />
          <StatCard icon={UserX} label="Propriétaires désactivés" value={stats?.nb_proprietaires_desactives ?? "—"} tone="brick" />
          <StatCard icon={Archive} label="Propriétaires archivés" value={stats?.nb_proprietaires_archives ?? "—"} tone="brass" />
          <StatCard icon={Users} label="Utilisateurs actifs" value={stats?.utilisateurs_actifs ?? "—"} tone="sage" />
          <StatCard icon={MailPlus} label="Invitations en attente" value={stats?.invitations_en_attente ?? "—"} tone="brass" />
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-8 py-6">
            <h2 className="font-serif text-lg">Invitations propriétaires en attente</h2>
            <Link href="/admin/proprietaires" className="flex items-center gap-1.5 text-sm font-semibold text-brass-600">
              Gérer les propriétaires <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <table className="w-full">
            <thead className="bg-stone-50">
              <tr>
                {["Invité", "Email", "Code", "Expire le"].map((h) => (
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
                  <td colSpan={4} className="px-8 py-14 text-center text-sm text-ink-700/50">
                    Chargement...
                  </td>
                </tr>
              ) : invitations.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-8 py-14 text-center text-sm text-ink-700/60">
                    Aucune invitation en attente.
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => (
                  <tr key={inv.id} className="border-t border-stone-200 transition-colors hover:bg-stone-50">
                    <td className="px-8 py-4 font-medium">
                      {inv.prenom} {inv.nom}
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">{inv.email}</td>
                    <td className="px-8 py-4">
                      <span className="rounded-full bg-brass-500/15 px-3 py-1 font-mono text-[11px] text-brass-600">
                        {inv.code}
                      </span>
                    </td>
                    <td className="px-8 py-4 text-sm text-ink-700/70">
                      {inv.date_expiration ? new Date(inv.date_expiration).toLocaleDateString("fr-FR") : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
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
  icon: typeof UserCog;
  label: string;
  value: string | number;
  tone?: "brass" | "sage" | "ink" | "brick";
}) {
  const toneStyles = {
    brass: "bg-brass-500/15 text-brass-600",
    sage: "bg-sage-200 text-sage-600",
    ink: "bg-ink-900/10 text-ink-900",
    brick: "bg-brick-200 text-brick-600",
  }[tone];

  return (
    <div className="rounded-2xl bg-white p-6 shadow-md transition-transform hover:-translate-y-0.5">
      <div className="mb-4 flex items-start justify-between">
        <div>
          <p className="text-2xl font-semibold">{value}</p>
          <p className="font-mono text-[11px] uppercase tracking-wide text-ink-700/50">{label}</p>
        </div>
        <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

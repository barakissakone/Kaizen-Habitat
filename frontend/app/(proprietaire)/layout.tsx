"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Building2,
  Users,
  FileText,
  CreditCard,
  Banknote,
  Receipt,
  AlertTriangle,
  Wallet,
  ReceiptEuro,
  PieChart,
  Bell,
  Archive,
  LogOut,
} from "lucide-react";
import { getName, clearSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { Notification } from "@/components/proprietaire/types";

const NAV = [
  { href: "/proprietaire", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/proprietaire/rentabilite", label: "Rentabilité", icon: PieChart },
  { href: "/proprietaire/biens", label: "Biens & chambres", icon: Building2 },
  { href: "/proprietaire/locataires", label: "Locataires", icon: Users },
  { href: "/proprietaire/loyers", label: "Loyers", icon: Banknote },
  { href: "/proprietaire/contrats", label: "Contrats", icon: FileText },
  { href: "/proprietaire/paiements", label: "Paiements", icon: CreditCard },
  { href: "/proprietaire/recus", label: "Reçus", icon: Receipt },
  { href: "/proprietaire/incidents", label: "Incidents", icon: AlertTriangle },
  { href: "/proprietaire/charges", label: "Charges & factures", icon: ReceiptEuro },
  { href: "/proprietaire/depenses", label: "Dépenses", icon: Wallet },
  { href: "/proprietaire/notifications", label: "Notifications", icon: Bell },
  { href: "/proprietaire/archives", label: "Archives", icon: Archive },
];

export default function ProprietaireLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [name, setName] = useState<string | null>(null);
  const [nonLues, setNonLues] = useState(0);

  useEffect(() => {
    setName(getName());
    api
      .get<Notification[]>("/notifications")
      .then((data) => setNonLues(data.filter((n) => !n.lu).length))
      .catch(() => {});
  }, [pathname]);

  function handleLogout() {
    clearSession();
    router.push("/connexion");
  }

  const initials = (name ?? "P")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-stone-50">
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col bg-ink-900 text-white">
        <div className="flex items-center gap-2 border-b border-white/10 px-6 py-6">
          <Building2 className="h-5 w-5 text-brass-300" />
          <h2 className="font-serif text-lg">Kaizen Habitat</h2>
        </div>

        <div className="flex items-center gap-3 border-b border-white/10 px-6 py-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brass-500/20 font-serif text-brass-300">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{name ?? "Propriétaire"}</p>
            <p className="text-xs text-white/50">Propriétaire</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          <ul>
            {NAV.map(({ href, label, icon: Icon }) => {
              const active = pathname === href;
              return (
                <li key={href}>
                  <Link
                    href={href}
                    className={`flex items-center gap-3 border-l-4 px-6 py-3 text-sm transition-colors ${
                      active
                        ? "border-brass-500 bg-white/10 text-white"
                        : "border-transparent text-white/70 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                    {href === "/proprietaire/notifications" && nonLues > 0 && (
                      <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-brick-500 px-1.5 font-mono text-[10px] font-semibold text-white">
                        {nonLues}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="border-t border-white/10 p-3">
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm text-white/70 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            Déconnexion
          </button>
        </div>
      </aside>

      <div className="pl-64">{children}</div>
    </div>
  );
}

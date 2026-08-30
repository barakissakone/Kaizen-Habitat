"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, UserCog, Users, ShieldCheck, LogOut } from "lucide-react";
import { getName, clearSession } from "@/lib/auth";

const NAV = [
  { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/admin/proprietaires", label: "Propriétaires", icon: UserCog },
  { href: "/admin/utilisateurs", label: "Utilisateurs", icon: Users },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    setName(getName());
  }, []);

  function handleLogout() {
    clearSession();
    router.push("/connexion");
  }

  const initials = (name ?? "A")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-stone-50">
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col bg-ink-900 text-white">
        <div className="flex items-center gap-2 border-b border-white/10 px-6 py-6">
          <ShieldCheck className="h-5 w-5 text-brass-300" />
          <h2 className="font-serif text-lg">Kaizen Habitat</h2>
        </div>

        <div className="flex items-center gap-3 border-b border-white/10 px-6 py-5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brass-500/20 font-serif text-brass-300">
            {initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{name ?? "Administrateur"}</p>
            <p className="text-xs text-white/50">Administrateur</p>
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

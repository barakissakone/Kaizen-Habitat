"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, Circle, CheckCheck, RotateCcw, Settings2 } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import type { CanalPreference, Notification, NotificationPreferences } from "@/components/proprietaire/types";

type Filtre = "tous" | "non_lues" | "lues";

const CATEGORIE_LABELS: Record<string, string> = {
  loyers: "Loyers",
  factures: "Factures",
  incidents: "Incidents",
  contrats: "Contrats",
  locataires: "Locataires",
};

const ONGLETS: { value: Filtre; label: string }[] = [
  { value: "tous", label: "Toutes" },
  { value: "non_lues", label: "Non lues" },
  { value: "lues", label: "Lues" },
];

export default function NotificationsView({
  title,
  subtitle,
  categories,
}: {
  title: string;
  subtitle: string;
  categories: (keyof NotificationPreferences)[];
}) {
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filtre, setFiltre] = useState<Filtre>("tous");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showPrefs, setShowPrefs] = useState(false);
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [prefsSaving, setPrefsSaving] = useState(false);

  useEffect(() => {
    load(filtre);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtre]);

  async function load(f: Filtre) {
    setLoading(true);
    setError("");
    try {
      setNotifications(await api.get<Notification[]>(`/notifications?statut=${f}`));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible de charger vos notifications.");
    } finally {
      setLoading(false);
    }
  }

  async function marquerLu(n: Notification) {
    if (n.lu) return;
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, lu: true } : x)));
    try {
      await api.post(`/notifications/${n.id}/lu`);
    } catch {
      // best-effort
    }
  }

  async function marquerNonLu(n: Notification, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, lu: false } : x)));
    try {
      await api.post(`/notifications/${n.id}/non-lu`);
    } catch {
      // best-effort
    }
  }

  async function toutMarquerLu() {
    setNotifications((prev) => prev.map((x) => ({ ...x, lu: true })));
    try {
      await api.post("/notifications/lu-toutes");
    } catch {
      // best-effort
    }
    load(filtre);
  }

  async function ouvrirPreferences() {
    setShowPrefs((v) => !v);
    if (!prefs) {
      try {
        setPrefs(await api.get<NotificationPreferences>("/notifications/preferences"));
      } catch {
        // silencieux : le panneau restera sur "Chargement..." si ça échoue
      }
    }
  }

  async function togglePref(categorie: keyof NotificationPreferences, canal: keyof CanalPreference) {
    if (!prefs) return;
    const nouvelles: NotificationPreferences = {
      ...prefs,
      [categorie]: { ...prefs[categorie], [canal]: !prefs[categorie][canal] },
    };
    setPrefs(nouvelles);
    setPrefsSaving(true);
    try {
      await api.put<NotificationPreferences>("/notifications/preferences", { [categorie]: nouvelles[categorie] });
    } catch {
      setPrefs(prefs); // revert
    } finally {
      setPrefsSaving(false);
    }
  }

  const nonLues = notifications.filter((n) => !n.lu).length;

  return (
    <div>
      <header className="sticky top-0 z-10 bg-white px-10 py-6 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-medium">{title}</h1>
            <p className="text-sm text-ink-700/60">{subtitle}</p>
          </div>
          <button
            onClick={ouvrirPreferences}
            className="flex shrink-0 items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm text-ink-700/70 transition-colors hover:bg-stone-50"
          >
            <Settings2 className="h-4 w-4" />
            Préférences
          </button>
        </div>
      </header>

      <div className="px-10 py-8">
        {error && (
          <div className="mb-6 rounded-lg border-l-4 border-brick-500 bg-brick-200/40 px-5 py-3 text-sm font-medium text-brick-600">
            {error}
          </div>
        )}

        {showPrefs && (
          <div className="mb-6 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-1 font-serif text-lg">Préférences de notifications</h2>
            <p className="mb-4 text-sm text-ink-700/60">
              Choisissez, par catégorie, si vous voulez être notifié dans l&apos;application et/ou par e-mail.
            </p>
            {!prefs ? (
              <p className="text-sm text-ink-700/50">Chargement...</p>
            ) : (
              <div className="divide-y divide-stone-100">
                {categories.map((cat) => (
                  <div key={cat} className="flex items-center justify-between gap-4 py-3">
                    <span className="text-sm font-medium">{CATEGORIE_LABELS[cat] ?? cat}</span>
                    <div className="flex items-center gap-5 text-sm text-ink-700/70">
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={prefs[cat].app}
                          onChange={() => togglePref(cat, "app")}
                          disabled={prefsSaving}
                        />
                        Application
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={prefs[cat].email}
                          onChange={() => togglePref(cat, "email")}
                          disabled={prefsSaving}
                        />
                        E-mail
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="flex gap-1 rounded-lg bg-stone-200/60 p-1">
            {ONGLETS.map((o) => (
              <button
                key={o.value}
                onClick={() => setFiltre(o.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  filtre === o.value ? "bg-white text-ink-900 shadow-sm" : "text-ink-700/60 hover:text-ink-900"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
          {nonLues > 0 && (
            <button
              onClick={toutMarquerLu}
              className="flex items-center gap-2 text-sm font-medium text-brass-600 hover:text-brass-700"
            >
              <CheckCheck className="h-4 w-4" />
              Tout marquer comme lu
            </button>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
          {loading ? (
            <p className="px-8 py-14 text-center text-sm text-ink-700/50">Chargement...</p>
          ) : notifications.length === 0 ? (
            <div className="px-8 py-14 text-center">
              <Bell className="mx-auto mb-3 h-8 w-8 text-ink-700/20" />
              <p className="text-sm text-ink-700/60">
                {filtre === "non_lues"
                  ? "Aucune notification non lue."
                  : filtre === "lues"
                    ? "Aucune notification lue."
                    : "Aucune notification pour le moment."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {notifications.map((n) => {
                const contenu = (
                  <div className={`flex items-start gap-4 px-8 py-5 transition-colors ${n.lu ? "" : "bg-brass-500/5"}`}>
                    <span className="mt-1.5 shrink-0">
                      {!n.lu && <Circle className="h-2 w-2 fill-brass-500 text-brass-500" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm ${n.lu ? "font-medium text-ink-900" : "font-semibold text-ink-900"}`}>
                        {n.titre}
                      </p>
                      <p className="mt-0.5 text-sm text-ink-700/60">{n.message}</p>
                      <p className="mt-1.5 text-xs text-ink-700/40">
                        {new Date(n.date_creation).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}
                      </p>
                    </div>
                    {n.lu && (
                      <button
                        onClick={(e) => marquerNonLu(n, e)}
                        title="Marquer comme non lu"
                        className="shrink-0 rounded-lg p-1.5 text-ink-700/30 transition-colors hover:bg-ink-900/5 hover:text-ink-700"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                );
                return n.lien ? (
                  <Link key={n.id} href={n.lien} onClick={() => marquerLu(n)} className="block hover:bg-stone-50">
                    {contenu}
                  </Link>
                ) : (
                  <button key={n.id} onClick={() => marquerLu(n)} className="block w-full text-left hover:bg-stone-50">
                    {contenu}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

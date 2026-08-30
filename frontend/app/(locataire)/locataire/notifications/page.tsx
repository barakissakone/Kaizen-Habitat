"use client";

import NotificationsView from "@/components/proprietaire/NotificationsView";

export default function NotificationsPage() {
  return (
    <NotificationsView
      title="Notifications"
      subtitle="Nouveaux reçus, documents et mises à jour de votre dossier"
      categories={["loyers", "incidents", "contrats"]}
    />
  );
}

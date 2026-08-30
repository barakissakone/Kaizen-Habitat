"use client";

import NotificationsView from "@/components/proprietaire/NotificationsView";

export default function NotificationsPage() {
  return (
    <NotificationsView
      title="Notifications"
      subtitle="Loyers en retard, incidents, dossiers et contrats qui nécessitent votre attention"
      categories={["loyers", "factures", "incidents", "contrats", "locataires"]}
    />
  );
}

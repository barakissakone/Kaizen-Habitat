"""Notifications & Automatisations : petit utilitaire partagé pour formater un
montant en euros sans décimales inutiles (« 400 € », jamais « 400.00 € »),
repris du motif déjà utilisé dans recu_service/locataires avant cette
section — centralisé ici pour éviter de le dupliquer dans chaque nouveau
point d'appel (verification_service, paiement_service, incident_service)."""
from decimal import Decimal


def formater_montant(valeur: Decimal) -> str:
    return f"{valeur:,.0f}".replace(",", " ") + " €"

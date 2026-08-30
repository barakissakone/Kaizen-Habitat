"""Schéma du tableau de bord propriétaire (§1 : vue de gestion, pas un CRUD)."""
from decimal import Decimal

from pydantic import BaseModel


class ActionATraiterOut(BaseModel):
    type: str  # loyer_retard | paiement_partiel | document_manquant | contrat_a_envoyer | incident | incident_urgent | compte_en_attente | facture_a_payer | facture_en_retard
    titre: str
    description: str
    lien: str


class TableauDeBordOut(BaseModel):
    annee: int
    mois: int

    nb_biens: int
    nb_chambres: int
    nb_chambres_occupees: int
    nb_chambres_disponibles: int
    nb_locataires: int
    nb_locataires_en_attente: int

    loyers_attendus: Decimal
    loyers_encaisses: Decimal
    loyers_restants: Decimal

    nb_payes: int
    nb_partiels: int
    nb_en_retard: int

    nb_dossiers_incomplets: int
    nb_contrats_en_attente: int
    nb_incidents_ouverts: int
    nb_incidents_urgents: int
    nb_incidents_en_cours: int

    charges_du_mois: Decimal
    montant_factures_a_payer: Decimal
    montant_factures_en_retard: Decimal
    depenses_du_mois: Decimal
    revenu_net_estime: Decimal

    a_traiter: list[ActionATraiterOut]

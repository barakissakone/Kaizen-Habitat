"""Schémas Pydantic — Rentabilité & pilotage financier.

Principe (voir app/services/rentabilite_service.py pour le détail des calculs) :
  REVENUS  = loyers réellement ENCAISSÉS (jamais le montant attendu)
  CHARGES  = factures (Facture) du bien sur la période, archivées incluses
  DÉPENSES = dépenses ponctuelles (Depense) du bien sur la période
  NET      = REVENUS - CHARGES - DÉPENSES
  PERFORMANCE NETTE = NET / REVENUS ATTENDUS (0 si aucun revenu attendu)
"""
from decimal import Decimal

from pydantic import BaseModel


class LoyerEnRetardOut(BaseModel):
    """Pilotage & rentabilité §12 : ligne de la section "À surveiller"."""

    echeance_id: int
    locataire_id: int
    locataire_nom: str
    locataire_prenom: str
    bien_id: int
    bien_nom: str
    chambre_numero: str
    montant_restant: Decimal
    jours_retard: int


class RentabiliteBienOut(BaseModel):
    bien_id: int
    bien_nom: str

    nb_chambres: int
    nb_chambres_occupees: int
    nb_chambres_libres: int
    nb_chambres_indisponibles: int

    revenus_attendus: Decimal
    revenus_encaisses: Decimal
    loyers_restants: Decimal
    charges: Decimal
    depenses: Decimal
    revenu_net: Decimal

    taux_occupation: Decimal
    taux_encaissement: Decimal
    performance_nette: Decimal

    montant_en_retard: Decimal
    nb_loyers_en_retard: int

    charges_par_categorie: dict[str, Decimal]
    depenses_par_categorie: dict[str, Decimal]


class RentabiliteGlobaleOut(BaseModel):
    annee: int
    mois: int
    nb_biens: int

    revenus_attendus: Decimal
    revenus_encaisses: Decimal
    loyers_restants: Decimal
    charges: Decimal
    depenses: Decimal
    revenu_net: Decimal

    taux_occupation: Decimal
    taux_encaissement: Decimal
    performance_nette: Decimal

    montant_en_retard: Decimal
    nb_loyers_en_retard: int

    charges_par_categorie: dict[str, Decimal]
    depenses_par_categorie: dict[str, Decimal]

    biens: list[RentabiliteBienOut]
    loyers_en_retard: list[LoyerEnRetardOut]


class EvolutionPeriodeOut(BaseModel):
    annee: int
    mois: int
    libelle: str
    revenus_attendus: Decimal
    revenus: Decimal
    charges: Decimal
    depenses: Decimal
    net: Decimal

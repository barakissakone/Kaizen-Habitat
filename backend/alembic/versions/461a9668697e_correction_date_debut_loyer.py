"""correction date debut loyer

Revision ID: 461a9668697e
Revises: c00da2ed04f9
Create Date: 2026-08-30 16:03:48.005823

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '461a9668697e'
down_revision: Union[str, None] = 'c00da2ed04f9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

premier_loyer_mode_enum = postgresql.ENUM(
    'mois_suivant', 'mois_complet', 'prorata', name='premierloyermodeenum'
)


def upgrade() -> None:
    premier_loyer_mode_enum.create(op.get_bind(), checkfirst=True)

    op.add_column('users', sa.Column('date_debut_loyer', sa.Date(), nullable=True))
    op.add_column(
        'users',
        sa.Column(
            'premier_loyer_mode',
            postgresql.ENUM('mois_suivant', 'mois_complet', 'prorata', name='premierloyermodeenum', create_type=False),
            nullable=False,
            server_default='mois_suivant',
        ),
    )
    op.alter_column('users', 'premier_loyer_mode', server_default=None)

    op.add_column('invitations', sa.Column('date_debut_loyer', sa.Date(), nullable=True))
    op.add_column(
        'invitations',
        sa.Column(
            'premier_loyer_mode',
            postgresql.ENUM('mois_suivant', 'mois_complet', 'prorata', name='premierloyermodeenum', create_type=False),
            nullable=True,
        ),
    )

    # Correction de données §12 : avant le rétro-remplissage, supprime les
    # échéances fantômes générées par l'ancien bug (obtenir_ou_creer_echeance
    # sans aucune borne de départ — n'importe quel mois consulté par le
    # propriétaire créait une échéance "En retard" même pour des périodes
    # antérieures à l'emménagement du locataire, ce qui est impossible par
    # construction : personne ne doit de loyer avant sa date d'entrée).
    #
    # Portée strictement limitée et vérifiée manuellement sur les données
    # réelles de ce projet avant application (voir rapport de section) :
    # - periode strictement antérieure au mois de date_entree (donc avant
    #   même l'emménagement — jamais un mois "limite") ;
    # - ET aucun paiement réel alloué dessus (vérifié via paiement_affectations).
    # Toute échéance avec ne serait-ce qu'un centime réellement payé est
    # explicitement exclue et ne sera jamais supprimée par cette migration.
    conn = op.get_bind()
    conn.execute(sa.text("""
        DELETE FROM echeances_loyer e
        USING users u
        WHERE u.id = e.locataire_id
          AND u.role = 'locataire'
          AND u.date_entree IS NOT NULL
          AND e.periode < date_trunc('month', u.date_entree)::date
          AND NOT EXISTS (
              SELECT 1 FROM paiement_affectations pa WHERE pa.echeance_id = e.id
          )
    """))

    # Rétro-remplissage : ne touche jamais un vrai paiement ni une échéance
    # existante restante (ce backfill ne fait QUE poser date_debut_loyer, il
    # ne crée ni ne modifie aucune EcheanceLoyer/Paiement). Priorité :
    # 1) la période de la plus ancienne échéance restante pour ce locataire
    #    (après nettoyage ci-dessus) — garantit qu'aucun historique légitime
    #    ne se retrouve exclu par le nouveau garde-fou dans loyer_service ;
    # 2) sinon le 1er jour du mois de sa date d'entrée ;
    # 3) sinon le 1er jour du mois de la création de son compte.
    conn.execute(sa.text("""
        UPDATE users u
        SET date_debut_loyer = COALESCE(
            (
                SELECT date_trunc('month', MIN(e.periode))::date
                FROM echeances_loyer e
                WHERE e.locataire_id = u.id
            ),
            date_trunc('month', u.date_entree)::date,
            date_trunc('month', u.date_creation)::date
        )
        WHERE u.role = 'locataire' AND u.date_debut_loyer IS NULL
    """))


def downgrade() -> None:
    op.drop_column('invitations', 'premier_loyer_mode')
    op.drop_column('invitations', 'date_debut_loyer')
    op.drop_column('users', 'premier_loyer_mode')
    op.drop_column('users', 'date_debut_loyer')
    premier_loyer_mode_enum.drop(op.get_bind(), checkfirst=True)

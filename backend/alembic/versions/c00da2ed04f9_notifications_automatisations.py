"""notifications automatisations

Revision ID: c00da2ed04f9
Revises: c206cfd29301
Create Date: 2026-08-28 23:19:42.976775

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c00da2ed04f9'
down_revision: Union[str, None] = 'c206cfd29301'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('notifications', sa.Column('cle_dedup', sa.String(length=150), nullable=True))
    op.create_index(op.f('ix_notifications_cle_dedup'), 'notifications', ['cle_dedup'], unique=True)

    op.add_column(
        'users',
        sa.Column('preferences_notifications', sa.JSON(), nullable=False, server_default='{}'),
    )

    op.drop_column('echeances_loyer', 'notification_retard_envoyee')


def downgrade() -> None:
    op.add_column(
        'echeances_loyer',
        sa.Column('notification_retard_envoyee', sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.alter_column('echeances_loyer', 'notification_retard_envoyee', server_default=None)

    op.drop_column('users', 'preferences_notifications')

    op.drop_index(op.f('ix_notifications_cle_dedup'), table_name='notifications')
    op.drop_column('notifications', 'cle_dedup')

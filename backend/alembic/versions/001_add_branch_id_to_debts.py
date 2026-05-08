"""Add branch_id to debts table

Revision ID: 001
Revises: 
Create Date: 2026-04-16 14:30:00.000000

"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '001'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Add branch_id column to debts table
    op.add_column('debts', sa.Column('branch_id', sa.String(), nullable=True))
    # Add foreign key constraint
    op.create_foreign_key('fk_debts_branch_id', 'debts', 'branches', ['branch_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    # Drop foreign key and column
    op.drop_constraint('fk_debts_branch_id', 'debts', type_='foreignkey')
    op.drop_column('debts', 'branch_id')

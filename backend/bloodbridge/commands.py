import os

import click

from .auth import hash_password
from .models import User, db


def add_admin(email, password, name="Administrator"):
    if len(password) < 12:
        raise click.ClickException("Use at least 12 characters for an administrator password.")
    db.session.add(User(role="admin", email=email.strip().lower(), name=name, password_hash=hash_password(password)))
    db.session.commit()


def register(app):
    @app.cli.command("create-admin")
    @click.option("--email", prompt=True)
    @click.password_option()
    def create_admin(email, password):
        """Create an administrator account."""
        add_admin(email, password)
        click.echo("Administrator created.")


def admin_from_environment():
    """For hosts without a shell: ADMIN_EMAIL and ADMIN_PASSWORD create the first administrator."""
    email, password = os.environ.get("ADMIN_EMAIL"), os.environ.get("ADMIN_PASSWORD")
    if email and password and not User.query.filter_by(role="admin", demo=False).first():
        add_admin(email, password)

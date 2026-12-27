"""BloodBridge API: donors, hospitals, blood requests and stock."""
import os

from flask import Flask, jsonify
from flask_cors import CORS
from sqlalchemy.exc import SQLAlchemyError
from werkzeug.exceptions import HTTPException

from .models import db


def database_url():
    url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL")
    if not url:
        # A serverless host has no lasting disk, so never fall back to a local file there.
        return None if os.environ.get("VERCEL") else "sqlite:///bloodbridge.db"
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url


def create_app(config=None):
    app = Flask(__name__)
    url = database_url()
    app.config.update(
        SQLALCHEMY_DATABASE_URI=url or "sqlite://",
        SQLALCHEMY_ENGINE_OPTIONS={"pool_pre_ping": True},
        DATABASE_READY=url is not None,
        DEMO=os.environ.get("DEMO") == "1",
        MAX_CONTENT_LENGTH=16 * 1024,
        ORIGINS=os.environ.get("FRONTEND_ORIGIN", "http://localhost:3000").split(","),
    )
    app.config.update(config or {})
    app.json.sort_keys = False
    CORS(app, resources={r"/api/*": {"origins": app.config["ORIGINS"]}}, allow_headers=["Authorization", "Content-Type"])
    db.init_app(app)

    from . import insight, public  # noqa: F401  they add their routes to the same blueprint
    from .routes import api
    app.register_blueprint(api)
    from .commands import register
    register(app)

    if app.config["DATABASE_READY"]:
        with app.app_context():
            try:
                from .demo import prepare
                prepare(app)
            except SQLAlchemyError:
                app.logger.exception("Database unavailable at start-up")

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    @app.errorhandler(SQLAlchemyError)
    def database_error(error):
        db.session.rollback()
        app.logger.exception("Database error")
        return jsonify(error="The database is not available. Please try again shortly."), 503

    @app.after_request
    def headers(response):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    return app

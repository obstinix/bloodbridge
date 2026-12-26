import os

import bcrypt
import pytest

from bloodbridge import create_app
from bloodbridge.commands import add_admin
from bloodbridge.models import db

PASSWORD = "correct horse battery"
_gensalt = bcrypt.gensalt
bcrypt.gensalt = lambda: _gensalt(4)  # real hashing, at the lowest cost, to keep the tests quick


class Client:
    def __init__(self, app, token=None):
        self.http, self.token = app.test_client(), token

    def __call__(self, method, path, body=None):
        headers = {"Authorization": f"Bearer {self.token}"} if self.token else {}
        r = self.http.open("/api" + path, method=method, json=body, headers=headers)
        return r.status_code, r.get_json(silent=True)


@pytest.fixture
def app(tmp_path):
    # CI sets TEST_DATABASE_URL to run the same tests on PostgreSQL.
    url = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path / 'test.db'}"
    app = create_app({"SQLALCHEMY_DATABASE_URI": url, "DATABASE_READY": True, "DEMO": False})
    with app.app_context():
        db.drop_all()
        db.create_all()
        add_admin("admin@example.com", PASSWORD)
        db.session.remove()
        yield app
        db.session.remove()
        db.engine.dispose()


@pytest.fixture
def anyone(app):
    return Client(app)


def donor_body(n=1, **over):
    return {"role": "donor", "name": f"Donor {n}", "email": f"donor{n}@example.com", "phone": "98765 43210", "city": "Pune", "password": PASSWORD,
            "blood_group": "O-", "sex": "male", "birth_date": "1994-05-02", "consent": True, **over}


@pytest.fixture
def join(app):
    count = iter(range(1, 1000))

    def donor(**over):
        status, body = Client(app)("POST", "/register", donor_body(next(count), **over))
        assert status == 201, body
        return Client(app, body["token"])
    return donor


@pytest.fixture
def admin(app):
    return Client(app, Client(app)("POST", "/login", {"email": "admin@example.com", "password": PASSWORD})[1]["token"])


@pytest.fixture
def hospital(app, admin):
    body = {"role": "hospital", "name": "Test Hospital", "email": "h@example.com", "phone": "9876543210", "city": "Mumbai", "password": PASSWORD}
    client = Client(app, Client(app)("POST", "/register", body)[1]["token"])
    admin("POST", f"/hospitals/{admin('GET', '/admin')[1]['hospitals'][0]['id']}/verify")
    return client

"""The real API on a fresh, temporary demo database."""
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
folder = tempfile.mkdtemp()
os.environ.update(DATABASE_URL=f"sqlite:///{Path(folder, 'e2e.db').as_posix()}", DEMO="1", FRONTEND_ORIGIN="http://localhost:4180")

from bloodbridge import create_app  # noqa: E402

create_app().run(port=5055, threaded=True)

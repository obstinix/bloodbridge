"""Vercel entry point for the BloodBridge API."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from bloodbridge import create_app  # noqa: E402

app = create_app()

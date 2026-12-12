"""Test database setup.

Uses CARBONBOQ_TEST_DATABASE_URL when set (PostgreSQL in CI), otherwise a throwaway
SQLite file. The schema is built by running the real Alembic migrations.
"""

import os
import tempfile
from collections.abc import Iterator
from pathlib import Path

_TMP = tempfile.mkdtemp(prefix="carbonboq-test-")
os.environ["CARBONBOQ_DATABASE_URL"] = os.environ.get(
    "CARBONBOQ_TEST_DATABASE_URL", f"sqlite:///{Path(_TMP) / 'test.db'}"
)

import pytest  # noqa: E402
from alembic.config import Config  # noqa: E402
from sqlalchemy import Engine, MetaData  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from alembic import command  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.db import get_engine, get_sessionmaker  # noqa: E402
from app.seed import seed_reference_data  # noqa: E402

BACKEND = Path(__file__).resolve().parent.parent


def _reset_and_migrate(engine: Engine) -> None:
    meta = MetaData()
    meta.reflect(bind=engine)
    meta.drop_all(bind=engine)
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "alembic"))
    with engine.begin() as conn:
        cfg.attributes["connection"] = conn
        command.upgrade(cfg, "head")


@pytest.fixture(scope="session")
def engine() -> Engine:
    get_settings.cache_clear()
    get_engine.cache_clear()
    get_sessionmaker.cache_clear()
    eng = get_engine()
    _reset_and_migrate(eng)
    with get_sessionmaker()() as session:
        seed_reference_data(session)
    return eng


@pytest.fixture
def session(engine: Engine) -> Iterator[Session]:
    with get_sessionmaker()() as s:
        yield s

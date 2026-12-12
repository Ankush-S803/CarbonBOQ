from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BACKEND_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="CARBONBOQ_", env_file=".env", extra="ignore")

    database_url: str = f"sqlite:///{BACKEND_DIR / 'carbonboq.db'}"
    cors_origins: str = "http://localhost:3000"
    # "tfidf" (default, no key needed) or "embeddings" (needs sentence-transformers installed)
    matcher: str = "tfidf"
    embedding_model: str = "all-MiniLM-L6-v2"
    max_upload_mb: int = 10
    samples_dir: Path = REPO_DIR / "samples"

    @field_validator("database_url")
    @classmethod
    def _use_psycopg_driver(cls, url: str) -> str:
        """Hosts such as Render hand out ``postgres://`` or ``postgresql://`` URLs;
        SQLAlchemy needs the driver named, and this app uses psycopg 3."""
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url[len(prefix) :]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()

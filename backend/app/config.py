from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field, field_validator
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
    # Gemini assist: off unless a key is set. Plain GEMINI_* names are accepted too.
    gemini_api_key: str = Field(
        "", validation_alias=AliasChoices("CARBONBOQ_GEMINI_API_KEY", "GEMINI_API_KEY")
    )
    gemini_model: str = Field(
        "gemini-2.5-flash", validation_alias=AliasChoices("CARBONBOQ_GEMINI_MODEL", "GEMINI_MODEL")
    )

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

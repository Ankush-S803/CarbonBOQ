from functools import lru_cache
from pathlib import Path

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


@lru_cache
def get_settings() -> Settings:
    return Settings()

FROM python:3.13-slim
WORKDIR /srv/backend
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
COPY samples/ /srv/samples/
ENV CARBONBOQ_SAMPLES_DIR=/srv/samples
EXPOSE 8000
# PORT is set by hosts such as Render; 8000 locally and in docker compose.
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

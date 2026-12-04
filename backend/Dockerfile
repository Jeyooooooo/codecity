FROM python:3.14-slim-trixie

# git downloads the repositories, and tokei counts their lines. tini is a small first process that
# cleans up after git when an analysis is stopped.
RUN apt-get update \
    && apt-get install --yes --no-install-recommends git tini tokei \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CACHE_DIR=/data/cache \
    TEMP_DIR=/data/clones

WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app

# The app handles files from strangers, so it doesn't run as root and can only write to /data.
RUN useradd --system --no-create-home app && mkdir /data && chown app /data
USER app

# Render says which port to use. "exec" lets the server receive the signal to shut down.
ENTRYPOINT ["tini", "--"]
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

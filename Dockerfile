# Official Python image; static files are served by Python's built-in
# HTTP server (python3 -m http.server). Intended for local networks only.
FROM python:3.13-slim
LABEL org.opencontainers.image.title="days-since" \
      org.opencontainers.image.description="Live Counter showing the time elapsed since a configurable date"
# Application files (config/config.json is only a default; mount your own
# configuration over /www/config/config.json, see docker-compose.yaml for an example.)
COPY app/ /www/
RUN chmod -R a+rX /www
WORKDIR /www
CMD ["python3", "-m", "http.server", "80"]

# Official Python image; static files are served by Python's built-in
# HTTP server (python3 -m http.server). Intended for local networks only.
FROM python:3.13-slim
LABEL org.opencontainers.image.title="days-since" \
      org.opencontainers.image.description="Live Counter showing the time elapsed since a configurable date"
COPY app/ /www/
RUN chmod -R a+rX /www
WORKDIR /www
CMD ["python3", "-m", "http.server", "80"]

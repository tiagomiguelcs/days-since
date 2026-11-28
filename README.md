# Days Since Live Counter

A static web application (HTML + CSS + JavaScript, with no dependencies) that displays a counter of the time elapsed since a configurable date and time. It is served by Python's built-in HTTP server (`python3 -m http.server`) inside a Docker container and is configured through a `config.json` file mounted into the container.

> **Note:** Python's `http.server` is intended for simple use only. This application is
> designed for self-hosting on a local network and should not be exposed directly to the
> Internet.

## Configuration (`config.json`)

```json
{
  "message": "Message displayed above the counter",
  "datetime": "10/10/2026 12:00",
  "timezone": "Europe/Lisbon",
  "language": "pt"
}
```

| Field      | Required | Description                                                                                  |
|------------|----------|----------------------------------------------------------------------------------------------|
| `message`  | No       | Message displayed above the counter. Default: `No incidents since:`                         |
| `datetime` | Yes      | Start date and time, in `DD/MM/YYYY HH:MM` format (24-hour clock). Seconds are optional (`HH:MM:SS`). |
| `timezone` | No       | IANA time zone in which the date is interpreted. If empty, the browser's time zone is used. |
| `language` | No       | Language of the labels (`pt` or `en`). Default: `pt`.                                       |

Notes:
- The field `datatime` is accepted as an alias of `datetime`.
- If the date has not yet been reached, the remaining time is shown (in orange).
- Invalid dates (e.g. `31/02/2026`), or a malformed or missing `config.json`, result in an
  error message on the page.
- The page checks `config.json` every 60 seconds and reloads automatically whenever the
  file changes; there is no need to restart the container.

## Deployment
```bash
docker build -t days-since .
docker run -d -p 8080:80 -v "$(pwd)/config.json:/www/config.json:ro" days-since
```
or
```bash
cd app
python3 -m http.server 8080
```
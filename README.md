# Days Since Live Counter

A static web application (HTML + CSS + JavaScript, with no dependencies) that displays one
or more counters of the time elapsed since configurable dates and times. It is served by
Python's built-in HTTP server (`python3 -m http.server`) inside a Docker container and is
configured through a `config/config.json` file, whose `config` folder is mounted into the
container.

![Days Since Live Counter](screenshot.png)

> **Note:** Python's `http.server` is intended for simple use only. This application is
> designed for self-hosting on a local network and should not be exposed directly to the
> Internet.

## Configuration (`config/config.json`)

```json
{
  "counters": [
    { "message": "The Countfather", "datetime": "24/03/1972 14:46" },
    { "message": "Count Fiction", "datetime": "14/10/1994 12:00" }
  ],
  "timezone": "Europe/Lisbon",
  "language": "en"
}
```

| Field                 | Required | Description                                                                                  |
|-----------------------|----------|----------------------------------------------------------------------------------------------|
| `counters`            | Yes      | List of counters to display, in the order given.                                             |
| `counters[].message`  | No       | Message displayed above the counter. Default: empty (no message is shown).                   |
| `counters[].datetime` | Yes      | Start date and time, in `DD/MM/YYYY HH:MM` format (24-hour clock). Seconds are optional (`HH:MM:SS`). |
| `timezone`            | No       | IANA time zone in which all dates are interpreted. If empty, the browser's time zone is used. |
| `language`            | No       | Language of the labels (`pt` or `en`). Default: `pt`.                                        |

Notes:
- Invalid dates (e.g. `31/02/2026`), or a malformed or missing `config/config.json`, result
  in an error message on the page. A counter with an invalid date does not prevent the
  remaining counters from being displayed.
- The page checks `config/config.json` every 5 seconds and reloads automatically whenever
  the file changes; there is no need to restart the container.

## Deployment

### Docker Compose

```bash
docker compose up -d --build
```

The application is then available at <http://localhost:6979>, the port defined in
`docker-compose.yaml` (or at `http://<machine-IP>:7979` from other computers on the local
network).

### Docker (without Compose)

```bash
docker build -t days-since .
docker run -d -p 8080:80 -v "$(pwd)/config:/www/config:ro" days-since
```

The `:ro` suffix mounts the configuration folder as read-only. The application is then
available at <http://localhost:8080>.

### Without Docker (local testing only)

From the root of the project:

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080/app/>. The page loads its configuration from
`/config/config.json`, which is why the server must be started from the project root.

> **Warning:** this serves the entire project folder, including `.git`. Use it for local
> testing only, never on a shared network.

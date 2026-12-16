# Stitchgrade sync server

An optional, self-hosted place to keep Stitchgrade patterns in sync between
browsers — yours, or yours and your tech editor's. One file, no dependencies.

```bash
STITCHGRADE_TOKEN=choose-a-long-secret STITCHGRADE_DATA=./data node server.js
```

Then open **Settings → Sync** in Stitchgrade and enter the server URL and the token.

| Variable             | Default  | Meaning                                                 |
| -------------------- | -------- | ------------------------------------------------------- |
| `STITCHGRADE_TOKEN`  | —        | Bearer token clients must send (required)               |
| `STITCHGRADE_DATA`   | `./data` | Directory for pattern files (one JSON file per pattern) |
| `STITCHGRADE_ORIGIN` | `*`      | Allowed CORS origin, e.g. `https://you.github.io`       |
| `PORT`               | `8787`   | Port to listen on                                       |

With Docker:

```bash
docker build -t stitchgrade-sync apps/sync-server
docker run -p 8787:8787 -e STITCHGRADE_TOKEN=secret -v stitchgrade:/data stitchgrade-sync
```

Run it behind HTTPS (a reverse proxy such as Caddy does this in one line) so
the token is never sent in the clear.

## Protocol

| Method | Path               | Body / response                                        |
| ------ | ------------------ | ------------------------------------------------------ |
| GET    | `/healthz`         | `{ ok, version }` (no token needed)                    |
| GET    | `/v1/patterns`     | `[{ id, rev, updatedAt, deletedAt }]`                  |
| GET    | `/v1/patterns/:id` | the pattern                                            |
| PUT    | `/v1/patterns/:id` | the pattern; `409` with the stored copy if it is newer |

Clients merge on conflict (newest content wins, comments are combined) and
retry with a higher `rev`. Deleted patterns travel as tombstones (`deletedAt`).

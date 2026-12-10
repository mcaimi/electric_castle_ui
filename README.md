# Electric Castle Web Console

Web UI for one or more electric_castle managers: a React/shadcn single-page app that shows the
whole fleet at a glance (every instance on every node, status breakdown, aggregated GPU
resources), lets you drill into a single node to manage its GPUs, instances, runtimes,
events and API keys, and manage AI gateways — exposing electric_castle instances or external
OpenAI-compatible servers as endpoints, publishing model aliases, minting scoped gateway API
keys, inspecting usage and registering MCP servers.

![UI Screenshot](assets/ui.png)

## Architecture

```
 browser ──── same origin ────▶  web server  ──────────▶  electric_castle_ctrlplane  ──▶  electric_castle (node A)
  (SPA)      /         → static   (ctrlplane     /ui-api/   (FastAPI BFF, holds the     ──▶  electric_castle (node B)
             /ui-api/… → proxy     or nginx)                 backend API keys)          ──▶  …
```

- **The browser never talks to electric_castle directly.** The SPA only calls `/ui-api/...` on
  its own origin. [electric_castle_ctrlplane](https://github.com/mcaimi/electric_castle_ctrlplane) proxies those calls
  to the configured backends and injects each backend's API key server-side, so no key ever
  reaches the browser.
- **One UI, many backends and gateways.** `GET /ui-api/backends` lists the configured managers
  with their reachability and key scopes. Per-node calls go to
  `/ui-api/backends/{id}/api/v1/...`, which mirrors the electric_castle REST API one-to-one.
  The same pattern covers AI gateways: `GET /ui-api/gateways` lists them, and their admin
  calls go to `/ui-api/gateways/{id}/admin/...`, where the control plane injects the
  gateway's admin key server-side.
- **Static build.** `npm run build` produces a plain `web/dist` folder (hashed assets plus
  `index.html`). Anything that serves static files and proxies `/ui-api/` can host it.
  Unknown paths must fall back to `index.html`, because routing happens on the client.

### Frontend layout (`web/src`)

| Directory | Contents |
|---|---|
| `app/` | Router (TanStack Router), query/theme providers, error boundaries, and the shared section shell (layout + sidebar) used by the node and gateway areas |
| `api/` | `openapi-fetch` client per backend and per gateway, TanStack Query hooks, types generated from the OpenAPI specs (`schema.d.ts`, `gateway-schema.d.ts`) |
| `features/` | One folder per page: `fleet` (home), `dashboard`, `gpus`, `instances`, `runtimes`, `events`, `api-keys`, `gateways` (endpoints, models, keys, usage, MCP servers) |
| `components/ui/` | Vendored shadcn/ui components (Radix + Tailwind). Everything is local, with no runtime CDN or remote fonts |
| `components/viz/`, `components/` | Charts and meters, plus shared building blocks (status badges, tables, page header, dialog and form chrome) |
| `lib/` | Pure, unit-tested helpers: formatting, status styles, fleet aggregation, GPU memory maths, placement, polling cadences |

### Data flow

- **Polling, not push.** TanStack Query polls each resource: the fleet overview every 10s,
  summaries and GPUs every 5s, instance lists every 3s, and an instance every 2s while it is
  changing state. Pages that show the same resource share one cache entry, so moving between
  views does not refetch.
- **Events are pulled incrementally.** The client keeps the last seen event id and pages
  forward from it, keeping the newest 1,000 events in memory.
- **Permissions follow key scopes.** `/ui-api/backends` reports each key's scopes
  (`read`, `write`, `admin`). The UI hides actions the key cannot perform: no create, edit,
  start or stop without `write`, and no API-key management or unmasked runtime env without
  `admin`. Nodes that are unreachable or lack `read` are skipped in fleet-wide views.
- **Code splitting.** The fleet page ships in the entry chunk. Every per-node page is loaded
  on demand.

### Routes

| Path | Page |
|---|---|
| `/` | Fleet: all instances across nodes, status breakdown, nodes, aggregated resources |
| `/b/{backend}` | Node dashboard |
| `/b/{backend}/gpus`, `/gpus/{uuid}` | GPUs and per-GPU detail |
| `/b/{backend}/instances`, `/new`, `/{ref}`, `/{ref}/edit` | Instances: list, create, detail (overview, metrics, logs, runs, events), edit |
| `/b/{backend}/runtimes`, `/runtimes/{name}` | Runtime profiles |
| `/b/{backend}/events` | Node event log |
| `/b/{backend}/api-keys` | API key management (admin) |
| `/g` | All configured AI gateways |
| `/g/{gateway}` | Gateway overview |
| `/g/{gateway}/endpoints` | Upstream endpoints: add OpenAI-compatible servers, discover models, expose electric_castle instances |
| `/g/{gateway}/models` | Published model aliases and pricing |
| `/g/{gateway}/keys` | Gateway API keys with model and MCP grants |
| `/g/{gateway}/usage` | Usage by key, model and day |
| `/g/{gateway}/mcp` | MCP servers and tool grants |

## Deploy

Every deployment needs a running **electric_castle_ctrlplane** with one `[[backends]]` entry
per manager (see its `config.example.toml` and README). There are two ways to serve the UI.

> **Security:** the control plane does not authenticate users. Anyone who can reach the UI
> acts with the scopes of the configured backend keys. Expose it only on a trusted network,
> or put an authenticating reverse proxy (OAuth2 proxy, SSO gateway, mTLS) in front of it.
> Use keys with only the scopes you need, for example `read` for a view-only console.

### Option 1: served by the control plane (single process)

The simplest setup: the control plane serves both the static UI and `/ui-api`.

```bash
# here
cd web && npm ci && npm run build          # writes web/dist

# in electric_castle_ctrlplane
cp config.example.toml config.toml
#   [server]
#   host   = "0.0.0.0"                       # 127.0.0.1 keeps it local-only
#   port   = 8900
#   ui_dir = "../electric_castle_ui/web/dist"
export EC_LOCAL_KEY=ec_xxxxxxxx_...         # referenced by api_key_env
uv run ec-ctrlplane check-config
uv run ec-ctrlplane serve                   # UI and API on http://<host>:8900
```

To upgrade the UI, rebuild `web/dist`. The control plane serves the new files without a
restart, and `index.html` always points at the current hashed assets.

### Option 2: container image (nginx in front of the control plane)

The UI ships as its own image, so it can be scaled and upgraded separately from the
control plane.

```bash
podman build -t ec-ui -f Containerfile .
podman run -d --name ec-ui -p 8080:8080 \
  -e EC_CTRLPLANE_URL=http://ctrlplane:8900 ec-ui
```

- Two-stage build: Node builds `web/dist`, then a Debian image serves it with nginx on
  **:8080**. Override the base images with `--build-arg NODE_IMAGE=...` and
  `--build-arg RUNTIME_IMAGE=...`.
- nginx proxies `/ui-api/` to `$EC_CTRLPLANE_URL`: scheme, host and port only, with no path or
  trailing slash. The host must resolve when the container starts. Leave `server.ui_dir`
  unset in the control plane, because it then only serves the API.
- The control plane must listen on an address the container can reach. Set
  `host = "0.0.0.0"` in its `[server]` section, or run both on a shared network.
- Runs as an unprivileged user and writes only to `/tmp`, so it works under arbitrary UIDs
  (OpenShift `restricted` SCC) and with a read-only root filesystem when `/tmp` is writable.
- `GET /healthz` answers locally with `{"status":"ok"}` for liveness and readiness probes.
- Hashed assets are cached for a year and `index.html` is never cached, so a rolling update
  takes effect on the next page load.

Example with a shared network. The `ec-ctrlplane` image is built from the Containerfile in
electric_castle_ctrlplane:

```bash
(cd ../electric_castle_ctrlplane && podman build -t ec-ctrlplane -f Containerfile .)
podman network create ec
podman run -d --name ctrlplane --network ec \
  -v ./config.toml:/config/config.toml:ro,Z -e EC_CTRLPLANE_CONFIG=/config/config.toml \
  -e EC_LOCAL_KEY=ec_xxxxxxxx_... ec-ctrlplane
podman run -d --name ec-ui --network ec -p 8080:8080 \
  -e EC_CTRLPLANE_URL=http://ctrlplane:8900 ec-ui
```

Kubernetes / OpenShift sketch:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ec-ui
spec:
  replicas: 2
  selector:
    matchLabels: { app: ec-ui }
  template:
    metadata:
      labels: { app: ec-ui }
    spec:
      containers:
        - name: ec-ui
          image: registry.example.com/ec-ui:latest
          ports: [{ containerPort: 8080 }]
          env:
            - name: EC_CTRLPLANE_URL
              value: http://ec-ctrlplane:8900      # Service of the control plane
          readinessProbe: { httpGet: { path: /healthz, port: 8080 } }
          livenessProbe:  { httpGet: { path: /healthz, port: 8080 } }
          securityContext:
            allowPrivilegeEscalation: false
            runAsNonRoot: true
            capabilities: { drop: [ALL] }
---
apiVersion: v1
kind: Service
metadata:
  name: ec-ui
spec:
  selector: { app: ec-ui }
  ports: [{ port: 8080, targetPort: 8080 }]
```

Expose the `ec-ui` Service through an Ingress or Route, ideally behind your SSO proxy. The
control plane needs only a cluster-internal Service. Keep its backend keys in a Secret
mounted as env vars (`api_key_env`) or files (`api_key_file`).

## Develop

```bash
# in electric_castle_ctrlplane
uv run ec-ctrlplane serve --reload         # control plane on :8900
# here
cd web && npm run dev                      # Vite on :5173, proxies /ui-api to :8900
```

Set `$EC_UI_DEV_SERVER` to proxy `/ui-api` to a control plane on another address.

| Task | Command (in `web/`) |
|---|---|
| Tests / lint / types | `npm test`, `npm run lint`, `npm run typecheck` |
| Production build | `npm run build` (output in `web/dist`) |
| Regenerate API types | `npm run gen:api` (reads `$EC_OPENAPI_URL`, default `http://localhost:8800/api/v1/openapi.json`) |
| Regenerate gateway API types | `npm run gen:gw-api` (reads `$EC_GW_OPENAPI_URL`, default `http://localhost:8900/ui-api/gateways/$EC_GATEWAY_ID/openapi.json`) |

New shadcn components are added with the CLI (`npx shadcn add <name>`) and committed under
`src/components/ui/`, so builds never fetch them at runtime.

## License

This project is licensed under the GPLv3 License

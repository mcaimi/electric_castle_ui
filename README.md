# electric_castle console

Web UI for one or more electric_castle managers: a React/shadcn single-page app.

The browser never talks to electric_castle directly. The UI calls `/ui-api/...` on its own
origin, and [electric_castle_ctrlplane](../electric_castle_ctrlplane) serves the built UI,
proxies those calls to the configured backends and injects each backend's API key server-side.

## Build

```bash
cd web && npm ci && npm run build          # writes web/dist
```

Point the control plane at the build with `server.ui_dir` in its `config.toml`
(for example `ui_dir = "../electric_castle_ui/web/dist"`), then run `ec-ctrlplane serve` there.

## Container

```bash
podman build -t ec-ui -f Containerfile .
podman run -p 8080:8080 -e EC_CTRLPLANE_URL=http://ctrlplane:8900 ec-ui
```

Two stages: Node builds `web/dist`, then a Debian image serves it with nginx on :8080 as an
unprivileged user. nginx proxies `/ui-api/` to `$EC_CTRLPLANE_URL` (scheme, host and port, no
path), which must be resolvable when the container starts. `/healthz` answers locally.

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
| Regenerate API types | `npm run gen:api` (reads `$EC_OPENAPI_URL`, default `http://localhost:8800/api/v1/openapi.json`) |

## License

This project is licensed under the GPLv3 License

# electric_castle console

Web console for one or more electric_castle managers. A small FastAPI
server (`ec-ui`) serves a React/shadcn single-page app and proxies the electric_castle REST API
on the same origin, injecting each backend's API key server-side.

## Run

```bash
cp config.example.toml config.toml        # add one [[backends]] entry per manager
export EC_LOCAL_KEY=ec_xxxxxxxx_...        # key referenced by api_key_env
(cd web && npm ci && npm run build)        # builds into src/ec_ui/static
uv run ec-ui check-config
uv run ec-ui serve                         # http://127.0.0.1:8900
```

## Develop

```bash
uv run ec-ui serve --reload                # console server on :8900
cd web && npm run dev                      # Vite on :5173, proxies /ui-api to :8900
```

| Task | Command |
|---|---|
| Python tests / lint / types | `uv run pytest`, `uv run ruff check .`, `uv run mypy src tests` |
| Web tests / lint / types | `npm test`, `npm run lint`, `npm run typecheck` (in `web/`) |
| Regenerate API types | `npm run gen:api` (in `web/`; reads `$EC_OPENAPI_URL`, default `http://localhost:8800/api/v1/openapi.json`) |

## License

This project is licensed under the GPLv3 License

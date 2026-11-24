"""ASGI application: the backend proxy plus the built single-page app."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from ec_ui import __version__
from ec_ui.backends import BackendRegistry
from ec_ui.config import Settings
from ec_ui.proxy import build_router, error_response

STATIC_DIR = Path(__file__).parent / "static"


def create_app(
    settings: Settings,
    *,
    static_dir: Path = STATIC_DIR,
    transport: httpx.AsyncBaseTransport | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        app.state.registry = BackendRegistry.from_settings(settings.backends, transport)
        try:
            yield
        finally:
            await app.state.registry.aclose()

    app = FastAPI(
        title="electric_castle console",
        version=__version__,
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.include_router(build_router())

    @app.get("/healthz", include_in_schema=False)
    async def healthz() -> JSONResponse:
        return JSONResponse({"status": "ok"})

    _mount_spa(app, static_dir)
    return app


def _mount_spa(app: FastAPI, static_dir: Path) -> None:
    index = static_dir / "index.html"
    assets = static_dir / "assets"
    if assets.is_dir():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    root = static_dir.resolve()

    # Sync on purpose: FastAPI runs it in a thread pool, so the filesystem checks don't block.
    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> Response:
        if path.startswith("ui-api/"):
            return error_response(404, "not_found", f"no route for /{path}")
        candidate = (root / path).resolve()
        if path and candidate.is_relative_to(root) and candidate.is_file():
            return FileResponse(candidate)
        if index.is_file():
            return FileResponse(index, headers={"Cache-Control": "no-cache"})
        return error_response(
            503, "ui_not_built", "the web UI has not been built (run `npm run build` in web/)"
        )

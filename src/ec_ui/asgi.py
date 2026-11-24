"""uvicorn factory: builds the app from the config file named by $EC_UI_CONFIG."""

from __future__ import annotations

from fastapi import FastAPI

from ec_ui.app import create_app
from ec_ui.config import load_settings


def create() -> FastAPI:
    return create_app(load_settings())

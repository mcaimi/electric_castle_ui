"""Web console for electric_castle."""

from importlib.metadata import PackageNotFoundError, version

try:
    __version__ = version("ec-ui")
except PackageNotFoundError:  # pragma: no cover - running from a source tree
    __version__ = "0.0.0"

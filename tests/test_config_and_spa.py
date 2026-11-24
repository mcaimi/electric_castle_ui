from __future__ import annotations

from pathlib import Path

import httpx
import pytest

from ec_ui.config import BackendSettings, ConfigError, load_settings


def test_load_example_config(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("EC_LOCAL_KEY", "ec_x_y")
    settings = load_settings(Path(__file__).parent.parent / "config.example.toml")
    assert settings.server.port == 8900
    assert [b.id for b in settings.backends] == ["local"]
    assert settings.backends[0].resolve_api_key() == "ec_x_y"


def test_key_resolution_order(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    key_file = tmp_path / "k"
    key_file.write_text("from-file\n")
    backend = BackendSettings(
        id="a",
        name="A",
        url="http://a:1",
        api_key="inline",
        api_key_env="EC_TEST_KEY",
        api_key_file=key_file,
    )
    monkeypatch.setenv("EC_TEST_KEY", "from-env")
    assert backend.resolve_api_key() == "from-env"
    monkeypatch.delenv("EC_TEST_KEY")
    assert backend.resolve_api_key() == "from-file"
    key_file.write_text("")
    assert backend.resolve_api_key() == "inline"


def test_missing_key() -> None:
    backend = BackendSettings(id="a", name="A", url="http://a:1")
    with pytest.raises(ConfigError, match="no API key"):
        backend.resolve_api_key()


@pytest.mark.parametrize(
    "toml",
    [
        '[[backends]]\nid="a"\nname="A"\nurl="http://a"\n[[backends]]\nid="a"\nname="B"\nurl="http://b"',
        '[[backends]]\nid="Bad Id"\nname="A"\nurl="http://a"',
        "not toml [",
    ],
)
def test_invalid_config(tmp_path: Path, toml: str) -> None:
    path = tmp_path / "c.toml"
    path.write_text(toml)
    with pytest.raises(ConfigError):
        load_settings(path)


async def test_spa_fallback(client: httpx.AsyncClient) -> None:
    resp = await client.get("/b/alpha/instances/demo")
    assert resp.status_code == 200
    assert "id=root" in resp.text


async def test_spa_static_files(client: httpx.AsyncClient) -> None:
    assert (await client.get("/assets/app.js")).text == "console.log('hi')"
    assert (await client.get("/favicon.svg")).text == "<svg/>"


async def test_spa_no_traversal(client: httpx.AsyncClient) -> None:
    resp = await client.get("/..%2F..%2Fetc%2Fpasswd")
    assert "root:" not in resp.text


async def test_unknown_ui_api_route_is_json_404(client: httpx.AsyncClient) -> None:
    resp = await client.get("/ui-api/nothing")
    assert resp.status_code == 404
    assert resp.json()["error"]["code"] == "not_found"

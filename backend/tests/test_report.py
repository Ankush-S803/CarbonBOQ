import io
from collections.abc import Iterator

import pdfplumber
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.main import app
from tests.samples import sample_bytes


@pytest.fixture(scope="module")
def client(engine: Engine) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c


def _text(pdf: bytes) -> str:
    with pdfplumber.open(io.BytesIO(pdf)) as doc:
        return "\n".join(page.extract_text() or "" for page in doc.pages)


def _project(client: TestClient) -> str:
    r = client.post(
        "/api/projects",
        files={
            "file": (
                "three_storey_building.xlsx",
                sample_bytes("three_storey_building.xlsx"),
                "application/octet-stream",
            )
        },  # fmt: skip
    )
    return str(r.json()["id"])


def test_report_pdf_contains_the_calculated_figures(client: TestClient) -> None:
    pid = _project(client)
    client.put(f"/api/projects/{pid}/assumptions", json={"built_up_area_m2": 900})
    client.post(f"/api/projects/{pid}/swaps", json={"swap_code": "M25_GGBS"})
    client.post(f"/api/projects/{pid}/swaps", json={"swap_code": "BRICK_AAC"})
    res = client.get(f"/api/projects/{pid}/results").json()
    sc = client.get(f"/api/projects/{pid}/scenario").json()

    r = client.get(f"/api/projects/{pid}/report.pdf?scheme=griha")
    assert r.status_code == 200
    assert r.headers["content-type"] == "application/pdf"
    assert "carbonboq_three_storey_building_GRIHA.pdf" in r.headers["content-disposition"]
    assert r.content.startswith(b"%PDF")
    text = _text(r.content)
    assert "Embodied carbon assessment: Three-storey building" in text
    assert "GRIHA" in text
    assert f"{res['total_kgco2e'] / 1000:,.1f}" in text  # headline total, with swaps
    assert f"{sc['saved_kgco2e'] / 1000:,.1f} t" in text  # scenario saving
    assert f"{res['intensity_kgco2e_m2']:,.0f} kgCO" in text
    assert "ICE v3.0" in text and "CEA CO2 Baseline Database" in text
    assert "needs verification" in text
    assert "Limitations" in text
    assert "Internal electrical wiring complete" in text  # excluded line is named


@pytest.mark.parametrize("scheme", ["IGBC", "LEED"])
def test_each_scheme_renders(client: TestClient, scheme: str) -> None:
    pid = _project(client)
    r = client.get(f"/api/projects/{pid}/report.pdf?scheme={scheme}")
    assert r.status_code == 200
    text = _text(r.content)
    assert scheme in text
    assert "No substitutions were applied" in text
    if scheme == "LEED":
        assert "not a compliant LCA" in text


def test_report_errors(client: TestClient) -> None:
    pid = _project(client)
    assert client.get(f"/api/projects/{pid}/report.pdf?scheme=BREEAM").status_code == 422
    assert client.get("/api/projects/nope/report.pdf").status_code == 404

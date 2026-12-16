from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine

from app.main import app
from tests.samples import sample_bytes

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@pytest.fixture(scope="module")
def client(engine: Engine) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c


def _upload(client: TestClient, name: str, mime: str = "text/csv") -> dict[str, Any]:
    r = client.post("/api/projects", files={"file": (name, sample_bytes(name), mime)})
    assert r.status_code == 201, r.text
    return r.json()


def test_upload_parses_and_matches(client: TestClient) -> None:
    p = _upload(client, "three_storey_building.xlsx", XLSX)
    assert p["name"] == "Three-storey building"
    assert len(p["items"]) == 32
    assert p["matcher"] == "tfidf"
    footing = next(i for i in p["items"] if i["row_ref"] == "1.3")
    assert footing["material_code"] == "CONC_M25"
    assert footing["material"].startswith("Ready-mix concrete M25")
    assert footing["element"] == "foundation"
    assert footing["low_confidence"] is False
    assert len(footing["candidates"]) == 3
    wiring = next(i for i in p["items"] if i["row_ref"] == "8.1")
    assert wiring["material_code"] is None and wiring["low_confidence"] is True


def test_results_and_baseline(client: TestClient) -> None:
    p = _upload(client, "small_residential.csv")
    r = client.get(f"/api/projects/{p['id']}/results").json()
    assert r["total_kgco2e"] > 0
    assert {s["key"] for s in r["stage_rows"]} == {"A1-A3", "A4", "A5"}
    assert sum(e["total"] for e in r["by_element"]) == pytest.approx(r["total_kgco2e"])
    assert r["coverage"]["items"] == 13
    assert "assumption" in r["site_energy_note"]


def test_fixing_a_match_changes_the_result(client: TestClient) -> None:
    p = _upload(client, "small_residential.csv")
    pid = p["id"]
    before = client.get(f"/api/projects/{pid}/results").json()["total_kgco2e"]
    rcc = next(i for i in p["items"] if i["row_ref"] == "4")
    r = client.patch(f"/api/projects/{pid}/items/{rcc['id']}",
                     json={"material_code": "CONC_M30"})  # fmt: skip
    assert r.status_code == 200
    assert r.json()["match_method"] == "user" and r.json()["confidence"] == 1.0
    after = client.get(f"/api/projects/{pid}/results").json()["total_kgco2e"]
    # M30 has more cement than M20: 38.6 m3 x (M30 - M20) more in A1-A3 alone.
    assert after > before
    # Exclude the line entirely.
    r = client.patch(f"/api/projects/{pid}/items/{rcc['id']}", json={"clear_material": True})
    assert r.json()["material_code"] is None
    excluded = client.get(f"/api/projects/{pid}/results").json()
    assert excluded["coverage"]["unmatched"] == 1


def test_patch_validation(client: TestClient) -> None:
    p = _upload(client, "small_residential.csv")
    item = p["items"][0]["id"]
    url = f"/api/projects/{p['id']}/items/{item}"
    assert client.patch(url, json={"material_code": "NOPE"}).status_code == 422
    assert client.patch(url, json={"unit": "bundles"}).status_code == 422
    assert client.patch(url, json={"quantity": -1}).status_code == 422
    assert client.patch(url, json={"bogus": 1}).status_code == 422
    r = client.patch(url, json={"unit": "cft", "quantity": 100})
    assert r.json()["unit"] == "m3"
    assert r.json()["quantity"] == pytest.approx(2.83168)
    assert client.patch(f"/api/projects/{p['id']}/items/999999", json={}).status_code == 404


def test_assumptions_round_trip(client: TestClient) -> None:
    p = _upload(client, "small_residential.csv")
    url = f"/api/projects/{p['id']}"
    base = client.get(f"{url}/results").json()["stages"]["a5s"]
    body = {"site_energy_method": "metered", "site_electricity_kwh": 5000,
            "site_diesel_litres": 0}  # fmt: skip
    assert client.put(f"{url}/assumptions", json=body).status_code == 200
    r = client.get(f"{url}/results").json()
    assert r["stages"]["a5s"] == pytest.approx(5000 * 0.716)
    assert r["stages"]["a5s"] != base
    assert client.put(f"{url}/assumptions", json={"site_energy_pct": 3}).status_code == 422


def test_swap_apply_and_remove(client: TestClient) -> None:
    p = _upload(client, "three_storey_building.xlsx", XLSX)
    url = f"/api/projects/{p['id']}"
    options = {o["code"]: o for o in client.get(f"{url}/swaps").json()}
    assert {"M25_GGBS", "M25_FA", "BRICK_AAC", "REBAR_EAF"} <= set(options)
    assert options["M25_GGBS"]["applied_item_ids"] == []
    assert len(options["M25_GGBS"]["item_ids"]) == 6
    assert options["M25_GGBS"]["saved_kgco2e"] > 0
    assert options["M25_GGBS"]["cost_delta_inr"] is not None
    base = client.get(f"{url}/results").json()["total_kgco2e"]
    assert client.post(f"{url}/swaps", json={"swap_code": "M25_GGBS"}).json() == {"applied": 6}
    swapped = client.get(f"{url}/results").json()["total_kgco2e"]
    assert swapped < base
    sc = client.get(f"{url}/scenario").json()
    assert sc["applied"] == ["M25_GGBS"]
    assert sc["saved_kgco2e"] == pytest.approx(base - swapped)
    assert sc["saved_kgco2e"] == pytest.approx(options["M25_GGBS"]["saved_kgco2e"])
    assert client.get(f"{url}/results?baseline=true").json()["total_kgco2e"] == pytest.approx(base)
    assert client.delete(f"{url}/swaps/M25_GGBS").json() == {"removed": 6}
    assert client.get(f"{url}/results").json()["total_kgco2e"] == pytest.approx(base)
    assert client.post(f"{url}/swaps", json={"swap_code": "NOPE"}).status_code == 404


def test_upload_errors(client: TestClient) -> None:
    r = client.post("/api/projects", files={"file": ("x.docx", b"abc", "application/msword")})
    assert r.status_code == 422 and "Unsupported" in r.json()["detail"]
    r = client.post("/api/projects", files={"file": ("x.csv", b"", "text/csv")})
    assert r.status_code == 422
    assert client.get("/api/projects/does-not-exist").status_code == 404


def test_samples_and_reference(client: TestClient) -> None:
    names = client.get("/api/samples").json()
    assert "three_storey_building.xlsx" in names
    assert client.get("/api/samples/messy_boq.xlsx").status_code == 200
    assert client.get("/api/samples/..%2Fbackend%2Fapp%2Fmain.py").status_code == 404
    r = client.post("/api/samples/messy_boq.xlsx/project")
    assert r.status_code == 201 and len(r.json()["items"]) >= 10
    live = client.get("/api/sample-result").json()
    assert live["total_kgco2e"] > 0
    ref = client.get("/api/reference").json()
    assert len(ref["factors"]) >= 35
    assert all(f["source"] for f in ref["factors"])
    assert ref["elements"]["foundation"].startswith("Foundation")
    assert len(client.get("/api/materials").json()) == len(ref["factors"])


def test_delete_project(client: TestClient) -> None:
    p = _upload(client, "small_residential.csv")
    assert client.delete(f"/api/projects/{p['id']}").status_code == 204
    assert client.get(f"/api/projects/{p['id']}").status_code == 404


def test_sample_scenario_is_the_demo_pair(client: TestClient) -> None:
    """The landing page's before/after strip: computed live, nothing stored."""
    before = len(client.get("/api/samples").json())
    r = client.get("/api/sample-scenario")
    assert r.status_code == 200
    body = r.json()
    assert round(body["baseline"]["total_kgco2e"] / 1000, 1) == 471.3
    sc = body["scenario"]
    assert sc["applied"] == ["BRICK_AAC", "M25_GGBS"]
    assert round(sc["scenario_kgco2e"] / 1000, 1) == 346.1
    assert round(sc["saved_kgco2e"] / 1000, 1) == 125.2
    assert round(sc["saved_share"] * 100, 1) == 26.6
    assert round(sc["cost_delta_inr"]) == -94960
    assert round(body["scenario_result"]["total_kgco2e"] / 1000, 1) == 346.1
    assert {s["code"] for s in body["swaps"]} == {"M25_GGBS", "BRICK_AAC"}
    assert len(body["lines"]) == 32
    assert any(line["material_code"] == "CONC_M25" for line in body["lines"])
    assert len(client.get("/api/samples").json()) == before
    assert client.get("/api/sample-scenario?swaps=NOPE").status_code == 422
    assert client.get("/api/sample-scenario?name=x.xlsx").status_code == 404


def test_titles_from_filenames_and_rename(client: TestClient) -> None:
    from app.services import title_from_filename

    assert title_from_filename("three_storey_building.xlsx") == "Three-storey building"
    assert title_from_filename("G+2 residence 3 bed.csv") == "G+2 residence 3-bed"
    assert title_from_filename("messy_boq.xlsx") == "Messy boq"
    assert title_from_filename("___.csv") == "Untitled BOQ"
    pid = client.post("/api/samples/messy_boq.xlsx/project").json()["id"]
    r = client.patch(f"/api/projects/{pid}", json={"name": "  Block C   estimate "})
    assert r.status_code == 200 and r.json()["name"] == "Block C estimate"
    assert client.patch(f"/api/projects/{pid}", json={"name": "   "}).status_code == 422
    assert client.patch("/api/projects/nope", json={"name": "x"}).status_code == 404

"""Scenario steps, saved scenarios and the CSV/XLSX exports."""

import csv
import io
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from openpyxl import load_workbook
from sqlalchemy import Engine

from app.main import app
from tests.samples import sample_bytes

XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@pytest.fixture(scope="module")
def client(engine: Engine) -> Iterator[TestClient]:
    with TestClient(app) as c:
        yield c


def _project(client: TestClient) -> tuple[str, dict[str, Any]]:
    r = client.post(
        "/api/projects",
        files={
            "file": ("three_storey_building.xlsx", sample_bytes("three_storey_building.xlsx"), XLSX)
        },
    )
    assert r.status_code == 201
    p = r.json()
    return f"/api/projects/{p['id']}", p


def _apply(client: TestClient, url: str, *codes: str) -> None:
    for code in codes:
        assert client.post(f"{url}/swaps", json={"swap_code": code}).status_code == 200


def test_steps_add_up_to_the_demo_scenario(client: TestClient) -> None:
    url, _ = _project(client)
    empty = client.get(f"{url}/scenario/steps").json()
    assert empty["steps"] == [] and empty["scenario"]["saved_kgco2e"] == 0
    _apply(client, url, "M25_GGBS", "BRICK_AAC")
    b = client.get(f"{url}/scenario/steps").json()
    sc = b["scenario"]
    assert round(sc["baseline_kgco2e"] / 1000, 1) == 471.3
    assert round(sc["scenario_kgco2e"] / 1000, 1) == 346.1
    assert round(sc["cost_delta_inr"]) == -94960
    assert [s["code"] for s in b["steps"]] == ["BRICK_AAC", "M25_GGBS"]
    assert [s["lines"] for s in b["steps"]] == [3, 6]
    assert sum(s["saved_kgco2e"] for s in b["steps"]) == pytest.approx(sc["saved_kgco2e"])
    assert sum(s["cost_delta_inr"] for s in b["steps"]) == pytest.approx(sc["cost_delta_inr"])
    assert all(s["saved_kgco2e"] > 0 for s in b["steps"])


def test_save_compare_apply_and_delete_scenarios(client: TestClient) -> None:
    url, _ = _project(client)
    assert client.get(f"{url}/scenarios").json() == []
    r = client.post(f"{url}/scenarios", json={"name": "Nothing applied"})
    assert r.status_code == 422 and "Apply at least one swap" in r.json()["detail"]

    _apply(client, url, "M25_GGBS", "BRICK_AAC")
    both = client.post(f"{url}/scenarios", json={"name": "  GGBS   and AAC "}).json()
    assert both["name"] == "GGBS and AAC"
    assert both["swaps"] == ["BRICK_AAC", "M25_GGBS"] and both["lines"] == 9
    assert round(both["scenario"]["scenario_kgco2e"] / 1000, 1) == 346.1

    assert client.delete(f"{url}/swaps/BRICK_AAC").status_code == 200
    ggbs = client.post(f"{url}/scenarios", json={"name": "GGBS only"}).json()
    assert ggbs["swaps"] == ["M25_GGBS"]
    assert ggbs["scenario"]["saved_kgco2e"] < both["scenario"]["saved_kgco2e"]

    _apply(client, url, "M25_FA")  # replaces GGBS on the same lines
    client.post(f"{url}/scenarios", json={"name": "Fly ash"})
    r = client.post(f"{url}/scenarios", json={"name": "Fourth"})
    assert r.status_code == 409 and "up to 3" in r.json()["detail"]

    listed = client.get(f"{url}/scenarios").json()
    assert [s["name"] for s in listed] == ["GGBS and AAC", "GGBS only", "Fly ash"]

    # Applying a saved scenario restores its swaps exactly.
    applied = client.post(f"{url}/scenarios/{both['id']}/apply").json()
    assert applied["stale_lines"] == 0
    assert client.get(f"{url}/scenario").json()["applied"] == ["BRICK_AAC", "M25_GGBS"]
    total = client.get(f"{url}/results").json()["total_kgco2e"]
    assert round(total / 1000, 1) == 346.1

    assert client.delete(f"{url}/scenarios/{ggbs['id']}").status_code == 204
    assert client.delete(f"{url}/scenarios/{ggbs['id']}").status_code == 404
    assert client.post(f"{url}/scenarios/999999/apply").status_code == 404
    assert len(client.get(f"{url}/scenarios").json()) == 2


def test_saved_scenario_reports_lines_that_no_longer_fit(client: TestClient) -> None:
    url, p = _project(client)
    _apply(client, url, "M25_GGBS")
    saved = client.post(f"{url}/scenarios", json={"name": "GGBS"}).json()
    footing = next(i for i in p["items"] if i["row_ref"] == "1.3")
    client.patch(f"{url}/items/{footing['id']}", json={"material_code": "CONC_M30"})
    again = next(s for s in client.get(f"{url}/scenarios").json() if s["id"] == saved["id"])
    assert again["lines"] == 5 and again["stale_lines"] == 1


def test_csv_and_xlsx_exports(client: TestClient) -> None:
    url, _ = _project(client)
    _apply(client, url, "M25_GGBS", "BRICK_AAC")
    result = client.get(f"{url}/results").json()

    r = client.get(f"{url}/export.csv")
    assert r.status_code == 200
    assert (
        r.headers["content-disposition"]
        == 'attachment; filename="carbonboq_three_storey_building.csv"'
    )
    rows = list(csv.reader(io.StringIO(r.content.decode("utf-8-sig"))))
    assert rows[0][:3] == ["Ref", "Section", "Description"]
    lines = rows[1:33]
    assert len(lines) == 32 and rows[33] == []
    line_sum = sum(float(row[15]) for row in lines)
    summary = {row[0]: row[1:] for row in rows[34:] if row}
    site = float(summary["A5 site energy kgCO2e (whole project, not in line totals)"][0])
    assert line_sum + site == pytest.approx(result["total_kgco2e"], abs=1)
    assert float(summary["Total A1-A5 kgCO2e"][0]) == pytest.approx(result["total_kgco2e"], abs=0.1)
    assert summary["Swaps applied"] == ["BRICK_AAC, M25_GGBS"]
    assert summary["Supply cost change INR (indicative rates)"] == ["-94960"]
    assert any(row[9] == "M25_GGBS" for row in lines)

    x = client.get(f"{url}/export.xlsx")
    assert x.status_code == 200 and x.headers["content-type"] == XLSX
    wb = load_workbook(io.BytesIO(x.content))
    assert wb.sheetnames == ["Lines", "Summary"]
    assert wb["Lines"].max_row == 33
    assert wb["Summary"]["A1"].value == "Project"

    assert client.get("/api/projects/nope/export.csv").status_code == 404


def test_exports_do_not_pass_formulas_through() -> None:
    from app.scenarios import _safe

    row = ['=HYPERLINK("http://x")', "+1", "@SUM(A1)", "RCC M25", -12.5, None]
    assert _safe(row) == ['\'=HYPERLINK("http://x")', "'+1", "'@SUM(A1)", "RCC M25", -12.5, None]

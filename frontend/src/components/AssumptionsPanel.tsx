"use client";

import { useState } from "react";

import type { Assumptions } from "@/lib/types";

export function AssumptionsPanel({
  value,
  note,
  onSave,
  saving,
}: {
  value: Assumptions;
  note: string;
  onSave: (a: Assumptions) => void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState<Assumptions>(value);
  const dirty = JSON.stringify(draft) !== JSON.stringify(value);
  const num = (s: string) => (s.trim() === "" ? 0 : Number(s));

  return (
    <form
      className="panel p-4"
      aria-label="Calculation assumptions"
      onSubmit={(e) => {
        e.preventDefault();
        onSave(draft);
      }}
    >
      <h3 className="text-lg">Assumptions</h3>
      <p className="mt-1 text-xs text-ink-3">
        A4 uses a default road distance per material category; A5 wastage uses a
        default rate per category (see Methodology). Site energy is set here.
      </p>
      <fieldset className="mt-3 text-sm">
        <legend className="eyebrow">A5 site energy</legend>
        <label className="mt-1 flex items-center gap-2">
          <input
            type="radio"
            name="site-method"
            checked={draft.site_energy_method === "percent"}
            onChange={() =>
              setDraft({ ...draft, site_energy_method: "percent" })
            }
          />
          Estimate as
          <input
            aria-label="Site energy percentage of A1–A3"
            className="field tnum w-16 text-right"
            inputMode="decimal"
            value={+(draft.site_energy_pct * 100).toFixed(2)}
            disabled={draft.site_energy_method !== "percent"}
            onChange={(e) =>
              setDraft({ ...draft, site_energy_pct: num(e.target.value) / 100 })
            }
          />
          % of A1–A3
        </label>
        <label className="mt-2 flex items-center gap-2">
          <input
            type="radio"
            name="site-method"
            checked={draft.site_energy_method === "metered"}
            onChange={() =>
              setDraft({ ...draft, site_energy_method: "metered" })
            }
          />
          Metered or estimated site energy
        </label>
        <div className="mt-1 grid grid-cols-2 gap-2 pl-6">
          <label className="text-xs text-ink-2">
            Grid electricity (kWh)
            <input
              className="field tnum mt-0.5 w-full text-right"
              inputMode="decimal"
              value={draft.site_electricity_kwh || ""}
              disabled={draft.site_energy_method !== "metered"}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  site_electricity_kwh: num(e.target.value),
                })
              }
            />
          </label>
          <label className="text-xs text-ink-2">
            Diesel (litres)
            <input
              className="field tnum mt-0.5 w-full text-right"
              inputMode="decimal"
              value={draft.site_diesel_litres || ""}
              disabled={draft.site_energy_method !== "metered"}
              onChange={(e) =>
                setDraft({ ...draft, site_diesel_litres: num(e.target.value) })
              }
            />
          </label>
        </div>
      </fieldset>
      <label className="mt-4 block text-sm">
        <span className="eyebrow">Built-up area (m²), for kgCO₂e/m²</span>
        <input
          className="field tnum mt-1 block w-32 text-right"
          inputMode="decimal"
          placeholder="optional"
          value={draft.built_up_area_m2 ?? ""}
          onChange={(e) =>
            setDraft({
              ...draft,
              built_up_area_m2:
                e.target.value.trim() === "" ? null : num(e.target.value),
            })
          }
        />
      </label>
      <p className="mt-3 text-xs text-ink-2">{note}</p>
      <button type="submit" className="btn mt-3" disabled={!dirty || saving}>
        {saving ? "Recalculating…" : "Apply and recalculate"}
      </button>
    </form>
  );
}

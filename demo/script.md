# CarbonBOQ demo video: narration script

`record.py` reads this file. Each `## Scene` block is one scene: `min:` is the shortest the
scene may run (seconds), and every line of the paragraph is one spoken sentence and one
caption. The scene lasts as long as its voiceover (at least `min:`), and each on-screen
action is timed to start with the sentence it belongs to.

Words in `{braces}` are **not written here**. Before any audio is made, `record.py` opens
the running app, does the same clicks as the video, and reads these values off the screen
(the landing total, the flagged-line count, the swap saving and the cost change). During the
recording it reads them again and stops if they differ, so the voice never says a number
that is not on screen.

Target pace: about 150 words per minute, calm, simple words. A line starting `[+N]` waits
N extra seconds before it is spoken, to leave time for a slow action (such as a page load).

| Placeholder | Read from |
|---|---|
| `{L_total}` | Landing page, live sample total (tCO₂e) |
| `{M_check}` | Messy BOQ review, "Needs check (n)" button |
| `{M_assumed}` | Messy BOQ review, grade the app assumed for the lintel line |
| `{R_total}` | Three-storey results, total (tCO₂e) |
| `{R_top}` | Three-storey results, element with the largest total |
| `{S_saved}`, `{S_pct}` | Swap panel, saving with GGBS + AAC applied |
| `{S_cost}`, `{S_cost_dir}` | Swap panel, supply cost change, and whether it goes up or down |

## Scene 0 · Title card
min: 3

## Scene 1 · The problem
min: 15
India is building at a huge pace.
Much of a building's carbon comes from making its cement, steel and bricks.
That is called embodied carbon.
But the bill of quantities, or BOQ, usually sits in Excel, with no quick way to check its carbon.

## Scene 2 · Landing page
min: 20
CarbonBOQ turns a BOQ into a carbon result.
At the top is a live calculation for a sample three-storey building.
It comes to {L_total} tonnes of CO₂ equivalent, one unit for all greenhouse gases.
Next to it, the total is split into three stages, and below, by building element.

## Scene 3 · Upload and check matches
min: 25
Now let's open the calculator and upload a messy BOQ, with odd units, wrapped rows and a typo.
Every line is matched to a material, with a confidence score.
{M_check} lines are flagged for a check.
This lintel concrete has no grade, so the app assumed {M_assumed}.
I know it is M25, so I change it myself.

## Scene 4 · Results
min: 35
For full results, I load the larger three-storey sample and calculate.
[+1.8] The total is {R_total} tonnes, split into stages from the European standard EN 15978.
A1–A3 is making the materials.
A4 is transporting them to site.
A5 is construction: wasted material and site energy.
The chart splits the same total by building element.
Hovering shows the exact numbers. {R_top} is the largest share.

## Scene 5 · Swaps
min: 40
Below the results is the swap panel.
Each row is a lower-carbon option that does the same job, ranked by carbon saved.
I apply M25 concrete with 50% GGBS, a steel-plant by-product that replaces half the cement.
Then I swap clay bricks for AAC blocks, a light, aerated concrete block.
Together they save {S_saved} tonnes, which is {S_pct} of the total.
The supply cost {S_cost_dir} by {S_cost}.
These costs are indicative estimates, so check them against local rates.

## Scene 6 · Export
min: 20
To share the result, I pick GRIHA and download the report as a PDF.
[+0.6] The same report section is available for IGBC, GRIHA and LEED.
It holds the totals, the swap scenario, every line, and the source of every factor.
It supports your documentation. It does not claim a credit by itself.

## Scene 7 · Methodology
min: 15
The methodology page explains every formula and lists every emission factor with its source.
Values not yet checked against their source are marked verify.
And the limits are stated plainly.

## Scene 8 · Closing
min: 10
CarbonBOQ is open source, and the code is on GitHub.
It is built with Next.js, FastAPI and PostgreSQL. Thanks for watching.

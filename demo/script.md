# CarbonBOQ demo video: narration script

`record.py` reads this file. Each `## Scene` block is one scene: `min:` is the shortest the
scene may run (seconds), and every line of the paragraph is one spoken sentence and one
caption. The scene lasts as long as its voiceover (at least `min:`), and each on-screen
action is timed to start with the sentence it belongs to.

Words in `{braces}` are **not written here**. Before any audio is made, `record.py` opens
the running app, does the same clicks as the video, and reads these values off the screen
(the flagged-line count, the swap saving and the cost change). During the
recording it reads them again and stops if they differ, so the voice never says a number
that is not on screen.

Target pace: about 150 words per minute, calm, simple words. A line starting `[+N]` waits
N extra seconds before it is spoken, to leave time for a slow action (such as a page load).

| Placeholder | Read from |
|---|---|
| `{M_check}` | Messy BOQ review, "Needs check (n)" button |
| `{M_assumed}` | Messy BOQ review, grade the app assumed for the lintel line |
| `{R_total}` | Three-storey results, total (tCO₂e) |
| `{R_top}` | Three-storey results, element with the largest total |
| `{S_saved}`, `{S_pct}` | Swap panel, saving with GGBS + AAC applied |
| `{S_cost}`, `{S_cost_dir}` | Swap panel, supply cost change, and whether it goes up or down |

## Scene 0 · Title card
min: 3

## Scene 1 · The problem
min: 14
India is building at a huge pace.
Much of a building's carbon comes from making its cement, steel and bricks. That is called embodied carbon.
But the bill of quantities, or BOQ, sits in Excel, with no quick way to check its carbon.

## Scene 2 · Landing page
min: 26
CarbonBOQ turns a BOQ into a carbon result, and its home page explains how with a drawing you can explore.
Point at a part, like the slabs, to see where its carbon comes from.
Switch on GGBS concrete or AAC blocks, and the drawing shows which parts each swap changes.
Further down, two optional helpers use Google Gemini.
One checks doubtful matches, and one writes a short summary of the results. They suggest; you decide.

## Scene 3 · Upload and check matches
min: 20
Now let's upload a messy BOQ, with odd units, wrapped rows and a typo.
Every line is matched to a material, with a confidence score.
{M_check} lines are flagged for a check.
This lintel concrete has no grade, so the app assumed {M_assumed}.
I know it is M25, so I change it myself.

## Scene 4 · Results
min: 28
For full results, I load the three-storey sample and calculate.
[+1.8] The total is {R_total} tonnes, in stages from the standard EN 15978.
A1–A3 is making the materials.
A4 is transport to site.
A5 is construction: wasted material and site energy.
The chart splits the same total by building element.
Hovering shows the numbers. {R_top} is the largest share.

## Scene 5 · Swaps
min: 32
Below is the swap panel, ranked by carbon saved.
Each row is a lower-carbon option that does the same job.
I apply M25 concrete with 50% GGBS, a steel-plant by-product that replaces half the cement.
Then I swap clay bricks for AAC blocks.
Together they save {S_saved} tonnes, which is {S_pct} of the total.
The supply cost {S_cost_dir} by {S_cost}.
Costs are indicative, so check them against local rates.

## Scene 6 · Export
min: 18
To share it, I pick GRIHA and download the PDF report.
[+0.6] The same section is available for IGBC, GRIHA and LEED.
It holds the totals, the swaps, every line, and the source of every factor.
It supports your documentation. It does not claim a credit by itself.

## Scene 7 · Methodology
min: 11
The methodology page lists every formula and every factor with its source.
Values not yet checked are marked verify.
And the limits are stated plainly.

## Scene 8 · Closing
min: 8
CarbonBOQ is open source, and the code is on GitHub.
It is built with Next.js, FastAPI and PostgreSQL. Thanks for watching.

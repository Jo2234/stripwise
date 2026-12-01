# Stripwise

Stripwise helps an event team turn leftover banner strips into new signs or badges. Enter the stock on hand and the pieces an order needs. Stripwise calculates how many new strips to buy and produces a cut list for each strip, including the material lost to each cut.

## Try it

[Open the planner](https://jo2234.github.io/stripwise/). The included example uses synthetic stock. Seven pieces totalling 2.690 m fit on four existing offcuts. A plan using only new 1 m strips would require three strips.

To run locally, start a static file server from this folder and open http://127.0.0.1:8044 in a browser.

```sh
python3 -m http.server 8044 --bind 127.0.0.1
```

1. Group stock by compatible material and strip width.
2. Enter available lengths and requested cut lengths in whole millimetres.
3. Set the length of new stock and the material loss per cut. For scissors that create negligible loss, use 0.
4. Calculate, then download the CSV to take to the cutting table. The CSV records the cut order and remaining length after each cut.

## How it works

The solver first builds a feasible plan with best fit in descending size order. Branch-and-bound then looks for a plan that uses fewer new strips. A remaining-capacity lower bound prunes impossible improvements. States with the same remaining capacities can be treated alike because the objective counts new strips, and future cuts only depend on capacity. The solver also computes an all-new baseline where every piece fits new stock. The interface reports the difference when it has proved both minima.

Stripwise supports at most 24 requested pieces and 24 offcuts per batch. A search limit prevents unbounded work. If the limit is reached, Stripwise labels any feasible plan as such. The model uses one dimension and charges one full loss per cut, including the last cut of an exactly filled strip. It assumes constant width, compatible material, and sound stock. Check widths, torn edges, and the actual cutting process at the workbench. Stripwise processes the inputs in the browser and does not send or store them.

## Measuring the waste impact

For a pilot, record offcut length used, new strips opened, and scraps discarded for each order. Compare against similar orders planned by the same team without Stripwise. Record the operator's planning time as well. The built-in comparison is a modelled purchase count for synthetic stock. It does not measure physical waste or field performance.

## Tests

Run `node --test` with Node 22 or newer. The tests cover the demo, an instance where greedy packing is suboptimal, loss and infeasibility, validation, and seeded small cases checked against an independent exhaustive solver.

## AI assistance

Built with AI coding agents (OpenAI GPT-6.2 Sol via Codex, coordinated by Claude Opus 5.5) directed by Johan. AI assistance generated the solver, interface, synthetic example, test suite, documentation, submission text and demo script. The demo uses locally synthesized narration.

MIT licensed.

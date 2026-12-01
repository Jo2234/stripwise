import { planCuts } from "./planner.mjs";

const field = (id) => document.getElementById(id);
const form = field("inputs");
const offcuts = field("offcuts");
const demand = field("demand");
const fresh = field("fresh");
const kerf = field("kerf");
const download = field("export");
const metricList = field("metrics");
const strips = field("strips");
const summary = field("summary");
const mode = field("mode");
const error = field("error");
let csv = "";

function lengths(value) {
  return value.split(/[,\n]/).map((token) => token.trim()).filter(Boolean)
    .map((token) => /^\d+$/.test(token) ? Number(token) : NaN);
}

function node(tag, className, value) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (value !== undefined) element.textContent = value;
  return element;
}

function metric(value, label) {
  const tile = node("div", "metric");
  tile.append(node("strong", "", value), node("span", "", label));
  return tile;
}

function renderStrip(strip, loss) {
  const item = node("li");
  const heading = node("div", "strip-head");
  heading.append(node("strong", "", strip.id), node("span", "", `${strip.length} mm stock`));
  const bar = node("div", "bar");
  bar.setAttribute("aria-hidden", "true");
  function segment(kind, length) {
    if (!length) return;
    const block = node("div", kind);
    block.style.flex = `${length} 1 0`;
    bar.append(block);
  }
  for (const cut of strip.cuts) {
    segment("used", cut);
    segment("loss", loss);
  }
  segment("rest", strip.remaining);
  const breakdown = node("p", "breakdown",
    `Cuts ${strip.cuts.join(" + ")} mm · ${loss * strip.cuts.length} mm lost · ${strip.remaining} mm left`);
  item.append(heading, bar, breakdown);
  return item;
}

function calculate() {
  csv = "";
  download.hidden = true;
  error.hidden = true;
  field("output").hidden = true;

  try {
    const input = { offcuts: lengths(offcuts.value), demand: lengths(demand.value), fresh: fresh.valueAsNumber, kerf: kerf.valueAsNumber };
    const plan = planCuts(input);
    if (plan.status === "infeasible") throw new Error("This stock cannot supply every requested cut. Add more suitable offcuts or increase the new strip length.");
    if (plan.status === "unresolved") throw new Error("Search ended without a complete plan. Try separating the order into smaller batches.");

    let baseline;
    if (input.demand.every((piece) => piece + input.kerf <= input.fresh)) {
      baseline = planCuts({ ...input, offcuts: [] });
    }
    const canCompare = baseline?.status === "optimal" && plan.status === "optimal";
    const avoided = canCompare ? baseline.newStrips - plan.newStrips : null;
    const avoidedLabel = canCompare ? "New strips avoided" : "All-new comparison";
    metricList.replaceChildren(
      metric(plan.newStrips, "New strips needed"),
      metric(avoided ?? "—", avoidedLabel),
      metric(`${(plan.reusedLength / 1000).toFixed(3)} m`, "Pieces cut from offcuts"),
    );
    summary.textContent = plan.status === "optimal"
      ? "Minimum number of new strips proven for these inputs."
      : "Search limit reached. This cut plan fits all pieces.";
    if (!baseline) summary.textContent += " Some pieces exceed the new strip length.";
    strips.replaceChildren(...plan.bins.map((strip) => renderStrip(strip, input.kerf)));
    field("spare").textContent = plan.spare.length
      ? `Untouched stock · ${plan.spare.map(({ id, length }) => `${id} (${length} mm)`).join(", ")}`
      : "";
    const rows = ["strip,original_mm,cut_order,piece_mm,loss_mm,strip_left_mm"];
    for (const strip of plan.bins) {
      let remaining = strip.length;
      strip.cuts.forEach((length, index) => {
        remaining -= length + input.kerf;
        rows.push([strip.id, strip.length, index + 1, length, input.kerf, remaining].join(","));
      });
    }
    csv = rows.join("\r\n") + "\r\n";
    field("output").hidden = false;
    download.hidden = false;
  } catch (cause) {
    summary.textContent = "";
    error.textContent = cause.message;
    error.hidden = false;
  }
}

function sample() {
  offcuts.value = "930, 735, 620, 450";
  demand.value = "550, 510, 440, 370, 330, 280, 210";
  fresh.value = "1000";
  kerf.value = "5";
  mode.textContent = "Synthetic example · edit the lengths to try your own stock.";
  calculate();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  calculate();
});
form.addEventListener("input", () => {
  mode.textContent = "Edited inputs · calculate to refresh the plan.";
  summary.textContent = "Inputs changed. Calculate to see the updated plan.";
  error.hidden = true;
  field("output").hidden = true;
  download.hidden = true;
});
field("sample").addEventListener("click", sample);
download.addEventListener("click", () => {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "stripwise-cut-plan.csv";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
sample();

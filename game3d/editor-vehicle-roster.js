import { VEHICLE_SPECS } from "../shared/vehicle-catalog.js";

const carPrefix = "car:";

/** Count the actual editor population, not every model in the spawn catalog. */
export function mapVehicleRoster(records, traffic) {
  const models = new Map();
  const totals = { parked: 0, traffic: 0 };
  const add = (id, fallback, source) => {
    const key = id || fallback || "Unknown vehicle";
    if (!models.has(key)) models.set(key, {
      id: id || "", name: VEHICLE_SPECS[id]?.name || fallback || key,
      parked: 0, traffic: 0,
    });
    models.get(key)[source]++;
    totals[source]++;
  };

  for (const rec of records) {
    if (rec.category !== "car" || rec.deleted || rec.obj?.visible === false) continue;
    const id = rec.assetType?.startsWith(carPrefix) ? rec.assetType.slice(carPrefix.length)
      : rec.obj?.userData?.carMeta?.id;
    add(id, rec.name, "parked");
  }
  for (const car of traffic ?? []) add(car.carId ?? car.modelId, car.name, "traffic");
  return {
    totals,
    models: [...models.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
  };
}

export function createVehicleRoster({ read, toggleTraffic, onOpen }) {
  const dialog = document.getElementById("vehicleRoster");
  const title = document.getElementById("vehicleRosterMap");
  const count = document.getElementById("vehicleRosterCounts");
  const search = document.getElementById("vehicleRosterSearch");
  const filter = document.getElementById("vehicleRosterFilter");
  const body = document.getElementById("vehicleRosterRows");
  const scroll = document.getElementById("vehicleRosterScroll");
  const empty = document.getElementById("vehicleRosterEmpty");
  const trafficButton = document.getElementById("vehicleRosterToggleTraffic");

  function refresh() {
    if (!dialog.open) return;
    const { mapName, records, fleet, running } = read();
    const { totals, models } = mapVehicleRoster(records, running ? fleet : []);
    title.textContent = mapName;
    const trafficLabel = !running ? "traffic preview off" : fleet == null ? "starting traffic preview" : totals.traffic + " in preview traffic";
    count.textContent = totals.parked + " parked / placed · " + trafficLabel;
    trafficButton.textContent = running ? "Stop traffic preview" : "Start traffic preview";

    const query = search.value.trim().toLocaleLowerCase();
    const visible = models.filter(model =>
      (filter.value === "all" || model[filter.value] > 0) &&
      (!query || (model.name + " " + model.id).toLocaleLowerCase().includes(query))
    );
    body.replaceChildren(...visible.map(({ id, name, parked, traffic }) => {
      const row = document.createElement("tr");
      row.dataset.model = id;
      const model = document.createElement("th");
      model.scope = "row";
      model.textContent = name;
      if (id && id !== name) {
        const key = document.createElement("small");
        key.textContent = id;
        model.append(key);
      }
      row.append(model);
      for (const n of [parked, traffic]) {
        const cell = row.insertCell();
        cell.textContent = n;
      }
      return row;
    }));
    empty.hidden = visible.length > 0;
    empty.textContent = query ? "No matching vehicles."
      : filter.value === "traffic" && !running ? "Start the traffic preview to see its vehicles."
      : filter.value === "traffic" && fleet == null ? "Starting traffic preview…"
      : "No vehicles in this view.";
  }

  document.getElementById("btnVehicleRoster").addEventListener("click", () => {
    onOpen?.();
    dialog.showModal();
    refresh();
  });
  trafficButton.addEventListener("click", () => {
    toggleTraffic();
    refresh();
  });
  for (const [control, event] of [[search, "input"], [filter, "change"]]) {
    control.addEventListener(event, () => {
      refresh();
      scroll.scrollTop = 0;
    });
  }
  // Keep map shortcuts out of the dialog without suppressing native controls.
  dialog.addEventListener("keydown", event => event.stopPropagation());
  return { refresh };
}

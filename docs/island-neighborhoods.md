# Island districts and civic coverage

Each island has **four buildable district types** in Map Editor → **Zones**:

| District | Typical use | Road tool |
| --- | --- | --- |
| Affordable Housing | Cottages, trailers, family homes and stilt homes | Add Residential |
| Rich Housing | Larger houses and villas | Add Residential |
| Budget Commercial | Smaller shops, workshops, stands and marina services | Add Commerce |
| High-End Commercial | The compact hotel and commercial pocket | Add Commerce |

The high-end pocket is smaller and contiguous on every map, typically about eleven percent of buildable land. Other districts are broad areas rather than individual lots. The bands are clipped to real shorelines. Civic grounds, keepsakes such as parks and wetlands, and working industrial lots use a separate gray **protected** mask; they are not extra districts. Brush painting or clearing the colored districts does not remove the mask.

Legacy family, trailer and stilt paint loads as Affordable Housing, rich paint loads as Rich Housing, small shops and marina paint load as Budget Commercial, and hotel and larger commercial paint load as High-End Commercial. Earlier civic, greenbelt and industrial cells keep their protection when a file is loaded. Hand-placed buildings are retained. Re-rolling one road use no longer deletes the other road use, and newly generated footprints do not cross a protected or incompatible district boundary.

The civic checklist sets a fire, police and hospital coverage goal. Verify the hand-edited map before treating a checklist site as built: Mangrove Bay now has a clinic and police post; its remaining civic reserve does not count as a fire station. See the [island civic checklist](island-civic-checklist.md) for access and frontage requirements. These are navigable civic landmarks, not new dispatch or mission mechanics.

## Examples at street level

Mangrove Bay's working retail stays around Cove and Dock Row, with modest Lowbank homes inland. East Landing carries a smaller upscale retail pocket, and Hammock Ridge has verandas and larger homes. The working waterfront, wetlands and public docks remain distinct. See the [authored Map 2 infill and Chapter 2 reservations](mangrove-bay-infill.md) before rebuilding Mangrove Bay. On Pelican Strip the budget motor court, Lagoon Court housing, two small beach boutiques, and South Dune Villa show the same four uses in its own roadside-coastal style.

## Rebuild the authored plan

When intentionally regenerating on a review branch, use:

```sh
node scripts/build-island-neighborhoods.mjs
node scripts/build-mangrove-bay-details.mjs
node scripts/redraw-island-districts.mjs
node scripts/build-district-frontages.mjs
```

The first two scripts own only their `zn-` and `mb-` instances. The district redraw replaces the buildable paint but keeps protection; optional map IDs restrict it to a subset. The last script owns the small `fd-` examples. The game and editor never execute these scripts on load or save.

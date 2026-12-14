# Island neighborhoods and civic coverage

The zoning layer is saved as normal Map Editor zone cells. Open **Zones** to inspect or adjust it. **Civic**, **Industrial Yard**, and **Greenbelt** are reservations: automatic housing or commerce skips these cells. Other colors select the corresponding building pool. The zoning layer is not an instruction to rebuild all lots.

Existing placements were kept. This pass provides a civic baseline on all ten islands, starter infill where it fit, and a detailed first visual pass on Mangrove Bay. Emergency vehicles are usable parked vehicles, not new dispatch or mission systems.

| Island | Hospital / Police / Fire | Neighborhood plan |
| --- | ---: | --- |
| Vice Key | 1 / 1 / 1 | West Trailer Row, Parkway Main Street, North Shore Family Blocks, South Beach Waterfront, East Beach Visitor Lots, Headland Reserve |
| Mangrove Bay | 1 / 1 / 1 | Dock Row Fishing Yard, Lowbank Cottages, Cove Market, West Worker's Lane, Bayfront Village, Hammock Ridge, Reedwater Keep-Clear, East Landing |
| Rust Harbor | 1 / 1 / 1 | Northstar Freight Terminal, Breaker Dry Docks, Salvage Mile, Shift Row, Harrow Ward, Tinwater Court, Cinder Exchange, Morrow Penitentiary, Grayside Station, Shale Freight Edge, Grayside Streets, Slip House Waterfront, Towpath and Pocket Beaches, Reedwalk Tidal Edge |
| Pelican Strip | 1 / 1 / 1 | Northern Motel Row, Parkway Diner Strip, Lagoon Backstreets, Beachfront Hotels, South Row Family Lots, South Boardwalk, West Dune Buffer |
| Coral Heights | 1 / 1 / 1 | West Working Neighborhood, Mid Causeway Shops, Beach Avenue Tourism, East Bungalow Grid, North Lagoon Villas, South Water Lots, West Lagoon Setback |
| Neon Marina | 1 / 2 / 2 | Marina Slipfront, Parkway Nightlife, Yacht Club Condos, West Canal Homes, Inland Boulevards, West Shore Buffer |
| Sunset Blvd | 2 / 3 / 2 | Oceanfront Nightlife, South Hotel Front, North Mixed Blocks, West Side Streets, West Trailer Lots, Oceanfront Open Space |
| Starlight Isle | 1 / 1 / 1 | West Hillside Villas, Island Village Services, East Gate Estates, South Bluff Reserve, View Road Lodge |
| Emerald Keys | 1 / 1 / 1 | West Causeway Estates, Key Village Services, East Private Estates, South Landing, South Canal Houses, West Key Preserve |
| Miami Core | 1 / 1 / 1 | Core Avenue Offices, North Residential Towers, West Neighborhood Retail, East Waterfront and Condos, North Promenade, South Cross Street Homes |

## Mangrove Bay

Cove Market handles daily shops and errands. The Lowbank road ties Dock Row's ice counter, fishing co-op and repair yard to Bayfront Village; the public walking routes and landing piers take a different route around the shore. Reedwater is left green and unbuilt, with exposed-root mangroves and a brackish inlet. Hammock Ridge is quieter and residential, giving the coastline contrast before the later port on Rust Harbor.

## Rebuild the authored pass

Run `node scripts/build-island-neighborhoods.mjs` and then `node scripts/build-mangrove-bay-details.mjs` when updating the authored plan. They regenerate only their stable `zn-` and `mb-` entries, retain other assets, and preserve existing zone cells. Use Map Editor normally for hand edits; the scripts are not part of gameplay or the editor's Save action. Do not use them to regenerate lots you've edited by hand unless you intend to replace those generated instances.

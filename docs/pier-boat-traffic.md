# Ambient pier traffic

Each pier has a 90% chance of spawning a random watercraft in clear water beside it, unless the pier has authored berths with their own spawn chances. NPC watercraft pick another pier on the current island after each visit, instead of following fixed loops. The destination pool is the effective saved pier list: new, rotated and cloned piers are picked up automatically, deleted ones are ignored, and the Ferris fishing pier counts. A trip needs a clear approach and a connected water route; the boats wait offshore, not in any existing vehicle berth. Maps with fewer than two usable piers do not synthesize loop traffic.

Small boats, jet skis, airboats and sailboats share a conservative hull clearance. Navigation uses the authored coast, islets, bridge decks, pier geometry, moored craft and ramps, and leaves the Sawgrass Cut seaplane strip clear. Boats slow for waypoints, yield to other craft and swimmers, and look for a detour or a different pier when blocked. Only unseen ambient hulls may be recycled after repeated inability to recover. Taking the controls does not change a boat's normal game behavior.

Route work is shared and time-sliced across the fleet, not repeated on every update. Water-grid checks and a bounded set of fixed pier-endpoint routes are cached per immutable room map. Parked vehicles, authored maps and mission routes are unchanged.

Verification: focused boat traffic and offshore tests, including an actual Vice Key room publishing the same boat to two players. Browser-target bundle checked; see the delivered trace for observed trips on the authored maps (not a browser playtest).

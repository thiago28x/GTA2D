# Map editor navigation

The first pass targets the places where scrolling hid the next useful action.
Counts below are from the Vice Key editor, not the entire game.

| Before | Navigation change |
| --- | --- |
| **Add Asset:** 445 entries; Rust Harbor had 130 in one group and Cars had 111. | Keep search visible and add category filters with counts. Split Rust Harbor by use (shops, industry, paving, etc.) and Cars by existing showroom classes. Press `/` in Objects mode to jump to asset search. |
| **Selection:** the object browser started below the inspector; it listed 1,288 objects on Vice Key. Selecting the taxi depot exposed roughly 70 controls. | Put Find Object first with a bounded scrolling list. Keep Transform visible, fold Building Plot, Interior, Garage and Ground Pad, and open Parking in its dedicated dialog. |
| **Road Inspector:** selecting a road exposed up to 35 controls in a single stack, before the 28-road list. | Put Island Roads first. Open Street Type & Bridge, Sidewalks & Medians, Populate Buildings, or Nodes & Road Options as needed. Population settings and population commands are in the same section. |

The tool family provides the accent, while the labels and Phosphor icons still
identify each mode without color. The icons are a small offline SVG subset of
[Phosphor Core](https://github.com/phosphor-icons/core), not a CDN or icon font.

If tools are still hard to find after this pass, the next useful addition is a
single searchable list of commands across all modes, with the existing
keyboard shortcut shown beside each result.

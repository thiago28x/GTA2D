import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { fruitChoices, fruitForTree, validTreeFruit, resolveFruitAssignments } from "../shared/fruit-tree-config.js";

const singleTree = records => records.length === 1 ? records[0] : null;
const labelFor = id => COLLECTING_ITEMS[id].label;

export function createEditorFruitInspector({ panel, picker, hint, getSelection, getRecords, onChange }) {
  function updateHint(tree) {
    const fruit = getRecords ? resolveFruitAssignments(getRecords()).get(tree.id) : fruitForTree(tree);
    hint.textContent = "Current: " + (fruit ? labelFor(fruit) : "No fruit");
  }

  picker.addEventListener("change", () => {
    const tree = singleTree(getSelection());
    if (!fruitChoices(tree).length) return;
    const value = picker.value;
    if (value !== "auto" && !validTreeFruit(tree, value)) return;
    const next = value === "auto" ? undefined : value;
    if (tree.fruit === next) return;
    tree.fruit = next;
    onChange();
    updateHint(tree);
  });

  return {
    refresh(records) {
      const tree = singleTree(records);
      const fruits = fruitChoices(tree);
      panel.hidden = !fruits.length;
      if (!fruits.length) return;
      picker.replaceChildren(
        new Option("Auto (sparse defaults)", "auto"),
        new Option("None", "none"),
        ...fruits.map(id => new Option(labelFor(id), id)),
      );
      picker.value = validTreeFruit(tree, tree.fruit) ? tree.fruit : "auto";
      updateHint(tree);
    },
  };
}
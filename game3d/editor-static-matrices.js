// Only call this on known editor-owned, non-moving scenery. Local transforms
// stay identical; normal Three parent/world propagation and raycasts remain
// available. Rebuilt subtrees are initialized after their authored placement.
export function freezeEditorLocalMatrix(object) {
  if (!object?.matrixAutoUpdate) return;
  object.updateMatrix();
  object.matrixAutoUpdate = false;
}

export function freezeEditorStaticMatrices(root, except = null) {
  if (!root || root === except) return;
  const visit = node => {
    if (node === except) return;
    freezeEditorLocalMatrix(node);
    for (const child of node.children) visit(child);
  };
  visit(root);
  root.updateWorldMatrix(true, true);
}

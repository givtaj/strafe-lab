// Vertical planes partition the floor plan. Heights still matter in the axis sweeps.
export function buildBsp(solids) {
  const leaves = []
  function divide(boxes, min, max) {
    const node = { min, max, boxes }
    if (boxes.length > 3) {
      const axis = max[0] - min[0] > max[2] - min[2] ? 0 : 2
      const split = (min[axis] + max[axis]) / 2
      const low = [], high = [], here = []
      for (const box of boxes) {
        if (box.max[axis] <= split) low.push(box)
        else if (box.min[axis] >= split) high.push(box)
        else here.push(box)
      }
      // Only subdivide when either choice of child can exclude some boxes.
      if (low.length && high.length) {
        const lowMax = [...max], highMin = [...min]
        lowMax[axis] = highMin[axis] = split
        node.boxes = here
        node.axis = axis
        node.split = split
        node.low = divide(low, min, lowMax)
        node.high = divide(high, highMin, max)
        return node
      }
    }
    leaves.push(node)
    return node
  }

  const min = [0, 1, 2].map(i => Math.min(...solids.map(box => box.min[i])))
  const max = [0, 1, 2].map(i => Math.max(...solids.map(box => box.max[i])))
  return { root: divide(solids, min, max), leaves }
}

// Include both sides on contact, even if the centre never crosses the plane.
export function queryBsp(tree, x, z, endX, endZ, radius) {
  const boxes = [], leaves = []
  function visit(node) {
    for (const box of node.boxes) boxes.push(box)
    if (!node.low) {
      leaves.push(node)
      return
    }
    const start = node.axis === 0 ? x : z
    const end = node.axis === 0 ? endX : endZ
    if (Math.min(start, end) <= node.split + radius) visit(node.low)
    if (Math.max(start, end) >= node.split - radius) visit(node.high)
  }
  visit(tree.root)
  return { boxes, leaves }
}

import { solids } from './course.js'

// Rotate the plan so forward at spawn (−Z) points right, and +X points down.
export function collisionMap(panel, tree, world = solids) {
  const svg = panel.querySelector('#map')
  const runner = panel.querySelector('#runner')
  const visited = panel.querySelector('#visited')
  const candidates = panel.querySelector('#candidates')
  const { min, max } = tree.root
  svg.setAttribute('viewBox', [-max[2], min[0], max[2] - min[2], max[0] - min[0]].join(' '))

  function rectangle(group, { min, max }) {
    const rect = document.createElementNS(svg.namespaceURI, 'rect')
    rect.setAttribute('x', -max[2])
    rect.setAttribute('y', min[0])
    rect.setAttribute('width', max[2] - min[2])
    rect.setAttribute('height', max[0] - min[0])
    svg.querySelector(group).append(rect)
    return rect
  }
  const boxes = world.filter(box => box.material !== 'deck').map(box => {
    const rect = rectangle('#footprints', box)
    if (box.min[1] > 0) rect.classList.add('overhead')
    return { box, rect }
  })
  const cells = tree.leaves.map(leaf => rectangle('#cells', leaf))

  return function draw(player, yaw, query) {
    if (panel.hidden) return
    runner.setAttribute('transform', `translate(${-player.z} ${player.x}) rotate(${yaw * 180 / Math.PI})`)
    for (const { box, rect } of boxes) rect.classList.toggle('candidate', query.boxes.includes(box))
    cells.forEach((rect, i) => rect.classList.toggle('visited', query.leaves.includes(tree.leaves[i])))
    visited.textContent = query.leaves.length + ' / ' + cells.length
    candidates.textContent = query.boxes.length + ' / ' + world.length
  }
}

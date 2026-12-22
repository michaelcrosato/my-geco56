// Film strips: several frames of each move side by side.
export function strips(moves, { frames = 6, across = 3, cell = [110, 150], ...all } = {}) {
  const cells = []
  moves.forEach((m) => { for (let i = 0; i < frames; i++) cells.push({ ...m, f: m.loop ? i / frames : i / (frames - 1), label: i ? undefined : String(m.label ?? m.clip) }) })
  return { cols: frames * across, cell, cells, all }
}

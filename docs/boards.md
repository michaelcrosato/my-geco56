# Boards
> `g.grid({ cols, rows })`: squares or hexagons for tactics, puzzles, farms and city builders, playable with any device.

```ts
const b = g.grid({ cols: 8, rows: 8, cell: 1.2, lines: '#000', pick: async (cell) => {
  if (cell.piece?.is('mine')) { chosen = cell.piece; b.mark('reach', b.reach(cell, 3).keys(), '#58b7ff') }
  else if (chosen && b.reach(b.of(chosen)!, 3).has(cell)) { b.mark('reach', []); await b.move(chosen, b.path(b.of(chosen)!, cell)!, { hop: 0.3 }) }
} })
let chosen: any
const knight = g.prop('chess_knight_white', { body: 'none', tag: 'mine' }); b.put(knight, b.at(2, 0))
```
- A **cell** has `c, r, pos, piece, data` (yours). `b.at(c, r)`, `b.under(place)`, `b.of(entity)`, `b.cells`.
- **Moving**: `put` at once, `await move(piece, cell | cells, { seconds, hop })`, `lift` off the board.
- **Finding**: `beside(cell, diagonals)`, `dist(a, b)`, `reach(from, steps, can, cost)` → Map of cell to steps, `path(from, to, can, cost)`, `runs(same, 3)` for match-three.
- **Showing**: `mark(name, cells, colour)`, `mark(name, [])` clears.
- **Dragging**: `drop: (piece, from, to) => legal(…)`; return false and it goes back.
- `hex: true` for hexagons; `can: (cell) => …` limits what can be highlighted.
- Use `controls: { pointer: true, confirm: true, cancel: true }`. Stick, arrows and remote move the highlight.
- Camera: `g.camera.follow([0, 0], { mode: 'top', distance: 14, pitch: 1 })`.

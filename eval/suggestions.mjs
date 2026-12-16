// Research only. The decision sees scores and the solver, never the labels.
export function suggest(ranks, solve, depth = 2) {
  const grid = ranks.map(row => row[0])
  const viable = () => ['solved', 'multiple_solutions'].includes(solve(grid).status)
  if (viable()) return null
  let candidate = null
  for (let i = 0; i < grid.length; i++) {
    for (const digit of ranks[i].slice(1, depth + 1)) {
      grid[i] = digit
      if (viable()) {
        if (candidate) return null
        candidate = {i, digit}
      }
    }
    grid[i] = ranks[i][0]
  }
  return candidate
}

export function study(solve) {
  const counts = {boards: 0, withErrors: 0, singleError: 0, suggested: 0,
    correct: 0, wrong: 0, fixedBoard: 0, wrongOnPerfect: 0}
  function measure(ranks, labels, depth) {
    const errors = labels.filter(([,d], i) => ranks[i][0] !== d).length
    counts.boards++
    if (errors) counts.withErrors++
    if (errors === 1) counts.singleError++
    const edit = suggest(ranks, solve, depth)
    if (!edit) return
    counts.suggested++
    if (labels[edit.i][1] === edit.digit) {
      counts.correct++
      if (errors === 1) counts.fixedBoard++
    } else {
      counts.wrong++
      if (!errors) counts.wrongOnPerfect++
    }
  }
  return {counts, measure}
}

MathWidgets.defineWidget('lights-out-board', w => {
  // The six lights form an open path. Each press also flips the adjacent lights.
  const initial = [true, true, true, true, true, false];
  let start = initial;
  const lights = w.state(start);
  const moves = w.state(0);

  function press(board, light) {
    return board.map((lit, i) => Math.abs(i - light) <= 1 ? !lit : lit);
  }

  w.grid({
    rows: 1, columns: 6, label: 'Six lights in an open path',
    cell(row, col) {
      return { text: col + 1, label: `Light ${col + 1}`, active: lights.value[col] };
    },
    onSelect(row, col) {
      lights.value = press(lights.value, col);
      moves.value++;
    }
  });
  function reset() {
    lights.value = start;
    moves.value = 0;
  }
  w.button('Reset board', reset);
  w.button('New puzzle', () => {
    // Scramble a dark board with legal presses so the result can be solved.
    let board = Array(6).fill(false);
    for (let i = 0; i < board.length; i++) {
      if (Math.random() < 0.5) board = press(board, i);
    }
    start = board.some(Boolean) ? board : initial;
    reset();
  });
  w.readout('Lights on', () => lights.value.filter(Boolean).length);
  w.readout('Moves', moves);
});

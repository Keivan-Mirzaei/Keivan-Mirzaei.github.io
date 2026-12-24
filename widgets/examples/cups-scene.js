MathWidgets.scene('cups-scene', s => {
  // Each cup has its own rotation. A flip describes a half-turn about the vessel's center.
  class Cup {
    constructor(number) {
      this.number = number;
      this.angle = s.state(0);
      this.element = document.createElement('span');
      this.element.innerHTML = `
        <svg viewBox="0 0 120 134" style="display:block;width:min(100%,7rem);margin:auto" aria-hidden="true">
          <ellipse cx="60" cy="118" rx="38" ry="5" fill="var(--widget-area)" opacity=".14"/>
          <g stroke="var(--widget-accent)" stroke-width="1.8" stroke-linejoin="round">
            <path d="M41 32 Q60 24 79 32 L95 99 Q60 113 25 99 Z" fill="var(--widget-area)" fill-opacity=".18"/>
            <path d="M46 45 L36 87" stroke="var(--widget-surface)" stroke-width="4" stroke-linecap="round"/>
            <ellipse cx="60" cy="32" rx="19" ry="6" fill="var(--widget-surface)"/>
            <ellipse cx="60" cy="99" rx="35" ry="9" fill="var(--widget-surface)"/>
            <ellipse cx="60" cy="99" rx="27" ry="5" fill="var(--widget-area)" fill-opacity=".5" stroke="none"/>
          </g>
        </svg>
        <span part="cup-caption"></span>`;
      const vessel = this.element.querySelector('g');
      const caption = this.element.querySelector('span');
      s.watch(() => {
        vessel.setAttribute('transform', `rotate(${this.angle.value} 60 65.5)`);
        caption.textContent = `Cup ${number} · ${this.up ? 'Up' : 'Down'}`;
      });
    }
    get up() { return (this.angle.target / 180) % 2 === 1; }
    get label() { return `Cup ${this.number}, facing ${this.up ? 'up' : 'down'}`; }
    flip() { return this.angle.to(this.angle.target + 180, { duration: 350 }); }
  }

  const cups = s.row(3, i => new Cup(i + 1));
  const selected = s.select(cups, { limit: 2 });
  const moves = s.state(0);

  s.button('Flip selected', () => {
    s.play(...selected.map(cup => cup.flip()));
    moves.value++;
    selected.clear({ focus: true });
  }).enabledWhen(() => selected.length === 2 && !s.playing);

  s.history();
  s.readout('Moves', moves);
  s.readout('Facing up', () => `${cups.filter(cup => cup.up).length} of ${cups.length}`);
  s.expose(() => ({ moves: moves.value, facingUp: cups.map(cup => cup.up) }));
});

MathWidgets.scene('counter-lab', s => {
  const count = s.state(0);

  s.layout({ results: 'top' });
  s.readout('Count', count).class('total');

  s.button('Add one', () => { count.value++; })
    .class('primary');

  s.button('Reset', () => { count.value = 0; })
    .class('danger');
});

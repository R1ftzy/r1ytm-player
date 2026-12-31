r1ytm.plugins.add({
  id: 'ab-loop',
  name: 'A-B loop',
  about: 'Repeat part of a song',
  color: '#61dafb',
  cover: [
    '........................',
    '...............A........',
    '...............AA.......',
    '...............AAA......',
    '....AAAAAAAAAAAAAAA.....',
    '....AAAAAAAAAAAAAAA.....',
    '....AA.........AAA......',
    '....AA.........AA.......',
    '....AA.........A........',
    '....AA..##...###........',
    '....AA.#..#..#..#.......',
    '....AA.####..###........',
    '.......#..#..#..#.AA....',
    '.......#..#..###..AA....',
    '..................AA....',
    '........A.........AA....',
    '.......AA.........AA....',
    '......AAA.........AA....',
    '.....AAAAAAAAAAAAAAA....',
    '.....AAAAAAAAAAAAAAA....',
    '......AAA...............',
    '.......AA...............',
    '........A...............',
    '........................',
  ],
  start(r1) {
    let a = null, b = null;
    const clear = () => { a = b = null; };

    function press() {
      const now = r1.player.time;
      if (a === null) a = now;
      else if (b === null && now > a) b = now;
      else clear();
    }

    const label = () => (a === null ? 'Loop: mark the start' : b === null ? 'Loop: mark the end' : 'Loop: clear');
    r1.bar.addButton({ icon: 'repeat', label, active: () => a !== null, run: press });
    r1.commands.add({ id: 'mark', label: 'A-B loop: next step', key: 'Alt+Shift+R', run: press });

    r1.on('time', ({ time }) => {
      if (b !== null && time >= b) r1.player.seek(a);
    });
    r1.on('song', clear);
  },
});

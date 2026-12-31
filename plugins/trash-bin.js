r1ytm.plugins.add({
  id: 'trash-bin',
  name: 'Trash bin',
  about: 'Never play a song again',
  color: '#e84a5f',
  cover: [
    '........................',
    '........................',
    '..........#######.......',
    '..........#######.......',
    '..........#.....#.......',
    '..........#.....#.......',
    '........###...###.......',
    '........###...###.......',
    '........................',
    '........................',
    '..........AAAA..........',
    '....AAAAAAAAAAAAAAAA....',
    '....AAAAAAAAAAAAAAAA....',
    '....aaaaaaaaaaaaaaaa....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '.....lldlldlldlldll.....',
    '......dddddddddddd......',
    '........................',
  ],
  start(r1) {
    const songs = () => r1.storage.get('songs', {});
    const binned = id => id in songs();

    function put(item, inBin) {
      const all = songs();
      if (inBin) all[item.id] = item.title;
      else delete all[item.id];
      r1.storage.set('songs', all);
    }

    r1.menu.add({
      label: item => (binned(item.id) ? 'Take out of the trash bin' : 'Never play this song'),
      run(item) {
        const inBin = !binned(item.id);
        put(item, inBin);
        r1.toast(inBin ? 'Never playing this again' : 'Out of the trash bin',
          { label: 'Undo', run: () => put(item, !inBin) });
        if (inBin && item.playing) r1.player.next();
      },
    });

    r1.commands.add({
      id: 'empty',
      label: 'Trash bin: empty it',
      run() {
        const before = songs();
        r1.storage.set('songs', {});
        r1.toast('Trash bin emptied', { label: 'Undo', run: () => r1.storage.set('songs', before) });
      },
    });

    r1.on('song', song => {
      if (binned(song.id)) r1.player.next();
    });
  },
});

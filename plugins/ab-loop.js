r1ytm.plugins.add({
  id: 'ab-loop',
  name: 'A-B loop',
  about: 'Repeat a section',
  color: '#61dafb',
  icon: 'M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z',
  start(r1) {
    const JUMP = 3;                     // seconds: more at once is a seek, not the song playing on
    let loop = null, last = 0;          // loop: [A, B] in seconds. A after B: A to the end, then the start to B
    const over = () => loop[0] > loop[1];
    const inside = t => (over() ? t >= loop[0] - 0.5 || t <= loop[1] : t >= loop[0] - 0.5 && t <= loop[1]);
    const go = t => { last = t; r1.player.seek(t); };

    // one click: A is here, B a little further (in a long song more, so the two are apart on the line). Again: no loop
    function toggle() {
      if (loop) { loop = null; return; }
      const { time, duration } = r1.player;
      if (!duration) return;
      const b = Math.min(duration, time + Math.max(10, duration / 20));
      loop = [Math.max(0, Math.min(time, b - 2)), b];
      last = time;
    }

    r1.bar.addButton({
      icon: 'M3 4h5v2H5v12h3v2H3zM16 4h5v16h-5v-2h3V6h-3zM11 8h2v8h-2z',
      label: () => (loop ? 'Stop the loop' : 'Loop a part'),
      active: () => !!loop,
      run: toggle,
    });
    r1.commands.add({ id: 'mark', label: 'A-B loop: start or stop', key: 'Alt+Shift+R', run: toggle });
    r1.bar.addRange({
      loop: true,
      range: () => loop,
      change(next) {
        loop = next;
        if (!inside(r1.player.time)) go(Math.min(loop[0], r1.player.duration - 1));
      },
    });

    r1.on('time', ({ time, duration }) => {
      if (!loop) return;
      // the user went somewhere else in the song: the loop is over
      if (Math.abs(time - last) > JUMP && !inside(time)) { loop = null; return; }
      last = time;
      const end = duration - 0.6;       // back before the next song starts
      if (time >= end) go(over() ? 0 : loop[0]);
      else if (time >= loop[1] && !(over() && inside(time))) go(loop[0] < end ? loop[0] : 0);
    });
    r1.on('song', () => { loop = null; });
  },
});

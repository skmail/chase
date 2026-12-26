// Plays the lion in a film by a list, always the same way: "right:14-15.3,left:16-17,ahead:18-20,back:21-22,leap:15.6", in seconds of the watcher.
export function player(list) {
  const events = list.split(',').filter(Boolean).map((one) => { const [what, time] = one.split(':'); const [from, to = from] = time.split('-').map(Number); return { what, from, to }; });
  let last = Infinity;
  return (hand, t) => {
    const holds = (what) => (events.some((one) => one.what === what && t >= one.from && t < one.to) ? 1 : 0);
    hand.wish.aside = holds('right') - holds('left');
    hand.wish.ahead = holds('ahead') - holds('back');
    if (events.some(({ what, from }) => what === 'leap' && from > last && from <= t)) hand.wish.leap = true;
    last = t;
  };
}

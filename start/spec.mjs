// Words of the start page. The page itself is made by start/make.mjs in amogh-code.github.io.
export default {
  name: 'Chip from sand', tag: 'a computer made of one simple part', icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath d='M4 5h10a11 11 0 0 1 0 22H4z' fill='%23c4122f'/%3E%3Ccircle cx='28' cy='16' r='3' fill='%23c4122f'/%3E%3C/svg%3E",
  line: 'Flip two switches, then zoom out until they are a whole computer playing a game.',
  start: 'Flip the first switch', card: 'shots/chip.jpg',
  facts: [['time', '10 minutes'], ['phone', 'Phone or laptop'], ['heart', 'No maths needed']],
  theme: { fw: .62, preload: ['fonts/routed-gothic.woff2', 'fonts/routed-gothic-wide.woff2'],
    fonts: `@font-face{font-family:Routed;src:url(fonts/routed-gothic.woff2) format("woff2");font-display:swap}@font-face{font-family:RoutedWide;src:url(fonts/routed-gothic-wide.woff2) format("woff2");font-display:swap}`,
    vars: { bg: '#f1f4f4', ink: '#19161a', weight: 400, head: 'RoutedWide,Routed,sans-serif', body: 'Routed,"Avenir Next Condensed",sans-serif', hw: 400, bw: 400, track: '0', pop: '#c4122f', popink: '#fff', r: '0', band: '#c4122f', bandink: '#fff', card: '#fbfcfc', truth: '#c4122f', frame: '1.5px solid #19161a', pr: '0', br: '0', focus: '100% 30%', takesize: 'clamp(36px,5.4vw,90px)' },
    css: 'html{font-size:20px;line-height:1.4}h1,h2{line-height:1}.take .go,.end .go{background:#fff;color:#19161a}.guess{background:linear-gradient(#a9cfe261 1px,transparent 1px) 0 0/26px 26px,linear-gradient(90deg,#a9cfe261 1px,transparent 1px) 0 0/26px 26px,#fbfcfc}.facts{font-size:18px}@media(max-width:820px){html{font-size:19px}}' },
  idea: ['What is a computer made of?', 'Sand, melted into silicon and cut into tiny switches. Four switches make a gate. A gate answers one small question: are both of these on?', 'That is the only part there is. Gates add numbers, remember them and choose between them. It just takes a lot of them.'],
  guess: { type: 'bars', ask: 'How many of these gates does it take to run a small game?', max: 100000, step: 500, start: 1000, truth: 28761, unit: ' gates', mine: 'Your guess', real: 'This computer', why: '28,761, all the same. Each one is on the page, working, and you can zoom in on any of them.' },
  take: ['Nobody is too slow for this. It was only ever shown too fast.', 'A computer looks like magic because you meet it finished. Start from one switch and there is no step you can’t follow.'],
  how: 'What you do', steps: [['Zoom', 'From two switches out to the whole chip, or down to the atoms. Slow it until you can watch one sum happen.'], ['Build', 'Eight small puzzles. Join gates with a finger. Each part you finish goes into the real chip, and the game runs on it.'], ['Break', 'Tap any gate to burn it out. Watch the game go strange, and see which tests the chip still passes.']],
  know: [['real', 'What is real', 'Every gate and every wire works. The chip passes 46 official tests for real processors of its kind. Press Prove to run them.'], ['limit', 'What isn’t', 'It was never made in a factory. The screen and the main memory sit outside the chip and aren’t built from gates.'], ['laptop', 'Just want to look?', 'Press Zoom out and do nothing. The games play themselves until you touch a key.']],
  end: 'It starts with two switches.',
};

# Chip from sand

**Flip two switches, then zoom out until they are a whole computer playing a game.**

Play it: https://amogh-code.github.io/chip-from-sand/

![The whole chip, running a program](shots/1.jpg)

Built by Amogh Sai Krishnan. More: [All my cool projects](https://amogh-code.github.io/)

## What it is

A real 32-bit RISC-V processor (RV32I with multiply) made of 28,761 two-input NAND gates and nothing else. All of them are on the page, placed, wired and working. You can zoom from the whole chip down to one gate, its four transistors and the silicon atoms, slow time until one sum fills the screen, build eight of the parts yourself and run the computer on them, or burn out a gate and watch the game go strange.

No server, no framework, no build step, no AI inside.

## How it is checked

| Check | Result |
|---|---|
| Official RISC-V tests (`rv32ui` and the four multiply tests, without `ma_data`) | 46 of 46 pass |
| Random programs in step with a separate model of the processor | 60 programs, 13,000 steps each, no difference |
| Fast simulator against the gate-by-gate one, every wire, every tick | 46 million comparisons, no difference |
| The drawing against the circuit | 7,674 wires, 24,442 ends, no gaps, no shorts |
| The same tests after swapping in the workshop's own parts | 46 of 46 pass |
| Do the checks notice mistakes? | A cut wire and a short are both caught. The official tests notice 103 of 150 single broken gates |

```
npm test                    # everything that needs no browser, about half a minute
node test/browser.mjs       # plays the page, needs Playwright and Chrome
python3 -m http.server      # then open http://localhost:8000
```

## Where things are

| | |
|---|---|
| `src/cells.js`, `src/cpu.js` | the parts as NAND gates, and the processor made of them |
| `src/compile.js` | turns the gates into WebAssembly |
| `src/slow.js` | the gate-by-gate simulator |
| `src/iss.js` | the separate model it is checked against |
| `src/floor.js`, `src/route.js`, `src/leaf.js` | where parts sit and how wires find their way |
| `src/puzzles.js` | the eight parts you can build |
| `programs/` | the games, in C |
| `app/` | what you see |
| `tools/` | rebuild the layout (about 100 seconds), programs, tests and pictures |
| `start/spec.mjs` | the words of the start page (`index.html` is generated from them) |

## Limits

- The 64 KB of memory and the screen are ordinary arrays outside the chip.
- No divide, no interrupts, no unaligned access.
- Wires are instant and a gate can drive any number of others.
- It was never manufactured, and the layout ignores what a factory would need.
- Tested in Chrome only so far, not yet in Safari or on a real phone.

Sources are in `project.json` and under Know on the page. Licences of the tests and the typeface are in `THIRD-PARTY.md`.

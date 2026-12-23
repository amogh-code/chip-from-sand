// Snake. Arrow keys steer; leave it alone and it plays itself.
#include "chip.h"
#define W 32
#define H 24
static u8 grid[H][W]; static u8 sx[512], sy[512];
static void cell(int x, int y, int c) { rect(x * 4, y * 4, 3, 3, c); }
int main(void) {
  mode(128, 96); rnd_state = SEED | 1;
  PALETTE[0] = rgb(14, 20, 18); PALETTE[1] = rgb(120, 214, 120); PALETTE[2] = rgb(235, 70, 60); PALETTE[3] = rgb(196, 245, 170); PALETTE[4] = rgb(56, 74, 66);
  static const signed char DX[4] = {0, 1, 0, -1}, DY[4] = {-1, 0, 1, 0};
  int idle = 999;
  for (;;) {
    rect(0, 0, 128, 96, 0); for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) grid[y][x] = 0;
    int head = 0, tail = 0, len = 5, x = 8, y = 12, d = 1, fx = 20, fy = 12, alive = 1;
    cell(fx, fy, 2);
    while (alive) {
      int want = d;
      for (int w = 0; w < 4; w++) {
        u32 k = KEYS; if (k) idle = 0; else if (idle < 999) idle++;
        if (k & UP) want = 0; else if (k & RIGHT) want = 1; else if (k & DOWN) want = 2; else if (k & LEFT) want = 3;
        frame();
      }
      if (idle > 200) {                                   // look one step ahead in each direction, prefer the food
        int best = 9999; want = d;
        for (int t = 0; t < 4; t++) {
          int nx = x + DX[t], ny = y + DY[t];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || grid[ny][nx]) continue;
          int free = 0; for (int s = 0; s < 4; s++) { int ax = nx + DX[s], ay = ny + DY[s]; if (ax >= 0 && ay >= 0 && ax < W && ay < H && !grid[ay][ax]) free++; }
          int dx = nx - fx, dy = ny - fy, score = (dx < 0 ? -dx : dx) + (dy < 0 ? -dy : dy) + (free == 0 ? 500 : free == 1 ? 6 : 0);
          if (score < best) { best = score; want = t; }
        }
      }
      if (((want + 2) & 3) != d) d = want;
      if (grid[y][x]) cell(x, y, 1);
      x += DX[d]; y += DY[d];
      if (x < 0 || y < 0 || x >= W || y >= H || grid[y][x]) { alive = 0; break; }
      grid[y][x] = 1; cell(x, y, 3); sx[head] = x; sy[head] = y; head = (head + 1) & 511;
      if (x == fx && y == fy) { if (len < 400) len += 3; TONE = 660; do { fx = rnd() & 31; fy = (rnd() & 31) * 3 >> 2; } while (grid[fy][fx]); cell(fx, fy, 2); }
      if (((head - tail) & 511) > len) { int ax = sx[tail], ay = sy[tail]; tail = (tail + 1) & 511; grid[ay][ax] = 0; cell(ax, ay, 0); }
    }
    TONE = 110;
    for (int i = 0; i < 50; i++) { if (i < 24) for (int k = 0; k < 128; k += 4) *(u32 *)at(k, i * 4) = 0x04040404; frame(); }
  }
}

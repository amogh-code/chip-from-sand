// Conway's Game of Life, with gliders thrown in. Fire scatters new cells.
#include "chip.h"
#define W 64
#define H 48
static u8 a[H + 2][W + 2], b[H + 2][W + 2];
int main(void) {
  mode(W, H); rnd_state = SEED | 1;
  for (int i = 0; i < 16; i++) PALETTE[i] = i == 0 ? rgb(12, 18, 30) : rgb(24 + i * 5, 40 + i * 9, 70 + i * 9);
  PALETTE[15] = rgb(255, 232, 170); PALETTE[14] = rgb(255, 170, 80);
  int still = 0, n = 0;
  for (;;) {
    if ((KEYS & FIRE) || still == 0) { for (int y = 1; y <= H; y++) for (int x = 1; x <= W; x++) a[y][x] = (rnd() & 7) < 2; still = 500; }
    still--;
    for (int y = 1; y <= H; y++) { a[y][0] = a[y][W]; a[y][W + 1] = a[y][1]; }
    for (int x = 0; x <= W + 1; x++) { a[0][x] = a[H][x]; a[H + 1][x] = a[1][x]; }
    for (int y = 1; y <= H; y++) {
      u8 *u = a[y - 1], *m = a[y], *d = a[y + 1], *q = b[y], *p = FB + ((y - 1) << 7);
      int l = u[0] + m[0] + d[0], c = u[1] + m[1] + d[1];
      for (int x = 1; x <= W; x++) {
        int r = u[x + 1] + m[x + 1] + d[x + 1], s = l + c + r, v = s == 3 || (s == 4 && m[x]);
        q[x] = v; int o = p[x - 1]; p[x - 1] = v ? (m[x] ? 14 : 15) : o > 11 ? 11 : o ? o - 1 : 0;
        l = c; c = r;
      }
    }
    for (int y = 1; y <= H; y++) for (int x = 0; x < W + 2; x += 1) a[y][x] = b[y][x];
    n++; frame();
  }
}

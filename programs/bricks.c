// Break the wall. Left and right move the bat; leave it alone and it plays itself.
#include "chip.h"
static u8 brick[6][16];
int main(void) {
  mode(128, 96); rnd_state = SEED | 1;
  static const u32 C[8] = {0x10131c, 0xe8443f, 0xf0803c, 0xf2c14b, 0x6dbf6a, 0x4a9fd8, 0x8f78d0, 0xf4f1e6};
  for (int i = 0; i < 8; i++) PALETTE[i] = C[i];
  int idle = 999;
  for (;;) {
    rect(0, 0, 128, 96, 0); int left = 96, bat = 52, x = 60 << 8, y = 60 << 8, vx = 180, vy = -330, ox = 60, oy = 60;
    for (int r = 0; r < 6; r++) for (int c = 0; c < 16; c++) { brick[r][c] = 1; rect(c * 8, 10 + r * 5, 7, 4, r + 1); }
    while (left && y < (96 << 8)) {
      u32 k = KEYS; if (k) idle = 0; else if (idle < 999) idle++;
      int nb = bat;
      if (idle > 200) { int t = (x >> 8) - 11 + ((left & 7) - 3), s = t - bat; nb += s > 3 ? 3 : s < -3 ? -3 : s; } else nb += (k & RIGHT ? 3 : 0) - (k & LEFT ? 3 : 0);
      if (nb < 0) nb = 0; if (nb > 104) nb = 104;
      if (nb != bat) { rect(bat, 90, 24, 3, 0); bat = nb; }
      rect(bat, 90, 24, 3, 7);
      x += vx; y += vy;
      if (x < 0) { x = 0; vx = -vx; } if (x > (125 << 8)) { x = 125 << 8; vx = -vx; } if (y < 0) { y = 0; vy = -vy; }
      int px = x >> 8, py = y >> 8;
      if (vy > 0 && py >= 87 && py < 92 && px > bat - 3 && px < bat + 24) { vy = -vy; vx = (px - bat - 10) * 28 + (int)(rnd() & 31) - 16; TONE = 220; }
      int r = py - 10; if (r >= 0 && r < 30) { int c = (px + 1) >> 3; r = r * 13 >> 6; if (r < 6 && c < 16 && brick[r][c]) { brick[r][c] = 0; left--; rect(c * 8, 10 + r * 5, 7, 4, 0); vy = -vy; TONE = 440 + r * 60; } }
      rect(ox, oy, 3, 3, 0); if (oy > 6 && oy < 42) for (int q = 0; q < 6; q++) for (int c = ox >> 3; c <= (ox + 3) >> 3 && c < 16; c++) if (brick[q][c]) rect(c * 8, 10 + q * 5, 7, 4, q + 1);
      if (py < 94) rect(px, py, 3, 3, 7); ox = px; oy = py > 93 ? 93 : py;
      frame();
    }
    for (int i = 0; i < 40; i++) frame();
  }
}

// The Mandelbrot set, zooming in. Every pixel is a long chain of multiplications.
#include "chip.h"
int main(void) {
  mode(128, 96);
  static const u8 G[6][3] = { {10,14,40}, {24,86,140}, {150,208,214}, {255,240,200}, {244,150,50}, {120,26,40} };
  for (int i = 0; i < 64; i++) { int k = i < 60 ? (i * 5 * 17) >> 10 : 4, f = i * 5 * 17 - (k << 10); if (f > 1023) f = 1023;
    PALETTE[i] = rgb(G[k][0] + ((G[k+1][0] - G[k][0]) * f >> 10), G[k][1] + ((G[k+1][1] - G[k][1]) * f >> 10), G[k][2] + ((G[k+1][2] - G[k][2]) * f >> 10)); }
  PALETTE[63] = 0x0b0a12;
  int cx = -6107, cy = 923, step = 3200;                         // 1.0 = 8192
  for (int i = 0; ; i++) {
    int s = step;
    for (int b = 4; b >= 1; b >>= 1)                                       // coarse picture first, then sharper
      for (int y = 0; y < 96; y += b) {
        for (int x = 0; x < 128; x += b) {
          if (b < 4 && !(x & b) && !(y & b)) continue;
          int cr = cx * 16 + (x - 64) * s, ci = cy * 16 + (y - 48) * s, zr = 0, zi = 0, n = 0;   // 1.0 = 2^17
          for (; n < 63; n++) {
            int r = zr >> 4, m = zi >> 4, r2 = r * r >> 9, i2 = m * m >> 9;
            if (r2 + i2 > 4 << 17) break;
            zi = (r * m >> 8) + ci; zr = r2 - i2 + cr;
          }
          for (int v = 0; v < b; v++) for (int h = 0; h < b; h++) *at(x + h, y + v) = n;
        }
        if ((y & 3) == 0) frame();
      }
    for (int k = 0; k < 40; k++) frame();
    step = step * 3 >> 2; if (step < 14) step = 3200;
  }
}

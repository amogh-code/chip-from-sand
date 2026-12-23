// A spinning, shaded ring, after Andy Sloane's donut.c, in whole numbers only.
#include "chip.h"
#define W 64
#define H 48
static u16 depth[W * H]; static int inv[1024];
int main(void) {
  mode(W, H);
  for (int i = 0; i < 64; i++) PALETTE[i] = i ? rgb(70 + i * 185 / 63, 14 + i * i * 200 / 3969, 30 + i * i * i / 1500) : 0x0d0c14;
  for (int i = 1; i < 1024; i++) inv[i] = (1 << 20) / i;
  for (int A = 20, B = 0;; A += 3, B += 2) {
    for (int y = 0; y < H; y++) for (int x = 0; x < W; x += 4) *(u32 *)at(x, y) = 0;
    for (int i = 0; i < W * H; i++) depth[i] = 0;
    int cA = cosine(A), sA = sine(A), cB = cosine(B), sB = sine(B);
    for (int j = 0; j < 256; j += 8) {
      int ct = cosine(j), st = sine(j), h = ct + 32768;                    // ring radius 2, tube radius 1
      for (int i = 0; i < 256; i += 4) {
        int sp = sine(i), cp = cosine(i);
        if ((st * cA >> 14) + ((sp * ct >> 14) * sA >> 14) > 1200) continue;   // facing away
        int hs = (h * (sp >> 2)) >> 12, hc = (h * (cp >> 2)) >> 12;
        int t = (hs * (cA >> 2) >> 12) - (st * sA >> 14);
        int z = ((hs * (sA >> 2) >> 12) + (st * cA >> 14)) + 5 * 16384;      // 1.0 = 16384
        int iz = inv[z >> 7];
        int X = (hc * (cB >> 2) >> 12) - (t * (sB >> 2) >> 12), Y = (hc * (sB >> 2) >> 12) + (t * (cB >> 2) >> 12);
        int px = 32 + ((X >> 4) * iz * 3 >> 20), py = 24 + ((Y >> 4) * iz * 3 >> 20);
        if (px < 0 || px >= W - 2 || py < 0 || py >= H - 2) continue;
        int near = 40000 - (z >> 2);
        int n = (((st * sA >> 14) - ((sp * ct >> 14) * cA >> 14)) * cB >> 14) - ((sp * ct >> 14) * sA >> 14) - (st * cA >> 14) - ((cp * ct >> 14) * sB >> 14);
        int c = (n * 42 >> 14) + 6; c = c < 6 ? 6 : c > 63 ? 63 : c;
        // each point covers a small square, larger when it is close, and the nearest wins
        u16 *d = depth + py * W + px; u8 *p = at(px, py);
        int size = z < 64000 ? 3 : 2;
        for (int v = 0; v < size; v++, d += W, p += 128)
          for (int u = 0; u < size; u++) { int n2 = near - ((u + v) << 6); if (n2 > d[u]) { d[u] = n2; p[u] = c; } }
      }
    }
    frame();
  }
}

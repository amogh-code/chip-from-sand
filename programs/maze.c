// A maze in 3D. Arrow keys walk; leave it alone and it explores by itself.
#include "chip.h"
#define W 64
#define H 48
static const char MAP[16][17] = {
  "1111111111111111", "1000000100000001", "1011110101111101", "1010000000100001", "1010222220101101", "1000200020001001", "1110200000111011", "1000200020100001",
  "1011222220101111", "1010000000100001", "1010333033301101", "1000300000300001", "1011300000301101", "1000333333300101", "1010000000000001", "1111111111111111" };
static int inverse[1024];
static int wall(int x, int y) { return MAP[y >> 10 & 15][x >> 10 & 15] - '0'; }
int main(void) {
  mode(W, H);
  static const u8 hue[4][3] = { {0,0,0}, {214,150,92}, {104,150,104}, {74,128,170} };
  for (int k = 1; k < 4; k++) for (int s = 0; s < 32; s++) PALETTE[k * 32 + s] = rgb(hue[k][0] * s >> 5, hue[k][1] * s >> 5, hue[k][2] * s >> 5);
  for (int i = 0; i < 24; i++) { PALETTE[i] = rgb(34 - i, 40 - i, 58 - i); PALETTE[176 + i] = rgb(18, 15, 12); PALETTE[200 + i] = rgb(38 + i * 4, 31 + i * 3, 27 + i * 2); }
  for (int i = 1; i < 1024; i++) inverse[i] = 262144 / i;                 // 2^18 / i
  int px = 1536, py = 1536, a = 0, idle = 999, goal = 0, turn = 0, walk = 0;
  for (;;) {
    u32 k = KEYS;
    if (k) idle = 0; else if (idle < 999) idle++;
    if (idle > 150) {                                                    // on its own: go straight, turn at walls
      if (turn == 0) {
        int cx = (px & 1023) - 512, cy = (py & 1023) - 512, mid = (cx < 40 && cx > -40) && (cy < 40 && cy > -40);
        a = goal & 255;
        if (mid && walk > 10) {
          int g = goal, dx = cosine(g) >> 4, dy = sine(g) >> 4, l = wall(px + dy, py - dx), r = wall(px - dy, py + dx), f = wall(px + dx, py + dy);
          if (f || (rnd() & 3) == 0) { if (!r && (l || rnd() & 1)) goal += 64; else if (!l) goal -= 64; else if (f) goal += 128; }
          turn = goal - a; if (turn) walk = 0;
          px += (512 - (px & 1023)); py += (512 - (py & 1023));
        }
        if (turn == 0) k = UP;
      }
      if (turn > 0) { a += 4; turn -= 4; } else if (turn < 0) { a -= 4; turn += 4; }
    } else { turn = 0; goal = (a + 32) & 192; walk = 11; if (k & LEFT) a -= 3; if (k & RIGHT) a += 3; }
    rnd_state = rnd_state ? rnd_state : SEED | 1;
    int go = (k & UP ? 1 : 0) - (k & DOWN ? 1 : 0);
    if (go) {
      int dx = go * cosine(a) >> 8, dy = go * sine(a) >> 8;
      if (!wall(px + dx * 4, py)) px += dx; if (!wall(px, py + dy * 4)) py += dy;
      walk++;
    }
    int ca = cosine(a), sa = sine(a), bob = go ? sine(walk * 12) >> 13 : 0;
    for (int x = 0; x < W; x++) {
      int off = (x * 2 - W + 1) * 215;                                    // field of view about 80 degrees
      int rx = ca - (sa * off >> 14), ry = sa + (ca * off >> 14);
      int ax = (rx < 0 ? -rx : rx) >> 6, ay = (ry < 0 ? -ry : ry) >> 6;
      int ix = ax ? inverse[ax] : 262144, iy = ay ? inverse[ay] : 262144;  // distance per cell, 1.0 = 1024
      int mx = px >> 10, my = py >> 10, fx = px & 1023, fy = py & 1023;
      int tx = ((rx < 0 ? fx : 1024 - fx) * ix) >> 10, ty = ((ry < 0 ? fy : 1024 - fy) * iy) >> 10, sx = rx < 0 ? -1 : 1, sy = ry < 0 ? -1 : 1, side, t, c;
      do { if (tx < ty) { t = tx; tx += ix; mx += sx; side = 0; } else { t = ty; ty += iy; my += sy; side = 1; } c = MAP[my & 15][mx & 15] - '0'; } while (!c);
      int d = t >> 3; if (d < 1) d = 1; if (d > 1023) d = 1023;
      int h = (inverse[d] * 9) >> 9, top = ((H - h) >> 1) + bob, bot = top + h;
      int u = side ? (px + (rx * (t >> 4) >> 10)) & 1023 : (py + (ry * (t >> 4) >> 10)) & 1023;
      int light = 31 - (d >> 5); if (side) light -= 6; if (light < 6) light = 6;
      if (u < 40 || u > 984) light -= 4;
      int col = c * 32 + light;
      if (top < 0) top = 0; if (bot > H) bot = H;
      u8 *p = FB + x; int y = 0;
      for (; y < top; y++, p += 128) *p = y;
      for (; y < bot; y++, p += 128) *p = col;
      for (; y < H; y++, p += 128) *p = 176 + y;
    }
    frame();
  }
}

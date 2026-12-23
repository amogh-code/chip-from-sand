// What a program can see: 64 KB of memory, a 128-byte-wide picture at 0x8000, and a few device addresses.
#include "sine.h"
typedef unsigned char u8; typedef unsigned short u16; typedef unsigned int u32;
#define SCREEN ((volatile u8 *)0x8000)
#define FB ((u8 *)0x8000)
#define FRAME (*(volatile u32 *)0x10000)
#define MODE (*(volatile u32 *)0x10004)
#define TONE (*(volatile u32 *)0x10008)
#define KEYS (*(volatile u32 *)0x10010)
#define SEED (*(volatile u32 *)0x10014)
#define PALETTE ((volatile u32 *)0x10400)
enum { UP = 1, DOWN = 2, LEFT = 4, RIGHT = 8, FIRE = 16 };
static inline void mode(int w, int h) { MODE = w | h << 8; }
static inline void frame(void) { FRAME = 1; }                    // show the picture, wait for the next one
static inline int sine(int a) { return SINE[a & 255]; }
static inline int cosine(int a) { return SINE[(a + 64) & 255]; }
static inline u32 rgb(int r, int g, int b) { return r << 16 | g << 8 | b; }
static u32 rnd_state;
static inline u32 rnd(void) { u32 x = rnd_state; x ^= x << 13; x ^= x >> 17; x ^= x << 5; return rnd_state = x; }
static inline void rect(int x, int y, int w, int h, int c) { for (int j = 0; j < h; j++) { u8 *p = FB + ((y + j) << 7) + x; for (int i = 0; i < w; i++) p[i] = c; } }
static inline u8 *at(int x, int y) { return FB + (y << 7) + x; }

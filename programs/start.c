// First code to run, plus the helpers a chip without a divider needs.
int main(void);
__attribute__((naked, section(".text.init"))) void _start(void) { __asm__("lui sp, 8\n jal main\n ecall\n"); }
unsigned __udivsi3(unsigned a, unsigned b) { unsigned q = 0, r = 0; for (int i = 31; i >= 0; i--) { r = r << 1 | (a >> i & 1); if (r >= b) { r -= b; q |= 1u << i; } } return q; }
int __divsi3(int a, int b) { unsigned q = __udivsi3(a < 0 ? -a : a, b < 0 ? -b : b); return (a ^ b) < 0 ? -q : q; }
unsigned __umodsi3(unsigned a, unsigned b) { return a - __udivsi3(a, b) * b; }
int __modsi3(int a, int b) { return a - __divsi3(a, b) * b; }
void *memset(void *d, int c, unsigned n) { unsigned char *p = d; while (n--) { *p++ = c; __asm__ volatile(""); } return d; }
void *memcpy(void *d, const void *s, unsigned n) { unsigned char *p = d; const unsigned char *q = s; while (n--) { *p++ = *q++; __asm__ volatile(""); } return d; }

// Smallest possible environment for the official riscv-tests: no CSRs, result reported through ecall.
#ifndef _ENV_CHIP_H
#define _ENV_CHIP_H
#define RVTEST_RV32U .macro init; .endm
#define RVTEST_RV64U .macro init; .endm
#define TESTNUM gp
#define RVTEST_CODE_BEGIN .section .text.init; .globl _start; _start: li gp, 0; init;
#define RVTEST_CODE_END
#define RVTEST_PASS li a0, 1; ecall;
#define RVTEST_FAIL li a0, 2; ecall;
#define EXTRA_DATA
#define RVTEST_DATA_BEGIN EXTRA_DATA .align 4; .global begin_signature; begin_signature:
#define RVTEST_DATA_END .align 4; .global end_signature; end_signature:
#endif

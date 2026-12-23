#!/bin/sh
# Builds the official RISC-V instruction tests (github.com/riscv-software-src/riscv-tests) for this chip.
# usage: tools/build-tests.sh path/to/riscv-tests
set -e
T=$1; H=$(cd "$(dirname "$0")" && pwd); O=$(mktemp -d)
for f in "$T"/isa/rv32ui/*.S "$T"/isa/rv32um/mul*.S; do
  n=$(basename "$f" .S)
  case $n in ma_data) continue;; esac          # misaligned access is optional and not built into this chip
  clang --target=riscv32 -march=rv32i_zmmul_zifencei -mabi=ilp32 -mno-relax -nostdlib -static -I"$H/env" -I"$T/isa/macros/scalar" -fuse-ld=lld -Wl,-T,"$H/env/link.ld" -o "$O/$n.elf" "$f"
  llvm-objcopy -O binary "$O/$n.elf" "$O/$n.bin"
done
node "$H/pack.mjs" "$O" "$H/../data/tests.json"

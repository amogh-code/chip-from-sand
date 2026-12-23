#!/bin/sh
# Compiles programs/*.c for the chip and packs them, with a listing of the machine code, into data/programs.json.
set -e
cd "$(dirname "$0")/.."; O=$(mktemp -d)
for f in programs/*.c; do
  n=$(basename "$f" .c); [ "$n" = start ] && continue
  clang --target=riscv32 -march=rv32i_zmmul -mabi=ilp32 -mno-relax -O2 -ffreestanding -fno-vectorize -nostdlib -static -fuse-ld=lld -Wl,-T,tools/env/link.ld -Wno-everything -o "$O/$n.elf" programs/start.c "$f"
  llvm-objcopy -O binary "$O/$n.elf" "$O/$n.bin"; echo "$n $(stat -c %s "$O/$n.bin") bytes"
done
node tools/pack.mjs "$O" data/programs.json

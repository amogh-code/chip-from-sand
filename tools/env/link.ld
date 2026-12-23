ENTRY(_start)
SECTIONS { . = 0; .text : { *(.text.init) *(.text*) } .rodata : { *(.rodata*) *(.srodata*) } .data : { *(.data*) *(.sdata*) } .bss : { *(.bss*) *(.sbss*) *(COMMON) } _end = .; /DISCARD/ : { *(.comment) *(.riscv.attributes) *(.note*) *(.eh_frame*) } }

import { boxBytes } from './wideBoxes.ts'

/**
 * A `subs` box of version 2 with 16-bit sizes and a 7-bit reference index.
 * The three sub-samples are: a reference, properties with no optional field, and properties with both optional fields.
 */
export const VERSION_2_SHORT: Uint8Array<ArrayBuffer> = boxBytes(
	'subs',
	[2, 1],
	[0, 3],
	[1, 4],
	[0xc0, 1],
	[1, 4],
	[3, 2],
	[6, 2],
	[0x85, 1],
	[7, 2],
	[0x40, 1],
	[8, 2],
	[0x3c, 1],
	[9, 1],
	[0x8000000a, 4],
)

/**
 * A `subs` box of version 2 with 32-bit sizes and a 15-bit reference index.
 * The three sub-samples are: a reference, properties with 2 bytes of codec parameters, and properties with a priority.
 */
export const VERSION_2_LONG: Uint8Array<ArrayBuffer> = boxBytes(
	'subs',
	[2, 1],
	[0, 3],
	[1, 4],
	[0, 1],
	[1, 4],
	[3, 2],
	[70000, 4],
	[0x8000 | 300, 2],
	[70001, 4],
	[0x14, 1],
	[0x1234, 2],
	[70002, 4],
	[0x68, 1],
	[255, 1],
)

import type { SampleEncryptionBox } from '../boxes/SampleEncryptionBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readBytes } from '../cursor/readBytes.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'

/**
 * Read the `senc` box (`SampleEncryptionBox`).
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * `data` of the result has the samples as bytes. `decodeSencSamples` returns the samples.
 * PIFF 1.1 uses flag 0x000001 for a layout with more fields before the sample count. The reader does not read that layout.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `SampleEncryptionBox`, or `undefined` for a box version other than 0 or a box with flag 0x000001
 *
 * @example
 * {@includeCode ../../test/readers/readSenc.test.ts#example}
 *
 * @public
 */
export function readSenc(cursor: IsoBoxReadCursor<IsoInt64>): SampleEncryptionBox | undefined {
	if (readUint8(cursor)) {
		return
	}

	const flags = readUint24(cursor)

	if (flags & 1) {
		return
	}

	return {
		type: 'senc',
		version: 0,
		flags,
		sampleCount: readUint32(cursor),
		data: readBytes(cursor, cursor.end - cursor.pos),
	}
}

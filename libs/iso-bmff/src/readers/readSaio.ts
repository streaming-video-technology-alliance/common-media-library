import type { SampleAuxiliaryInformationOffsetsBox } from '../boxes/SampleAuxiliaryInformationOffsetsBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readFourCc } from '../cursor/readFourCc.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'
import { readWideUint } from '../cursor/readWideUint.ts'

/**
 * Read the `saio` box (`SampleAuxiliaryInformationOffsetsBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.9
 *
 * The 64-bit integer fields of the result have the type that the `int64` function of the cursor returns.
 * With no option, they are numbers.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `SampleAuxiliaryInformationOffsetsBox`, or `undefined` for a box version above 1
 *
 * @example
 * {@includeCode ../../test/readers/readSaio.test.ts#example}
 *
 * @public
 */
export function readSaio<V extends IsoInt64>(
	cursor: IsoBoxReadCursor<V>,
): SampleAuxiliaryInformationOffsetsBox<V> | undefined {
	const version = readUint8(cursor)

	if (version > 1) {
		return
	}

	const flags = readUint24(cursor)
	const hasType = flags & 1
	const auxInfoType = hasType ? readFourCc(cursor) : undefined
	const auxInfoTypeParameter = hasType ? readUint32(cursor) : undefined
	const entryCount = readUint32(cursor)
	const size = version === 0 ? 4 : 8
	const offset: V[] = []

	for (let i = 0; i < entryCount; i++) {
		offset.push(readWideUint(cursor, size))
	}

	return { type: 'saio', version, flags, auxInfoType, auxInfoTypeParameter, offset }
}

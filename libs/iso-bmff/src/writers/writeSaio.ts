import type { SampleAuxiliaryInformationOffsetsBox } from '../boxes/SampleAuxiliaryInformationOffsetsBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeFourCc } from '../cursor/writeFourCc.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { writeWideUint } from '../cursor/writeWideUint.ts'
import { endIsoBox } from '../endIsoBox.ts'

/**
 * Write the `saio` box (`SampleAuxiliaryInformationOffsetsBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.9
 *
 * The writer writes `auxInfoType` and `auxInfoTypeParameter` only if `flags` has bit 0x000001.
 *
 * Each 64-bit integer field of the box is a `number` or a `bigint`.
 * The writer throws a `RangeError` for a `bigint` that does not fit the field.
 *
 * @param cursor - The write cursor
 * @param box - The `SampleAuxiliaryInformationOffsetsBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 *
 * @example
 * {@includeCode ../../test/writers/writeSaio.test.ts#example}
 *
 * @public
 */
export function writeSaio(
	cursor: IsoBoxWriteCursor,
	box: SampleAuxiliaryInformationOffsetsBox<IsoInt64>,
): void {
	const size = box.version === 0 ? 4 : 8
	const start = beginIsoFullBox(cursor, 'saio', box.version, box.flags)

	if (box.flags & 1) {
		writeFourCc(cursor, box.auxInfoType as string)
		writeUint32(cursor, box.auxInfoTypeParameter as number)
	}

	writeUint32(cursor, box.offset.length)

	for (const offset of box.offset) {
		writeWideUint(cursor, offset, size)
	}

	endIsoBox(cursor, start)
}

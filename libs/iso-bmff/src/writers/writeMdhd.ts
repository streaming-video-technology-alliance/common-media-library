import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import type { MediaHeaderBox } from '../boxes/MediaHeaderBox.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { writeWideUint } from '../cursor/writeWideUint.ts'
import { endIsoBox } from '../endIsoBox.ts'
import { failRange } from '../cursor/failRange.ts'

/**
 * Write the `mdhd` box (`MediaHeaderBox`).
 *
 * ISO/IEC 14496-12:2015 - 8.4.2
 *
 * Each 64-bit integer field of the box is a `number` or a `bigint`.
 * The writer throws a `RangeError` for a `bigint` that does not fit the field.
 *
 * @param cursor - The write cursor
 * @param box - The `MediaHeaderBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 *
 * @public
 */
export function writeMdhd(cursor: IsoBoxWriteCursor, box: MediaHeaderBox<IsoInt64>): void {
	const { language } = box
	const size = box.version === 1 ? 8 : 4
	const start = beginIsoFullBox(cursor, 'mdhd', box.version, box.flags)
	let valid = typeof language === 'string' && language.length === 3
	let lang = 0

	for (let i = 0; valid && i < 3; i++) {
		const code = language.charCodeAt(i) - 0x60

		valid = code >= 0 && code < 0x20
		lang = (lang << 5) | code
	}

	if (!valid) {
		failRange('language', '3 characters from U+0060 to U+007F', language)
	}

	writeWideUint(cursor, box.creationTime, size)
	writeWideUint(cursor, box.modificationTime, size)
	writeUint32(cursor, box.timescale)
	writeWideUint(cursor, box.duration, size)
	writeUint16(cursor, lang)
	writeUint16(cursor, box.preDefined ?? 0)
	endIsoBox(cursor, start)
}

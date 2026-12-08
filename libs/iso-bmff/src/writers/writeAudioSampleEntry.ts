import type { IsoInt64 } from '../IsoInt64.ts'
import { beginIsoBox } from '../beginIsoBox.ts'
import type { AudioSampleEntry } from '../boxes/AudioSampleEntry.ts'
import type { AudioSampleEntryType } from '../boxes/AudioSampleEntryType.ts'
import { writeBytes } from '../cursor/writeBytes.ts'
import { writeTemplate32 } from '../cursor/writeTemplate32.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'
import type { IsoBoxType } from '../IsoBoxType.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { writeChildBoxes } from '../writeChildBoxes.ts'

/**
 * Write an audio sample entry box (`AudioSampleEntry`) of the type in its `type` field.
 *
 * ISO/IEC 14496-12:2015 - 12.2.3
 *
 * The writer writes the child boxes with the writers of the cursor.
 * If the box has a `data` field, the writer writes its bytes after the fixed fields and before the child boxes.
 *
 * @param cursor - The write cursor
 * @param box - The `AudioSampleEntry` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 *
 * @public
 */
export function writeAudioSampleEntry<T extends IsoBoxType = AudioSampleEntryType>(
	cursor: IsoBoxWriteCursor,
	box: AudioSampleEntry<T, IsoInt64>,
): void {
	const start = beginIsoBox(cursor, box.type)

	writeUint32(cursor, 0) // reserved
	writeUint16(cursor, 0) // reserved
	writeUint16(cursor, box.dataReferenceIndex)
	writeUint16(cursor, box.entryVersion ?? 0)
	writeUint16(cursor, 0) // reserved
	writeUint32(cursor, 0) // reserved
	writeUint16(cursor, box.channelCount)
	writeUint16(cursor, box.sampleSize)
	writeUint16(cursor, box.preDefined ?? 0)
	writeUint16(cursor, 0) // reserved
	writeTemplate32(cursor, box.sampleRate)

	if (box.data) {
		writeBytes(cursor, box.data)
	}

	writeChildBoxes(cursor, box.boxes)
	endIsoBox(cursor, start)
}

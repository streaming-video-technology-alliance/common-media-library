import type { AudioSampleEntry } from '../boxes/AudioSampleEntry.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import type { IsoBoxType } from '../IsoBoxType.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readTemplate32 } from '../cursor/readTemplate32.ts'
import { readChildBoxes } from '../readChildBoxes.ts'

/**
 * Read an audio sample entry box (`AudioSampleEntry`) of the given type.
 *
 * ISO/IEC 14496-12:2015 - 12.2.3
 *
 * The readers map takes the function under a key of `IsoBoxMap`, such as `ac-3` or `ec-3`.
 * For a box type that the package does not name, add the box type to `IsoCustomBoxMap` first.
 *
 * The function returns `undefined` for an entry with a layout that ISO/IEC 14496-12 does not define:
 *
 * - The `entry_version` field is 2 or above.
 * - The `entry_version` field is 1, and the parent box at `cursor.parent` has version 0.
 *
 * The function then reads no byte after the `entry_version` field. `readIsoBoxes` and `readChildBoxes` return a raw box for that entry.
 * The function does not check the type of the parent box. With no `cursor.parent`, the function reads every entry with an `entry_version` of 1.
 *
 * @param cursor - The read cursor at the first byte after the box header
 * @param type - The type of `AudioSampleEntry` to read
 *
 * @returns A parsed `AudioSampleEntry`, or `undefined` for an entry with a layout that ISO/IEC 14496-12 does not define
 *
 * @example
 * {@includeCode ../../test/readers/readAudioSampleEntry.test.ts#example}
 *
 * @public
 */
export function readAudioSampleEntry<T extends IsoBoxType, V extends IsoInt64>(
	cursor: IsoBoxReadCursor<V>,
	type: T,
): AudioSampleEntry<T, V> | undefined {
	const { view, parent } = cursor

	cursor.pos += 6

	const dataReferenceIndex = readUint16(cursor)
	const entryVersion = readUint16(cursor)

	// ISO/IEC 14496-12:2015 - 12.2.3.2: an `AudioSampleEntryV1` is in an `stsd` box of version 1.
	if (
		entryVersion > 1 ||
		(entryVersion &&
			parent !== undefined &&
			!view.getUint8(parent + (view.getUint32(parent) === 1 ? 16 : 8)))
	) {
		return
	}

	cursor.pos += 6

	const channelCount = readUint16(cursor)
	const sampleSize = readUint16(cursor)
	const preDefined = readUint16(cursor)

	cursor.pos += 2

	return {
		type,
		dataReferenceIndex,
		entryVersion,
		channelCount,
		sampleSize,
		preDefined,
		sampleRate: readTemplate32(cursor),
		boxes: readChildBoxes(cursor),
	}
}

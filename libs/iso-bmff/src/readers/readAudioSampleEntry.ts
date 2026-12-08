import type { AudioSampleEntry } from '../boxes/AudioSampleEntry.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import type { IsoBoxType } from '../IsoBoxType.ts'
import { readBytes } from '../cursor/readBytes.ts'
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
 * ISO/IEC 14496-12:2015 does not allow an `entry_version` other than 0 in an `stsd` box of version 0.
 * For such an entry, the function reads no child boxes. `data` then has the bytes after the fixed fields, and `boxes` is empty.
 * The function reads the version of the `stsd` box at `cursor.parent`. With no `parent`, the function reads child boxes for every entry.
 *
 * @param cursor - The read cursor at the first byte after the box header
 * @param type - The type of `AudioSampleEntry` to read
 *
 * @returns A parsed `AudioSampleEntry`
 *
 * @example
 * {@includeCode ../../test/readers/readAudioSampleEntry.test.ts#example}
 *
 * @public
 */
export function readAudioSampleEntry<T extends IsoBoxType, V extends IsoInt64>(
	cursor: IsoBoxReadCursor<V>,
	type: T,
): AudioSampleEntry<T, V> {
	cursor.pos += 6

	const dataReferenceIndex = readUint16(cursor)
	const entryVersion = readUint16(cursor)

	cursor.pos += 6

	const channelCount = readUint16(cursor)
	const sampleSize = readUint16(cursor)
	const preDefined = readUint16(cursor)

	cursor.pos += 2

	const sampleRate = readTemplate32(cursor)
	const { view, parent } = cursor
	const data =
		entryVersion &&
		parent !== undefined &&
		!view.getUint8(parent + (view.getUint32(parent) === 1 ? 16 : 8))
			? readBytes(cursor, cursor.end - cursor.pos)
			: undefined
	const entry: AudioSampleEntry<T, V> = {
		type,
		dataReferenceIndex,
		entryVersion,
		channelCount,
		sampleSize,
		preDefined,
		sampleRate,
		boxes: readChildBoxes(cursor),
	}

	if (data) {
		entry.data = data
	}

	return entry
}

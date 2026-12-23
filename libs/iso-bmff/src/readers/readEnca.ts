import type { AudioSampleEntry } from '../boxes/AudioSampleEntry.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readAudioSampleEntry } from './readAudioSampleEntry.ts'

/**
 * Read the `enca` box (`AudioSampleEntry`).
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `AudioSampleEntry`, or `undefined` for an entry with a layout that ISO/IEC 14496-12 does not define. `readAudioSampleEntry` has the rules.
 *
 * @public
 */
export function readEnca<V extends IsoInt64>(
	cursor: IsoBoxReadCursor<V>,
): AudioSampleEntry<'enca', V> | undefined {
	return readAudioSampleEntry(cursor, 'enca')
}

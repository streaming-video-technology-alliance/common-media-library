import {
	createIsoBoxReadCursor,
	findIsoBox,
	isIsoBoxType,
	readAudioSampleEntry,
	readInt64AsBigInt,
	readIsoBoxes,
	readStsd,
	type AudioSampleEntry,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'vite-plus/test'
import { expectType, type Equal } from '../util/expectType.ts'

// A sample entry of 36 bytes: the box header, then the audio sample entry fields.
function audioSampleEntryBytes(type: string): Uint8Array<ArrayBuffer> {
	const bytes = new Uint8Array(36)
	const view = new DataView(bytes.buffer)

	view.setUint32(0, 36)
	bytes.set(
		[...type].map(char => char.charCodeAt(0)),
		4,
	)
	view.setUint16(14, 1)
	view.setUint16(24, 2)
	view.setUint16(26, 16)
	view.setUint32(32, 48000 * 65536)

	return bytes
}

describe('readAudioSampleEntry', function () {
	it('should read a sample entry of a type that AudioSampleEntryType does not list', async function () {
		// #region example
		const isoFile = await readFile(new URL('../fixtures/SRMP_AC4.mp4', import.meta.url))
		const boxes = readIsoBoxes(isoFile, {
			readers: {
				stsd: readStsd,
				'ac-4': readAudioSampleEntry,
			},
		})

		const stsd = findIsoBox(boxes, box => isIsoBoxType('stsd', box))

		// The type of `entries` lists the built-in sample entries, so give the entry its type.
		const entry = stsd?.boxes[0] as AudioSampleEntry<'ac-4'> | undefined
		// #endregion example

		assert.ok(entry)
		assert.strictEqual(entry.type, 'ac-4')
		assert.strictEqual(entry.channelCount, 6)
		assert.strictEqual(entry.sampleRate, 48000)
		assert.strictEqual(entry.sampleSize, 16)
	})

	it('should return the box type of the key and every field', function () {
		const [entry] = readIsoBoxes(audioSampleEntryBytes('ec-3'), {
			readers: { 'ec-3': readAudioSampleEntry },
		})

		assert.deepStrictEqual(entry, {
			type: 'ec-3',
			dataReferenceIndex: 1,
			entryVersion: 0,
			channelCount: 2,
			sampleSize: 16,
			preDefined: 0,
			sampleRate: 48000,
			boxes: [],
		})
	})

	it('should take the cursor first and the box type second in a direct call', function () {
		const cursor = createIsoBoxReadCursor(audioSampleEntryBytes('ec-3'))
		cursor.pos = 8

		const entry = readAudioSampleEntry(cursor, 'ec-3')

		expectType<Equal<typeof entry, AudioSampleEntry<'ec-3', number>>>(true)
		assert.strictEqual(entry.type, 'ec-3')
		assert.strictEqual(entry.channelCount, 2)
		assert.strictEqual(entry.sampleRate, 48000)
		assert.strictEqual(cursor.pos, 36)
	})

	it('should keep the literal box type and the int64 mode in a readers map', function () {
		const bytes = audioSampleEntryBytes('ec-3')
		const [entry] = readIsoBoxes(bytes, { readers: { 'ec-3': readAudioSampleEntry } })
		const [bigEntry] = readIsoBoxes(bytes, {
			int64: readInt64AsBigInt,
			readers: { 'ec-3': readAudioSampleEntry },
		})

		assert.ok(isIsoBoxType('ec-3', entry))
		assert.ok(isIsoBoxType('ec-3', bigEntry))
		expectType<Equal<typeof entry, AudioSampleEntry<'ec-3', number>>>(true)
		expectType<Equal<typeof bigEntry, AudioSampleEntry<'ec-3', bigint>>>(true)
		assert.deepStrictEqual(bigEntry, entry)
	})

	it('should not register under the key of a visual sample entry', function () {
		const bytes = audioSampleEntryBytes('av01')
		// @ts-expect-error The reader of `av01` returns a `VisualSampleEntry`.
		const boxes = readIsoBoxes(bytes, { readers: { av01: readAudioSampleEntry } })

		assert.strictEqual(boxes.length, 1)
	})
})

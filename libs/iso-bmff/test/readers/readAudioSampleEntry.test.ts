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
import { audioSampleEntryBytes } from '../util/sampleEntryBytes.ts'

describe('readAudioSampleEntry', function () {
	it('should read a sample entry from a readers map with two readers', async function () {
		// #region example
		const isoFile = await readFile(new URL('../fixtures/SRMP_AC4.mp4', import.meta.url))
		const boxes = readIsoBoxes(isoFile, {
			readers: {
				stsd: readStsd,
				'ac-4': readAudioSampleEntry,
			},
		})

		const stsd = findIsoBox(boxes, box => isIsoBoxType('stsd', box))
		const entry = stsd?.boxes[0]

		// `stsd.boxes` can hold any sample entry or a raw box, so narrow the entry to its type.
		assert.ok(isIsoBoxType('ac-4', entry))
		assert.strictEqual(entry.channelCount, 6)
		// #endregion example

		expectType<Equal<typeof entry, AudioSampleEntry<'ac-4', number>>>(true)
		assert.strictEqual(entry.type, 'ac-4')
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

		expectType<Equal<typeof entry, AudioSampleEntry<'ec-3', number> | undefined>>(true)
		assert.strictEqual(entry?.type, 'ec-3')
		assert.strictEqual(entry.channelCount, 2)
		assert.strictEqual(entry.sampleRate, 48000)
		assert.strictEqual(cursor.pos, 36)
	})

	it('should be a valid reader in both int64 modes', function () {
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

	it('should be a compile error under the key of a visual sample entry', function () {
		const bytes = audioSampleEntryBytes('av01')
		// @ts-expect-error The reader of `av01` returns a `VisualSampleEntry`.
		const boxes = readIsoBoxes(bytes, { readers: { av01: readAudioSampleEntry } })

		assert.strictEqual(boxes.length, 1)
	})
})

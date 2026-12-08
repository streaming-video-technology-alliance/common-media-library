import {
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	createIsoBoxReadCursor,
	readAudioSampleEntry,
	readIsoBoxes,
	readMp4a,
	seekIsoBox,
	writeIsoBoxes,
	type AudioSampleEntry,
	type SampleDescriptionBox,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'

function box(type: string, ...parts: (number[] | Uint8Array)[]): Uint8Array<ArrayBuffer> {
	const body = parts.flatMap(part => [...part])
	const bytes = new Uint8Array(body.length + 8)

	new DataView(bytes.buffer).setUint32(0, bytes.length)
	bytes.set(
		[...type].map(char => char.charCodeAt(0)),
		4,
	)
	bytes.set(body, 8)

	return bytes
}

const u32 = (value: number): number[] => [
	value >>> 24,
	(value >>> 16) & 255,
	(value >>> 8) & 255,
	value & 255,
]

// The 28 bytes of the fields of an audio sample entry, with the given `entry_version`.
function audioFields(entryVersion: number): number[] {
	return [
		...[0, 0, 0, 0, 0, 0, 0, 1],
		...[0, entryVersion, 0, 0, 0, 0, 0, 0],
		...[0, 2, 0, 16, 0, 0, 0, 0],
		...u32(48000 * 65536),
	]
}

const ESDS = box('esds', [0, 0, 0, 0, 3, 1, 0])
const SRAT = box('srat', [0, 0, 0, 0], u32(96000))
const EXTRA_16 = [...u32(1024), ...u32(0), ...u32(0), ...u32(2)]
const EXTRA_36 = [...EXTRA_16, ...EXTRA_16, ...u32(0)]

function stsd(version: number, entry: Uint8Array): Uint8Array<ArrayBuffer> {
	return box('stsd', [version, 0, 0, 0], u32(1), entry)
}

function readEntry(data: Uint8Array<ArrayBuffer>): AudioSampleEntry {
	const [parsed] = readIsoBoxes(data, createDefaultReaderConfig())

	return (parsed as SampleDescriptionBox).boxes[0] as AudioSampleEntry
}

function childTypes(entry: AudioSampleEntry): string[] {
	return entry.boxes.map(child => child.type)
}

function writeAgain(data: Uint8Array<ArrayBuffer>): Uint8Array {
	return writeIsoBoxes(readIsoBoxes(data, createDefaultReaderConfig()), createDefaultWriterConfig())
}

describe('AudioSampleEntry data', function () {
	// #region example
	it('should return the bytes after the fixed fields of an entry that is not an ISO entry', function () {
		// An entry with entry_version 1 in an stsd box of version 0: 16 more bytes, then an esds box.
		const data = stsd(0, box('mp4a', audioFields(1), EXTRA_16, ESDS))
		const entry = readEntry(data)

		assert.deepStrictEqual(entry.boxes, [])
		assert.deepStrictEqual([...(entry.data ?? [])], [...EXTRA_16, ...ESDS])

		// The writer writes the bytes again.
		assert.deepStrictEqual(writeAgain(data), data)
	})
	// #endregion example

	it('should read the child boxes of an entry with entry_version 0', function () {
		const data = stsd(0, box('mp4a', audioFields(0), ESDS))
		const entry = readEntry(data)

		assert.deepStrictEqual(childTypes(entry), ['esds'])
		assert.ok(!('data' in entry))
		assert.deepStrictEqual(writeAgain(data), data)
	})

	it('should read the child boxes of an entry with entry_version 1 in an stsd box of version 1', function () {
		const data = stsd(1, box('mp4a', audioFields(1), SRAT, ESDS))
		const entry = readEntry(data)

		assert.deepStrictEqual(childTypes(entry), ['srat', 'esds'])
		assert.ok(!('data' in entry))
		assert.deepStrictEqual(writeAgain(data), data)
	})

	it('should return the bytes of an entry with entry_version 2 in an stsd box of version 0', function () {
		const data = stsd(0, box('mp4a', audioFields(2), EXTRA_36, ESDS))
		const entry = readEntry(data)

		assert.deepStrictEqual(entry.boxes, [])
		assert.strictEqual(entry.entryVersion, 2)
		assert.strictEqual(entry.channelCount, 2)
		assert.strictEqual(entry.data?.length, 36 + ESDS.length)
		assert.deepStrictEqual(writeAgain(data), data)
	})

	it('should return an empty array for an entry with no byte after the fixed fields', function () {
		const data = stsd(0, box('mp4a', audioFields(1)))
		const entry = readEntry(data)

		assert.deepStrictEqual(entry.boxes, [])
		assert.strictEqual(entry.data?.length, 0)
		assert.deepStrictEqual(writeAgain(data), data)
	})

	it('should apply the rule to the other audio sample entry types', function () {
		const entry = readEntry(stsd(0, box('ec-3', audioFields(1), EXTRA_16, ESDS)))

		assert.strictEqual(entry.type, 'ec-3')
		assert.strictEqual(entry.data?.length, 16 + ESDS.length)
	})

	it('should read the version of an stsd box with a 64-bit size', function () {
		const entry = box('mp4a', audioFields(1), EXTRA_16, ESDS)
		const body = [0, 0, 0, 0, ...u32(1), ...entry]
		const data = new Uint8Array([
			...u32(1),
			...[...'stsd'].map(char => char.charCodeAt(0)),
			...u32(0),
			...u32(body.length + 16),
			...body,
		])

		assert.strictEqual(readEntry(data).data?.length, 16 + ESDS.length)
	})

	it('should not throw for the entry with the truncated option', function () {
		const data = stsd(0, box('mp4a', audioFields(1), EXTRA_16, ESDS))
		const [parsed] = readIsoBoxes(data, { ...createDefaultReaderConfig(), truncated: 'throw' })
		const entry = (parsed as SampleDescriptionBox).boxes[0] as AudioSampleEntry

		assert.strictEqual(entry.data?.length, 16 + ESDS.length)
	})

	it('should apply the rule to a cursor from seekIsoBox', function () {
		const data = box('stbl', stsd(0, box('mp4a', audioFields(1), EXTRA_16, ESDS)))
		const cursor = seekIsoBox(data, ['stbl', 'stsd'])

		assert.ok(cursor)

		// The stsd box has 8 bytes of fields before its sample entries.
		cursor.pos += 8

		const mp4a = seekIsoBox(cursor, ['mp4a'])

		assert.ok(mp4a)
		assert.strictEqual(readMp4a(mp4a).data?.length, 16 + ESDS.length)
	})

	it('should read child boxes for every entry on a cursor with no parent', function () {
		const cursor = createIsoBoxReadCursor(box('mp4a', audioFields(1), ESDS))

		cursor.pos += 8

		const entry = readAudioSampleEntry(cursor, 'mp4a')

		assert.deepStrictEqual(childTypes(entry), ['esds'])
		assert.ok(!('data' in entry))
	})

	it('should write the data before the child boxes', function () {
		const entry = readEntry(stsd(0, box('mp4a', audioFields(1), EXTRA_16, ESDS)))
		const [esds] = readIsoBoxes(ESDS)
		const split: AudioSampleEntry = { ...entry, data: new Uint8Array(EXTRA_16), boxes: [esds] }
		const written = writeIsoBoxes(
			[{ type: 'stsd', version: 0, flags: 0, boxes: [split] }],
			createDefaultWriterConfig(),
		)

		assert.deepStrictEqual(written, stsd(0, box('mp4a', audioFields(1), EXTRA_16, ESDS)))
	})
})

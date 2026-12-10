import {
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	findIsoBox,
	isIsoBoxType,
	readAudioSampleEntry,
	readEnca,
	readIsoBoxes,
	readMp4a,
	readStsd,
	seekIsoBox,
	writeIsoBoxes,
	type AudioSampleEntry,
	type IsoBoxReadCursor,
	type IsoBoxType,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { expectType, type Equal } from './util/expectType.ts'
import {
	audioFields,
	ESDS,
	largeStsd,
	parentBytes,
	QUICKTIME_1,
	QUICKTIME_2,
	SRAT,
} from './util/sampleEntryBytes.ts'
import { boxBytes, type BoxField } from './util/wideBoxes.ts'

const AUDIO_TYPES = ['ac-3', 'ac-4', 'ec-3', 'enca', 'fLaC', 'mp4a', 'Opus'] as const

function entryBytes(
	entryVersion: number,
	extra: BoxField[] = [],
	child: Uint8Array = ESDS,
	type: string = 'mp4a',
): Uint8Array<ArrayBuffer> {
	return boxBytes(type, ...audioFields(entryVersion), ...extra, child)
}

// A `moov` box with a `free` box, then the `stsd` box at `trak/mdia/minf/stbl`. The `stsd` box is at byte 52.
function nested(stsd: Uint8Array): Uint8Array<ArrayBuffer> {
	return boxBytes(
		'moov',
		boxBytes('free', [0xffffffff, 4]),
		boxBytes('trak', boxBytes('mdia', boxBytes('minf', boxBytes('stbl', stsd)))),
	)
}

// The entries of the first `stsd` box of the data, read with the default configuration.
// The writer writes a header of 8 bytes for the `stsd` box, so `written` is the expected output for another header.
function entriesOf(data: Uint8Array, written: Uint8Array = data): unknown[] {
	const boxes = readIsoBoxes(data, createDefaultReaderConfig())
	const stsd = findIsoBox(boxes, box => isIsoBoxType('stsd', box))

	assert.ok(stsd)
	assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), written)

	return stsd.boxes
}

// The cursor of the `mp4a` entry, with the box at the start of `data` as its parent box.
function entryCursor(data: Uint8Array, parentType: IsoBoxType = 'stsd'): IsoBoxReadCursor {
	const parent = seekIsoBox(data, [parentType])

	assert.ok(parent)
	// The version, the flags, and `entry_count`.
	parent.pos += 8

	const cursor = seekIsoBox(parent, ['mp4a'])

	assert.ok(cursor)
	assert.strictEqual(cursor.parent, 0)

	return cursor
}

function rawOf(bytes: Uint8Array, type: string = 'mp4a'): object {
	return { type, bytes, headerSize: 8 }
}

// The box object of an entry from `entryBytes`.
function entryOf(entryVersion: number, child: Uint8Array, type: string = 'mp4a'): object {
	return {
		type,
		dataReferenceIndex: 1,
		entryVersion,
		channelCount: 2,
		sampleSize: 16,
		preDefined: 0,
		sampleRate: 48000,
		boxes: [rawOf(child, child === ESDS ? 'esds' : 'srat')],
	}
}

// Each line has the layout, the version of the `stsd` box, and `entry_version`.
// Then it has the bytes after the 28 bytes, the child box, and `true` for a layout of ISO/IEC 14496-12.
const LAYOUTS: [
	name: string,
	stsdVersion: number,
	entryVersion: number,
	extra: BoxField[],
	child: Uint8Array,
	iso: boolean,
][] = [
	['an ISO AudioSampleEntry', 0, 0, [], ESDS, true],
	['a QuickTime sound description of version 1', 0, 1, QUICKTIME_1, ESDS, false],
	['a QuickTime sound description of version 2', 0, 2, QUICKTIME_2, ESDS, false],
	['an ISO AudioSampleEntryV1', 1, 1, [], SRAT, true],
]

describe('audio sample entry layout', function () {
	it('should have a line for each of the four layouts, with the bytes before the child boxes', function () {
		const sizes = LAYOUTS.map(
			([, , entryVersion, extra, child]) =>
				entryBytes(entryVersion, extra, child).length - 8 - child.length,
		)

		assert.deepStrictEqual(sizes, [28, 44, 64, 28])
	})

	for (const [name, stsdVersion, entryVersion, extra, child, iso] of LAYOUTS) {
		const entry = entryBytes(entryVersion, extra, child)
		const source = parentBytes(stsdVersion, [entry])
		const result = iso ? 'the entry with its child boxes' : 'undefined'
		const listed = iso ? 'a box object' : 'a raw box with every byte'

		it(`should return ${result} from a direct call for ${name}`, function () {
			const cursor = entryCursor(source)
			const start = cursor.pos
			const direct = readMp4a(cursor)

			if (iso) {
				assert.deepStrictEqual(direct, entryOf(entryVersion, child))
				assert.strictEqual(cursor.pos, cursor.end)
			} else {
				assert.strictEqual(direct, undefined)
				// The reader reads the 6 reserved bytes, `data_reference_index`, and `entry_version`.
				assert.strictEqual(cursor.pos, start + 10)
			}
		})

		it(`should read ${name} in a list as ${listed}`, function () {
			const boxes = readIsoBoxes(source, { readers: { stsd: readStsd, mp4a: readMp4a } })
			const [stsd] = boxes

			assert.ok(isIsoBoxType('stsd', stsd))
			assert.strictEqual(stsd.version, stsdVersion)
			assert.strictEqual(stsd.boxes.length, 1)

			const [box] = stsd.boxes

			if (iso) {
				assert.ok(isIsoBoxType('mp4a', box))
				assert.deepStrictEqual(box, entryOf(entryVersion, child))
			} else {
				assert.strictEqual(isIsoBoxType('mp4a', box), false)
				assert.deepStrictEqual(box, rawOf(entry))
				assert.ok('bytes' in box)
				assert.strictEqual(box.bytes.buffer, source.buffer)
			}
		})
	}

	it('should have the result type of an entry or undefined for a direct call', function () {
		const source = parentBytes(0, [entryBytes(0)])
		const entry = readAudioSampleEntry(entryCursor(source), 'mp4a')
		const mp4a = readMp4a(entryCursor(source))
		const enca = readEnca(entryCursor(source))

		expectType<Equal<typeof entry, AudioSampleEntry<'mp4a', number> | undefined>>(true)
		expectType<Equal<typeof mp4a, AudioSampleEntry<'mp4a', number> | undefined>>(true)
		expectType<Equal<typeof enca, AudioSampleEntry<'enca', number> | undefined>>(true)
		// @ts-expect-error The result can be `undefined`.
		assert.strictEqual(mp4a.channelCount, 2)
		assert.strictEqual(entry?.type, 'mp4a')
		assert.strictEqual(enca?.type, 'enca')
	})

	it('should read an entry with an entry_version of 0 in a parent box of any version', function () {
		for (const version of [0, 1, 2, 255]) {
			const entry = readMp4a(entryCursor(parentBytes(version, [entryBytes(0)])))

			assert.strictEqual(entry?.entryVersion, 0, `version ${version}`)
			assert.strictEqual(entry.boxes[0].type, 'esds')
		}
	})

	it('should return undefined for an entry_version of 2 or above in a parent box of any version', function () {
		for (const entryVersion of [2, 3, 0xffff]) {
			for (const version of [0, 1, 2, 255]) {
				const cursor = entryCursor(parentBytes(version, [entryBytes(entryVersion)]))

				assert.strictEqual(readMp4a(cursor), undefined, `${entryVersion} in ${version}`)
			}
		}
	})

	it('should return undefined for an entry_version of 2 or above with no parent box', function () {
		const source = entryBytes(2, QUICKTIME_2)
		const cursor = seekIsoBox(source, ['mp4a'])

		assert.ok(cursor)
		assert.strictEqual(cursor.parent, undefined)
		assert.strictEqual(readMp4a(cursor), undefined)
		assert.deepStrictEqual(readIsoBoxes(source, { readers: { mp4a: readMp4a } }), [rawOf(source)])
	})

	it('should read an entry with an entry_version of 1 with no parent box', function () {
		const source = entryBytes(1, [], SRAT)
		const cursor = seekIsoBox(source, ['mp4a'])

		assert.ok(cursor)
		assert.strictEqual(cursor.parent, undefined)
		assert.deepStrictEqual(readMp4a(cursor), entryOf(1, SRAT))
		assert.deepStrictEqual(readIsoBoxes(source, { readers: { mp4a: readMp4a } }), [
			entryOf(1, SRAT),
		])
	})

	it('should read an entry with an entry_version of 1 in a parent box of a version that is not 0', function () {
		for (const version of [1, 2, 255]) {
			const entry = readMp4a(entryCursor(parentBytes(version, [entryBytes(1, [], SRAT)])))

			assert.deepStrictEqual(entry, entryOf(1, SRAT), `version ${version}`)
		}
	})

	it('should read the version of a parent box with a header of 16 bytes', function () {
		const entry = entryBytes(1, [], SRAT)

		assert.strictEqual(readMp4a(entryCursor(largeStsd(0, entry))), undefined)
		assert.deepStrictEqual(readMp4a(entryCursor(largeStsd(1, entry))), entryOf(1, SRAT))
		assert.deepStrictEqual(entriesOf(largeStsd(0, entry), parentBytes(0, [entry])), [rawOf(entry)])
	})

	it('should not check the type of the parent box', function () {
		const entry = entryBytes(1, [], SRAT)

		assert.strictEqual(readMp4a(entryCursor(parentBytes(0, [entry], 0, 'dref'), 'dref')), undefined)
		assert.deepStrictEqual(
			readMp4a(entryCursor(parentBytes(1, [entry], 0, 'dref'), 'dref')),
			entryOf(1, SRAT),
		)
	})

	it('should throw a RangeError for an entry with fewer than 10 bytes', function () {
		const source = parentBytes(0, [boxBytes('mp4a', new Uint8Array(9))])

		assert.throws(() => readMp4a(entryCursor(source)), RangeError)
		assert.throws(
			() => readIsoBoxes(source, { readers: { stsd: readStsd, mp4a: readMp4a } }),
			RangeError,
		)
	})

	it('should return undefined for an entry with no ISO layout and fewer than 28 bytes', function () {
		for (const entryVersion of [1, 2]) {
			const entry = boxBytes('mp4a', new Uint8Array(6), [1, 2], [entryVersion, 2])
			const source = parentBytes(0, [entry])

			assert.strictEqual(readMp4a(entryCursor(source)), undefined)
			assert.deepStrictEqual(entriesOf(source), [rawOf(entry)])
		}
	})

	it('should throw a RangeError for an entry with an ISO layout and fewer than 28 bytes', function () {
		const source = parentBytes(0, [boxBytes('mp4a', new Uint8Array(6), [1, 2], [0, 2])])

		assert.throws(() => readMp4a(entryCursor(source)), RangeError)
	})

	it('should not throw with the truncated option throw for an entry with no ISO layout', function () {
		for (const [entryVersion, extra] of [
			[1, QUICKTIME_1],
			[2, QUICKTIME_2],
		] as const) {
			const entry = entryBytes(entryVersion, extra)
			const [stsd] = readIsoBoxes(parentBytes(0, [entry]), {
				...createDefaultReaderConfig(),
				truncated: 'throw',
			})

			assert.ok(isIsoBoxType('stsd', stsd))
			assert.deepStrictEqual(stsd.boxes, [rawOf(entry)])
		}
	})

	for (const type of AUDIO_TYPES) {
		it(`should apply the rules to the ${type} reader of the default configuration`, function () {
			for (const [, stsdVersion, entryVersion, extra, child, iso] of LAYOUTS) {
				const entry = entryBytes(entryVersion, extra, child, type)

				assert.deepStrictEqual(entriesOf(parentBytes(stsdVersion, [entry])), [
					iso ? entryOf(entryVersion, child, type) : rawOf(entry, type),
				])
			}
		})
	}

	it('should read the version of a parent box at a position that is not 0', function () {
		const iso = entryBytes(1, [], SRAT)
		const quickTime = entryBytes(1, QUICKTIME_1)

		assert.deepStrictEqual(entriesOf(nested(parentBytes(1, [iso]))), [entryOf(1, SRAT)])
		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, [quickTime]))), [rawOf(quickTime)])
		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, [iso]))), [rawOf(iso)])
	})

	it('should read the version of a parent box with a header of 16 bytes at a position that is not 0', function () {
		const iso = entryBytes(1, [], SRAT)

		assert.deepStrictEqual(entriesOf(nested(largeStsd(1, iso)), nested(parentBytes(1, [iso]))), [
			entryOf(1, SRAT),
		])
		assert.deepStrictEqual(entriesOf(nested(largeStsd(0, iso)), nested(parentBytes(0, [iso]))), [
			rawOf(iso),
		])
	})

	it('should apply the rules to each entry of an stsd box with two entries', function () {
		const iso = entryBytes(0, [], ESDS, 'ec-3')
		const quickTime = entryBytes(1, QUICKTIME_1)
		const parsed = entryOf(0, ESDS, 'ec-3')
		const raw = rawOf(quickTime)

		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, [iso, quickTime]))), [parsed, raw])
		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, [quickTime, iso]))), [raw, parsed])
	})

	it('should read the version of the parent box in data with a byte offset', function () {
		const iso = entryBytes(1, [], SRAT)
		const quickTime = entryBytes(1, QUICKTIME_1)

		for (const [source, expected] of [
			[parentBytes(1, [iso]), entryOf(1, SRAT)],
			[parentBytes(0, [quickTime]), rawOf(quickTime)],
			[nested(parentBytes(1, [iso])), entryOf(1, SRAT)],
		] as const) {
			const buffer = new Uint8Array(source.length + 9).fill(0xff)

			buffer.set(source, 9)

			assert.deepStrictEqual(entriesOf(buffer.subarray(9)), [expected])
		}
	})

	it('should read only the version byte of the parent box, not its flags', function () {
		const quickTime = entryBytes(1, QUICKTIME_1)

		assert.deepStrictEqual(entriesOf(parentBytes(0, [quickTime], 1)), [rawOf(quickTime)])
		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, [quickTime], 0xffffff))), [
			rawOf(quickTime),
		])
	})
})

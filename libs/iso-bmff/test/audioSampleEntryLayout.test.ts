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
	type IsoRawBox,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { expectType, type Equal } from './util/expectType.ts'
import { boxBytes, type BoxField } from './util/wideBoxes.ts'

// The 28 bytes of the fields of an audio sample entry, with the given `entry_version`.
function audioFields(entryVersion: number): BoxField[] {
	return [
		new Uint8Array(6),
		[1, 2],
		[entryVersion, 2],
		new Uint8Array(6),
		[2, 2],
		[16, 2],
		[0, 4],
		[48000 * 65536, 4],
	]
}

const ESDS = boxBytes('esds', [0, 4], new Uint8Array([3, 1, 0]))
const SRAT = boxBytes('srat', [0, 4], [96000, 4])
// The 16 bytes that a sound description of version 1 has after the 28 bytes.
const EXTRA_1: BoxField[] = [
	[1024, 4],
	[0, 4],
	[0, 4],
	[2, 4],
]
// The 36 bytes that a sound description of version 2 has after the 28 bytes.
const EXTRA_2: BoxField[] = [...EXTRA_1, ...EXTRA_1, [0, 4]]

type Reader = (cursor: IsoBoxReadCursor, type: IsoBoxType) => { type: string } | undefined

const AUDIO_TYPES = ['ac-3', 'ac-4', 'ec-3', 'enca', 'fLaC', 'mp4a', 'Opus'] as const

function entryBytes(
	entryVersion: number,
	extra: BoxField[] = [],
	child: Uint8Array = ESDS,
	type: string = 'mp4a',
): Uint8Array<ArrayBuffer> {
	return boxBytes(type, ...audioFields(entryVersion), ...extra, child)
}

// A full box with an `entry_count` of 1 and one entry.
function parentBytes(version: number, entry: Uint8Array, type = 'stsd'): Uint8Array<ArrayBuffer> {
	return boxBytes(type, [version, 1], [0, 3], [1, 4], entry)
}

// An `stsd` box with a 64-bit size, so its header has 16 bytes.
function largeStsd(version: number, entry: Uint8Array): Uint8Array<ArrayBuffer> {
	const bytes = boxBytes('stsd', [entry.length + 24, 8], [version, 1], [0, 3], [1, 4], entry)

	new DataView(bytes.buffer).setUint32(0, 1)

	return bytes
}

// An `stsd` box with the given entries.
function stsdBytes(version: number, entries: Uint8Array[], flags = 0): Uint8Array<ArrayBuffer> {
	return boxBytes('stsd', [version, 1], [flags, 3], [entries.length, 4], ...entries)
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

// The cursor of the entry, with the box at the start of `data` as its parent box.
function entryCursor(
	data: Uint8Array,
	type: IsoBoxType = 'mp4a',
	parentType: IsoBoxType = 'stsd',
): IsoBoxReadCursor {
	const parent = seekIsoBox(data, [parentType])

	assert.ok(parent)
	// The version, the flags, and `entry_count`.
	parent.pos += 8

	const cursor = seekIsoBox(parent, [type])

	assert.ok(cursor)
	assert.strictEqual(cursor.parent, 0)

	return cursor
}

function fieldsOf(entryVersion: number, child: Uint8Array): Omit<AudioSampleEntry<'mp4a'>, 'type'> {
	return {
		dataReferenceIndex: 1,
		entryVersion,
		channelCount: 2,
		sampleSize: 16,
		preDefined: 0,
		sampleRate: 48000,
		boxes: [{ type: child === ESDS ? 'esds' : 'srat', bytes: child, headerSize: 8 }],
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
	['a QuickTime sound description of version 1', 0, 1, EXTRA_1, ESDS, false],
	['a QuickTime sound description of version 2', 0, 2, EXTRA_2, ESDS, false],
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
		const source = parentBytes(stsdVersion, entry)
		const result = iso ? 'the entry with its child boxes' : 'undefined'
		const listed = iso ? 'a box object' : 'a raw box with every byte'

		it(`should return ${result} from a direct call for ${name}`, function () {
			const cursor = entryCursor(source)
			const start = cursor.pos
			const direct = readMp4a(cursor)

			if (iso) {
				assert.deepStrictEqual(direct, { type: 'mp4a', ...fieldsOf(entryVersion, child) })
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
				assert.deepStrictEqual(box, { type: 'mp4a', ...fieldsOf(entryVersion, child) })
			} else {
				assert.strictEqual(isIsoBoxType('mp4a', box), false)
				assert.deepStrictEqual(box, { type: 'mp4a', bytes: entry, headerSize: 8 })
				assert.strictEqual((box as IsoRawBox).bytes.buffer, source.buffer)
			}
		})

		it(`should write the source bytes after a read of ${name}`, function () {
			const boxes = readIsoBoxes(source, createDefaultReaderConfig())

			assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), source)
		})
	}

	it('should have the result type of an entry or undefined for a direct call', function () {
		const source = parentBytes(0, entryBytes(0))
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
			const entry = readMp4a(entryCursor(parentBytes(version, entryBytes(0))))

			assert.strictEqual(entry?.entryVersion, 0, `version ${version}`)
			assert.strictEqual(entry.boxes[0].type, 'esds')
		}
	})

	it('should return undefined for an entry_version of 2 or above in a parent box of any version', function () {
		for (const entryVersion of [2, 3, 0xffff]) {
			for (const version of [0, 1, 2, 255]) {
				const cursor = entryCursor(parentBytes(version, entryBytes(entryVersion)))

				assert.strictEqual(readMp4a(cursor), undefined, `${entryVersion} in ${version}`)
			}
		}
	})

	it('should return undefined for an entry_version of 2 or above with no parent box', function () {
		const source = entryBytes(2, EXTRA_2)
		const cursor = seekIsoBox(source, ['mp4a'])

		assert.ok(cursor)
		assert.strictEqual(cursor.parent, undefined)
		assert.strictEqual(readMp4a(cursor), undefined)
		assert.deepStrictEqual(readIsoBoxes(source, { readers: { mp4a: readMp4a } }), [
			{ type: 'mp4a', bytes: source, headerSize: 8 },
		])
	})

	it('should read an entry with an entry_version of 1 with no parent box', function () {
		const source = entryBytes(1, [], SRAT)
		const cursor = seekIsoBox(source, ['mp4a'])

		assert.ok(cursor)
		assert.strictEqual(cursor.parent, undefined)
		assert.deepStrictEqual(readMp4a(cursor), { type: 'mp4a', ...fieldsOf(1, SRAT) })
		assert.deepStrictEqual(readIsoBoxes(source, { readers: { mp4a: readMp4a } }), [
			{ type: 'mp4a', ...fieldsOf(1, SRAT) },
		])
	})

	it('should read an entry with an entry_version of 1 in a parent box of a version that is not 0', function () {
		for (const version of [1, 2, 255]) {
			const entry = readMp4a(entryCursor(parentBytes(version, entryBytes(1, [], SRAT))))

			assert.deepStrictEqual(entry, { type: 'mp4a', ...fieldsOf(1, SRAT) }, `version ${version}`)
		}
	})

	it('should read the version of a parent box with a header of 16 bytes', function () {
		const entry = entryBytes(1, [], SRAT)

		assert.strictEqual(readMp4a(entryCursor(largeStsd(0, entry))), undefined)
		assert.deepStrictEqual(readMp4a(entryCursor(largeStsd(1, entry))), {
			type: 'mp4a',
			...fieldsOf(1, SRAT),
		})

		const [stsd] = readIsoBoxes(largeStsd(0, entry), {
			readers: { stsd: readStsd, mp4a: readMp4a },
		})

		assert.ok(isIsoBoxType('stsd', stsd))
		assert.deepStrictEqual(stsd.boxes, [{ type: 'mp4a', bytes: entry, headerSize: 8 }])
	})

	it('should not check the type of the parent box', function () {
		const entry = entryBytes(1, [], SRAT)

		assert.strictEqual(
			readMp4a(entryCursor(parentBytes(0, entry, 'dref'), 'mp4a', 'dref')),
			undefined,
		)
		assert.deepStrictEqual(readMp4a(entryCursor(parentBytes(1, entry, 'dref'), 'mp4a', 'dref')), {
			type: 'mp4a',
			...fieldsOf(1, SRAT),
		})
	})

	it('should throw a RangeError for an entry with fewer than 10 bytes', function () {
		const source = parentBytes(0, boxBytes('mp4a', new Uint8Array(9)))

		assert.throws(() => readMp4a(entryCursor(source)), RangeError)
		assert.throws(
			() => readIsoBoxes(source, { readers: { stsd: readStsd, mp4a: readMp4a } }),
			RangeError,
		)
	})

	it('should return undefined for an entry with no ISO layout and fewer than 28 bytes', function () {
		for (const entryVersion of [1, 2]) {
			const entry = boxBytes('mp4a', new Uint8Array(6), [1, 2], [entryVersion, 2])
			const source = parentBytes(0, entry)
			const [stsd] = readIsoBoxes(source, { readers: { stsd: readStsd, mp4a: readMp4a } })

			assert.strictEqual(readMp4a(entryCursor(source)), undefined)
			assert.ok(isIsoBoxType('stsd', stsd))
			assert.deepStrictEqual(stsd.boxes, [{ type: 'mp4a', bytes: entry, headerSize: 8 }])
		}
	})

	it('should throw a RangeError for an entry with an ISO layout and fewer than 28 bytes', function () {
		const source = parentBytes(0, boxBytes('mp4a', new Uint8Array(6), [1, 2], [0, 2]))

		assert.throws(() => readMp4a(entryCursor(source)), RangeError)
	})

	it('should not throw with the truncated option throw for an entry with no ISO layout', function () {
		for (const [entryVersion, extra] of [
			[1, EXTRA_1],
			[2, EXTRA_2],
		] as const) {
			const entry = entryBytes(entryVersion, extra)
			const [stsd] = readIsoBoxes(parentBytes(0, entry), {
				...createDefaultReaderConfig(),
				truncated: 'throw',
			})

			assert.ok(isIsoBoxType('stsd', stsd))
			assert.deepStrictEqual(stsd.boxes, [{ type: 'mp4a', bytes: entry, headerSize: 8 }])
		}
	})

	for (const type of AUDIO_TYPES) {
		it(`should apply the rules to the ${type} reader of the default configuration`, function () {
			const config = createDefaultReaderConfig()
			const reader = config.readers?.[type] as Reader | undefined

			assert.ok(reader)

			for (const [, stsdVersion, entryVersion, extra, child, iso] of LAYOUTS) {
				const entry = entryBytes(entryVersion, extra, child, type)
				const source = parentBytes(stsdVersion, entry)
				const direct = reader(entryCursor(source, type), type)
				const boxes = readIsoBoxes(source, config)
				const [stsd] = boxes

				assert.ok(isIsoBoxType('stsd', stsd))

				if (iso) {
					assert.deepStrictEqual(direct, { type, ...fieldsOf(entryVersion, child) })
					assert.deepStrictEqual(stsd.boxes, [direct])
				} else {
					assert.strictEqual(direct, undefined)
					assert.deepStrictEqual(stsd.boxes, [{ type, bytes: entry, headerSize: 8 }])
				}

				assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), source)
			}
		})
	}
	it('should read the version of a parent box at a position that is not 0', function () {
		const iso = entryBytes(1, [], SRAT)
		const quickTime = entryBytes(1, EXTRA_1)

		assert.deepStrictEqual(entriesOf(nested(parentBytes(1, iso))), [
			{ type: 'mp4a', ...fieldsOf(1, SRAT) },
		])
		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, quickTime))), [
			{ type: 'mp4a', bytes: quickTime, headerSize: 8 },
		])
		assert.deepStrictEqual(entriesOf(nested(parentBytes(0, iso))), [
			{ type: 'mp4a', bytes: iso, headerSize: 8 },
		])
	})

	it('should read the version of a parent box with a header of 16 bytes at a position that is not 0', function () {
		const iso = entryBytes(1, [], SRAT)

		assert.deepStrictEqual(entriesOf(nested(largeStsd(1, iso)), nested(parentBytes(1, iso))), [
			{ type: 'mp4a', ...fieldsOf(1, SRAT) },
		])
		assert.deepStrictEqual(entriesOf(nested(largeStsd(0, iso)), nested(parentBytes(0, iso))), [
			{ type: 'mp4a', bytes: iso, headerSize: 8 },
		])
	})

	it('should apply the rules to each entry of an stsd box with two entries', function () {
		const iso = entryBytes(0, [], ESDS, 'ec-3')
		const quickTime = entryBytes(1, EXTRA_1)
		const parsed = { type: 'ec-3', ...fieldsOf(0, ESDS) }
		const raw = { type: 'mp4a', bytes: quickTime, headerSize: 8 }

		assert.deepStrictEqual(entriesOf(nested(stsdBytes(0, [iso, quickTime]))), [parsed, raw])
		assert.deepStrictEqual(entriesOf(nested(stsdBytes(0, [quickTime, iso]))), [raw, parsed])
	})

	it('should read the version of the parent box in data with a byte offset', function () {
		const iso = entryBytes(1, [], SRAT)
		const quickTime = entryBytes(1, EXTRA_1)

		for (const [source, expected] of [
			[parentBytes(1, iso), { type: 'mp4a', ...fieldsOf(1, SRAT) }],
			[parentBytes(0, quickTime), { type: 'mp4a', bytes: quickTime, headerSize: 8 }],
			[nested(parentBytes(1, iso)), { type: 'mp4a', ...fieldsOf(1, SRAT) }],
		] as const) {
			const buffer = new Uint8Array(source.length + 9).fill(0xff)

			buffer.set(source, 9)

			assert.deepStrictEqual(entriesOf(buffer.subarray(9)), [expected])
		}
	})

	it('should read only the version byte of the parent box, not its flags', function () {
		const quickTime = entryBytes(1, EXTRA_1)

		assert.deepStrictEqual(entriesOf(stsdBytes(0, [quickTime], 1)), [
			{ type: 'mp4a', bytes: quickTime, headerSize: 8 },
		])
		assert.deepStrictEqual(entriesOf(nested(stsdBytes(0, [quickTime], 0xffffff))), [
			{ type: 'mp4a', bytes: quickTime, headerSize: 8 },
		])
	})
})

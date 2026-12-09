import {
	createIsoBoxReadCursor,
	iterateChildBoxes,
	readBytes,
	readChildBoxes,
	readIsoBoxes,
	readStsd,
	readTemplate32,
	readUint16,
	seekIsoBox,
	seekIsoBoxes,
	type AudioSampleEntry,
	type IsoBoxReadCursor,
	type IsoInt64,
	type MovieBox,
	type TrackBox,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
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
const QUICKTIME_1: BoxField[] = [
	[1024, 4],
	[0, 4],
	[0, 4],
	[2, 4],
]
const QUICKTIME_2: BoxField[] = [...QUICKTIME_1, ...QUICKTIME_1, [0, 4]]

// The `moov` box is at 0, the `trak` box at 8, and the `free` box at 16.
const MOOV = boxBytes('moov', boxBytes('trak', boxBytes('free')))
// A `free` box is at 0. The `moov` box is at 8, the `trak` box at 16, and the second `free` box at 24.
const FREE_MOOV = new Uint8Array([...boxBytes('free'), ...MOOV])

function stsd(version: number, entry: Uint8Array): Uint8Array<ArrayBuffer> {
	return boxBytes('stsd', [version, 1], [0, 3], [1, 4], entry)
}

// An `stsd` box with a 64-bit size, so its header has 16 bytes.
function largeStsd(version: number, entry: Uint8Array): Uint8Array<ArrayBuffer> {
	const bytes = boxBytes('stsd', [entry.length + 24, 8], [version, 1], [0, 3], [1, 4], entry)

	new DataView(bytes.buffer).setUint32(0, 1)

	return bytes
}

// #region example
type QuickTimeAudioSampleEntry = AudioSampleEntry<'mp4a'> & { quickTime?: Uint8Array }

// A sound description of a QuickTime file has 16 or 36 more bytes before its child boxes.
// ISO/IEC 14496-12:2015 allows an `entry_version` of 1 only in an `stsd` box of version 1.
function readQuickTimeMp4a(cursor: IsoBoxReadCursor): QuickTimeAudioSampleEntry {
	const { view, parent } = cursor
	// With no parent box, the reader uses the layout of ISO/IEC 14496-12.
	let stsdVersion = 1

	if (parent !== undefined) {
		// The version of a full box is the first byte after its header. A header with a 64-bit size has 16 bytes.
		stsdVersion = view.getUint8(parent + (view.getUint32(parent) === 1 ? 16 : 8))
	}

	cursor.pos += 6

	const dataReferenceIndex = readUint16(cursor)
	const entryVersion = readUint16(cursor)

	cursor.pos += 6

	const channelCount = readUint16(cursor)
	const sampleSize = readUint16(cursor)

	cursor.pos += 4

	const sampleRate = readTemplate32(cursor)
	const extension = stsdVersion ? 0 : entryVersion === 1 ? 16 : entryVersion === 2 ? 36 : 0
	const entry: QuickTimeAudioSampleEntry = {
		type: 'mp4a',
		dataReferenceIndex,
		entryVersion,
		channelCount,
		sampleSize,
		sampleRate,
		boxes: [],
	}

	if (extension) {
		entry.quickTime = readBytes(cursor, extension)
	}

	entry.boxes = readChildBoxes(cursor)

	return entry
}
// #endregion example

function childTypes(data: Uint8Array): [string[], number | undefined] {
	const [parsed] = readIsoBoxes(data, { readers: { stsd: readStsd, mp4a: readQuickTimeMp4a } })
	const entry = (parsed as { boxes: QuickTimeAudioSampleEntry[] }).boxes[0]

	return [entry.boxes.map(child => child.type), entry.quickTime?.length]
}

function parentsOf(cursors: readonly IsoBoxReadCursor<IsoInt64>[]): (number | undefined)[] {
	return cursors.map(cursor => cursor.parent)
}

function childParents(cursor: IsoBoxReadCursor<IsoInt64>): (number | undefined)[] {
	return parentsOf([...iterateChildBoxes(cursor)].map(([, child]) => child))
}

describe('IsoBoxReadCursor parent', function () {
	it('should be undefined for a new cursor and for a box with no parent box', function () {
		const data = boxBytes('free')
		const parents: (number | undefined)[] = [createIsoBoxReadCursor(data).parent]

		readIsoBoxes(data, {
			readers: {
				free: cursor => {
					parents.push(cursor.parent)

					return { type: 'free', data: new Uint8Array() }
				},
			},
		})

		assert.deepStrictEqual(parents, [undefined, undefined])
	})

	it('should be the first byte of the parent box in a reader, at each level', function () {
		const data = new Uint8Array([
			...boxBytes('free'),
			...boxBytes('moov', boxBytes('trak', boxBytes('free')), boxBytes('free')),
		])
		const seen: [string, number | undefined][] = []
		const boxes = readIsoBoxes(data, {
			readers: {
				moov: (cursor): MovieBox => {
					seen.push(['moov before', cursor.parent])

					const children = readChildBoxes(cursor)

					seen.push(['moov after', cursor.parent])

					return { type: 'moov', boxes: children }
				},
				trak: (cursor): TrackBox => {
					seen.push(['trak before', cursor.parent])

					const children = readChildBoxes(cursor)

					seen.push(['trak after', cursor.parent])

					return { type: 'trak', boxes: children }
				},
				free: cursor => {
					seen.push(['free', cursor.parent])

					return { type: 'free', data: new Uint8Array() }
				},
			},
		})

		assert.strictEqual(boxes.length, 2)
		assert.deepStrictEqual(seen, [
			['free', undefined],
			['moov before', undefined],
			['trak before', 8],
			['free', 16],
			['trak after', 8],
			['free', 8],
			['moov after', undefined],
		])
	})

	it('should be the first byte of the parent box for a container with no reader', function () {
		let parent: number | undefined = -1

		readIsoBoxes(MOOV, {
			readers: {
				free: cursor => {
					parent = cursor.parent

					return { type: 'free', data: new Uint8Array() }
				},
			},
		})

		assert.strictEqual(parent, 8)
	})

	it('should be set by iterateChildBoxes', function () {
		const top = [...iterateChildBoxes(createIsoBoxReadCursor(FREE_MOOV))]

		assert.deepStrictEqual(
			top.map(([, cursor]) => cursor.parent),
			[undefined, undefined],
		)

		const [[, trak]] = [...iterateChildBoxes(top[1][1])]
		const [[, free]] = [...iterateChildBoxes(trak)]

		assert.strictEqual(trak.parent, 8)
		assert.strictEqual(free.parent, 16)
	})

	it('should keep the value for an iterator that a reader uses after it returns', function () {
		let inMoov: (number | undefined)[] = []
		let saved: Iterable<readonly [string, IsoBoxReadCursor]> = []
		let later: Iterable<readonly [string, IsoBoxReadCursor]> = []

		readIsoBoxes(FREE_MOOV, {
			readers: {
				moov: (cursor): MovieBox => {
					const boxes = readChildBoxes(cursor)

					inMoov = [...saved].map(([, child]) => child.parent)

					return { type: 'moov', boxes }
				},
				trak: (cursor): TrackBox => {
					saved = iterateChildBoxes(cursor)
					later = iterateChildBoxes(cursor)

					return { type: 'trak', boxes: [] }
				},
			},
		})

		assert.deepStrictEqual(inMoov, [16])
		assert.deepStrictEqual(
			[...later].map(([, child]) => child.parent),
			[16],
		)
	})

	it('should be set by seekIsoBox and seekIsoBoxes', function () {
		assert.strictEqual(seekIsoBox(FREE_MOOV, ['moov'])?.parent, undefined)
		assert.strictEqual(seekIsoBox(FREE_MOOV, ['moov', 'trak'])?.parent, 8)
		assert.strictEqual(seekIsoBox(FREE_MOOV, ['moov', 'trak', 'free'])?.parent, 16)
		assert.strictEqual(seekIsoBox(FREE_MOOV, [])?.parent, undefined)

		const trak = seekIsoBox(FREE_MOOV, ['moov', 'trak'])

		assert.ok(trak)
		assert.strictEqual(seekIsoBox(trak, ['free'])?.parent, 16)
		assert.strictEqual(seekIsoBox(trak, [])?.parent, 8)
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(trak, [])), [8])
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(trak, ['free'])), [16])
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(FREE_MOOV, ['moov', 'trak'])), [8])
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(FREE_MOOV, ['free'])), [undefined])
	})

	it('should let a custom reader read the version of the stsd box', function () {
		const iso = stsd(0, boxBytes('mp4a', ...audioFields(0), ESDS))
		const quickTime1 = stsd(0, boxBytes('mp4a', ...audioFields(1), ...QUICKTIME_1, ESDS))
		const quickTime2 = stsd(0, boxBytes('mp4a', ...audioFields(2), ...QUICKTIME_2, ESDS))
		const isoV1 = stsd(1, boxBytes('mp4a', ...audioFields(1), SRAT, ESDS))

		assert.deepStrictEqual(childTypes(iso), [['esds'], undefined])
		assert.deepStrictEqual(childTypes(quickTime1), [['esds'], 16])
		assert.deepStrictEqual(childTypes(quickTime2), [['esds'], 36])
		assert.deepStrictEqual(childTypes(isoV1), [['srat', 'esds'], undefined])
	})

	it('should let a custom reader read the version of an stsd box with a 64-bit size', function () {
		const quickTime1 = largeStsd(0, boxBytes('mp4a', ...audioFields(1), ...QUICKTIME_1, ESDS))
		const isoV1 = largeStsd(1, boxBytes('mp4a', ...audioFields(1), SRAT, ESDS))

		assert.deepStrictEqual(childTypes(quickTime1), [['esds'], 16])
		assert.deepStrictEqual(childTypes(isoV1), [['srat', 'esds'], undefined])
	})

	it('should be the first byte of a parent box with a 64-bit size', function () {
		const data = new Uint8Array([
			...boxBytes('free'),
			...largeStsd(1, boxBytes('mp4a', ...audioFields(1), SRAT, ESDS)),
		])
		const stsdCursor = seekIsoBox(data, ['stsd'])

		assert.ok(stsdCursor)

		// The stsd box has 8 bytes of fields before its sample entries.
		stsdCursor.pos += 8

		const [[, mp4a]] = [...iterateChildBoxes(stsdCursor)]

		assert.strictEqual(mp4a.start, 32)
		assert.strictEqual(mp4a.parent, 8)
		assert.strictEqual(seekIsoBox(stsdCursor, ['mp4a'])?.parent, 8)
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(stsdCursor, ['mp4a'])), [8])
	})

	it('should be 0 for the child boxes of a box at the first byte of the data', function () {
		const moov = seekIsoBox(MOOV, ['moov'])

		assert.ok(moov)
		assert.deepStrictEqual(childParents(moov), [0])
		assert.strictEqual(seekIsoBox(moov, ['trak'])?.parent, 0)
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(moov, ['trak'])), [0])
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(MOOV, ['moov', 'trak'])), [0])
	})

	it('should be a position in the view for data with a byte offset', function () {
		const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, ...FREE_MOOV])
		const data = bytes.subarray(7)
		const parents: (number | undefined)[] = []

		readIsoBoxes(data, {
			readers: {
				trak: (cursor): TrackBox => {
					parents.push(cursor.parent)

					return { type: 'trak', boxes: readChildBoxes(cursor) }
				},
				free: cursor => {
					parents.push(cursor.parent)

					return { type: 'free', data: new Uint8Array() }
				},
			},
		})

		assert.deepStrictEqual(parents, [undefined, 8, 16])

		const moov = seekIsoBox(data, ['moov'])

		assert.ok(moov)
		assert.deepStrictEqual(childParents(moov), [8])
		assert.strictEqual(seekIsoBox(moov, ['trak'])?.parent, 8)
		assert.strictEqual(seekIsoBox(data, ['moov', 'trak', 'free'])?.parent, 16)
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(moov, ['trak'])), [8])
		assert.deepStrictEqual(parentsOf(seekIsoBoxes(data, ['moov', 'trak', 'free'])), [16])
	})

	it('should keep the value of the input cursor after readChildBoxes returns or throws', function () {
		const data = new Uint8Array([
			...boxBytes('free'),
			...boxBytes('moov', boxBytes('trak', boxBytes('free'), boxBytes('free'))),
		])
		const failing = seekIsoBox(data, ['moov', 'trak'], {
			readers: {
				free: () => {
					throw new RangeError('The free reader failed')
				},
			},
		})

		assert.ok(failing)
		assert.throws(() => readChildBoxes(failing), {
			name: 'RangeError',
			message: 'The free reader failed',
		})
		assert.strictEqual(failing.parent, 8)

		const trak = seekIsoBox(data, ['moov', 'trak'])

		assert.ok(trak)
		assert.strictEqual(readChildBoxes(trak, 1).length, 1)
		assert.strictEqual(trak.parent, 8)
	})

	it('should keep the value in a copy of a cursor', function () {
		const trak = seekIsoBox(MOOV, ['moov', 'trak'])

		assert.ok(trak)

		const copy: IsoBoxReadCursor = { ...trak }
		const [[, free]] = [...iterateChildBoxes(copy)]

		assert.strictEqual(copy.parent, 0)
		assert.strictEqual(free.parent, 8)
	})

	it('should be undefined for the boxes of a cursor that the package did not create', function () {
		const view = new DataView(MOOV.buffer)
		const cursor: IsoBoxReadCursor = { view, start: 0, pos: 8, end: MOOV.length }
		const [[, trak]] = [...iterateChildBoxes(cursor)]
		const [[, free]] = [...iterateChildBoxes(trak)]

		assert.strictEqual(trak.parent, undefined)
		assert.strictEqual(free.parent, 8)
	})

	it('should count the levels of the depth limit from the first box of the data after a seek', function () {
		// 129 moov boxes, each inside the one before.
		let data = boxBytes('free')

		for (let i = 0; i < 129; i++) {
			data = boxBytes('moov', data)
		}

		const moov = seekIsoBox(data, ['moov'])

		assert.ok(moov)
		assert.throws(() => readChildBoxes(moov), {
			name: 'RangeError',
			message: 'The box moov is deeper than the limit of 128 levels',
		})
	})

	it('should let a custom reader read the version of the stsd box after a seek', function () {
		const data = boxBytes(
			'stbl',
			stsd(0, boxBytes('mp4a', ...audioFields(1), ...QUICKTIME_1, ESDS)),
		)
		const cursor = seekIsoBox(data, ['stbl', 'stsd'])

		assert.ok(cursor)

		// The stsd box has 8 bytes of fields before its sample entries.
		cursor.pos += 8

		const mp4a = seekIsoBox(cursor, ['mp4a'])

		assert.ok(mp4a)
		assert.strictEqual(mp4a.parent, 8)

		const entry = readQuickTimeMp4a(mp4a)

		assert.strictEqual(entry.quickTime?.length, 16)
		assert.deepStrictEqual(
			entry.boxes.map(child => child.type),
			['esds'],
		)
	})
})

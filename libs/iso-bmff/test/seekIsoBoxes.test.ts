import { readFile } from 'node:fs/promises'
import { expectType, type Equal } from './util/expectType.ts'
import { load } from './util/load.ts'
import { rawBytes } from './util/rawBytes.ts'
import { reduceUint8Arrays } from './util/reduceUint8Arrays.ts'
import { boxBytes } from './util/wideBoxes.ts'
import {
	assert,
	createIsoBoxReadCursor,
	describe,
	filterBoxes,
	it,
	readChildBoxes,
	readInt64AsBigInt,
	readIsoBoxes,
	readTfdt,
	readUint8,
	seekIsoBox,
	seekIsoBoxes,
	type IsoBoxReadCursor,
	type MovieBox,
	type ParsedIsoBox,
} from './util/box.ts'

const TFDT_PATH = ['moof', 'traf', 'tfdt']

function tfdtTimes(file: string): number[] {
	return filterBoxes(file, 'tfdt', { readers: { tfdt: readTfdt } }).map(
		box => box.baseMediaDecodeTime,
	)
}

// A box with one byte of content
function leaf(type: string, value: number): Uint8Array {
	return boxBytes(type, [value, 1])
}

// A box with a largesize field
function largeBox(type: string, body: Uint8Array): Uint8Array {
	const box = new Uint8Array(16 + body.length)
	const view = new DataView(box.buffer)

	view.setUint32(0, 1)
	box.set(
		[...type].map(char => char.charCodeAt(0)),
		4,
	)
	view.setUint32(12, box.length)
	box.set(body, 16)

	return box
}

function firstBytes(cursors: IsoBoxReadCursor[]): number[] {
	return cursors.map(cursor => readUint8(cursor))
}

describe('seekIsoBoxes', function () {
	it('should return a cursor for every box at the path', async function () {
		// #region example
		const segment = await readFile(new URL('./fixtures/captions_fragmented.mp4', import.meta.url))

		const times = seekIsoBoxes(segment, ['moof', 'traf', 'tfdt']).map(
			cursor => readTfdt(cursor)?.baseMediaDecodeTime,
		)
		// #endregion example

		const expected = tfdtTimes('captions_fragmented.mp4')

		assert.ok(expected.length > 100)
		assert.deepStrictEqual(times, expected)
	})

	it('should cover the bytes of each box from start to end', function () {
		const originals = rawBytes('captions_fragmented.mp4', 'tfdt')
		const cursors = seekIsoBoxes(load('captions_fragmented.mp4'), TFDT_PATH)

		assert.ok(originals.length > 100)
		assert.strictEqual(cursors.length, originals.length)

		cursors.forEach((cursor, index) => {
			assert.strictEqual(cursor.pos, cursor.start + 8)
			assert.deepStrictEqual(
				new Uint8Array(
					cursor.view.buffer,
					cursor.view.byteOffset + cursor.start,
					cursor.end - cursor.start,
				),
				originals[index],
			)
		})
	})

	it('should return the boxes of every level in the order of the data', function () {
		const data = reduceUint8Arrays([
			boxBytes(
				'aaaa',
				boxBytes('bbbb', leaf('cccc', 1), leaf('dddd', 9), leaf('cccc', 2)),
				leaf('cccc', 9),
				boxBytes('bbbb', leaf('cccc', 3), leaf('cccc', 4)),
			),
			boxBytes('free', boxBytes('bbbb', leaf('cccc', 9))),
			boxBytes(
				'aaaa',
				boxBytes('bbbb', leaf('cccc', 5), leaf('cccc', 6)),
				boxBytes('bbbb', leaf('cccc', 7), leaf('cccc', 8)),
			),
		])

		assert.deepStrictEqual(
			firstBytes(seekIsoBoxes(data, ['aaaa', 'bbbb', 'cccc'])),
			[1, 2, 3, 4, 5, 6, 7, 8],
		)
	})

	it('should return a new cursor for each box', function () {
		const data = reduceUint8Arrays([leaf('aaaa', 1), leaf('aaaa', 2)])
		const [first, second] = seekIsoBoxes(data, ['aaaa'])

		assert.ok(first && second)
		assert.notStrictEqual(first, second)
		assert.deepStrictEqual([first.start, first.pos, first.end], [0, 8, 9])
		assert.deepStrictEqual([second.start, second.pos, second.end], [9, 17, 18])

		first.pos = first.end

		assert.strictEqual(second.pos, 17)
	})

	it('should search a later box of a type when the first box of that type has no match', function () {
		const data = reduceUint8Arrays([
			boxBytes('aaaa', leaf('cccc', 9)),
			boxBytes('aaaa', leaf('bbbb', 1)),
		])

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa', 'bbbb'])), [1])
	})

	it('should search a path that has one type at two levels', function () {
		const data = reduceUint8Arrays([
			boxBytes('aaaa', leaf('aaaa', 1), leaf('bbbb', 9), leaf('aaaa', 2)),
			leaf('aaaa', 9),
			boxBytes('aaaa', boxBytes('bbbb', leaf('aaaa', 9)), leaf('aaaa', 3)),
		])

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa', 'aaaa'])), [1, 2, 3])
		assert.deepStrictEqual(
			firstBytes(
				seekIsoBoxes(boxBytes('aaaa', leaf('aaaa', 9), boxBytes('aaaa', leaf('aaaa', 4))), [
					'aaaa',
					'aaaa',
					'aaaa',
				]),
			),
			[4],
		)
	})

	it('should compare every character of a type', function () {
		const data = reduceUint8Arrays([
			leaf('baaa', 9),
			leaf('abaa', 9),
			leaf('aaaa', 1),
			leaf('aaba', 9),
			leaf('aaab', 9),
		])

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa'])), [1])
	})

	it('should return an empty array for a missing box', function () {
		const data = load('mss_moof_tfdt.mp4')

		assert.deepStrictEqual(seekIsoBoxes(data, ['moof', 'traf', 'sidx']), [])
		assert.deepStrictEqual(seekIsoBoxes(data, ['moov']), [])
		assert.deepStrictEqual(seekIsoBoxes(new Uint8Array(0), ['moov']), [])
	})

	it('should search only the child boxes of each box in the path', function () {
		const data = reduceUint8Arrays([boxBytes('free', leaf('aaaa', 9)), leaf('aaaa', 1)])

		assert.deepStrictEqual(seekIsoBoxes(load('mss_moof_tfdt.mp4'), ['moof', 'mdat']), [])
		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa'])), [1])
	})

	it('should stop before a truncated box', function () {
		const data = reduceUint8Arrays([leaf('aaaa', 1), leaf('aaaa', 2), leaf('aaaa', 3)])
		const short = new Uint8Array([0, 0, 0, 7, 0x61, 0x61, 0x61, 0x61])

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data.subarray(0, 26), ['aaaa'])), [1, 2])
		assert.deepStrictEqual(
			firstBytes(
				seekIsoBoxes(reduceUint8Arrays([leaf('aaaa', 1), short, leaf('aaaa', 3)]), ['aaaa']),
			),
			[1],
		)
	})

	it('should continue after the parent of a truncated box', function () {
		// The second child of the first box declares 16 bytes and has 8.
		const child = new Uint8Array([0, 0, 0, 16, 0x62, 0x62, 0x62, 0x62])
		const data = reduceUint8Arrays([
			boxBytes('aaaa', leaf('bbbb', 1), child),
			boxBytes('aaaa', leaf('bbbb', 2)),
		])

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa', 'bbbb'])), [1, 2])
	})

	it('should not return a child that passes the end of its parent', function () {
		const child = new Uint8Array([0, 0, 0, 16, 0x62, 0x62, 0x62, 0x62])
		const data = reduceUint8Arrays([boxBytes('aaaa', child), boxBytes('free', new Uint8Array(8))])

		assert.deepStrictEqual(seekIsoBoxes(data, ['aaaa', 'bbbb']), [])
	})

	it('should return a box with a size of 0 that ends at the end of the data', function () {
		const last = leaf('aaaa', 2)

		new DataView(last.buffer).setUint32(0, 0)

		const cursors = seekIsoBoxes(reduceUint8Arrays([leaf('aaaa', 1), last]), ['aaaa'])

		assert.deepStrictEqual(
			cursors.map(cursor => [cursor.start, cursor.pos, cursor.end]),
			[
				[0, 8, 9],
				[9, 17, 18],
			],
		)
	})

	it('should search the child boxes of a box with a size of 0', function () {
		const last = boxBytes('aaaa', leaf('bbbb', 2), leaf('bbbb', 3))

		new DataView(last.buffer).setUint32(0, 0)

		const data = reduceUint8Arrays([boxBytes('aaaa', leaf('bbbb', 1)), last])

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa', 'bbbb'])), [1, 2, 3])
	})

	it('should accept a DataView and an ArrayBuffer', function () {
		const bytes = reduceUint8Arrays([
			new Uint8Array(3),
			new Uint8Array(load('captions_fragmented.mp4')),
		])
		const expected = tfdtTimes('captions_fragmented.mp4')
		const view = new DataView(bytes.buffer, bytes.byteOffset + 3, bytes.length - 3)
		const buffer = bytes.buffer.slice(bytes.byteOffset + 3, bytes.byteOffset + bytes.length)

		assert.deepStrictEqual(
			seekIsoBoxes(view, TFDT_PATH).map(cursor => readTfdt(cursor)?.baseMediaDecodeTime),
			expected,
		)
		assert.deepStrictEqual(
			seekIsoBoxes(buffer, TFDT_PATH).map(cursor => readTfdt(cursor)?.baseMediaDecodeTime),
			expected,
		)
	})

	it('should accept a readonly path', function () {
		const path = ['moof', 'traf', 'tfdt'] as const

		assert.strictEqual(seekIsoBoxes(load('mss_moof_tfdt.mp4'), path).length, 1)
	})

	it('should count the positions from the first byte of a subarray input', function () {
		const data = new Uint8Array(load('captions_fragmented.mp4'))
		const input = reduceUint8Arrays([new Uint8Array(5), data]).subarray(5)
		const expected = seekIsoBoxes(data, TFDT_PATH)
		const cursors = seekIsoBoxes(input, TFDT_PATH)

		assert.ok(expected.length > 100)
		assert.deepStrictEqual(
			cursors.map(cursor => [cursor.start, cursor.pos, cursor.end]),
			expected.map(cursor => [cursor.start, cursor.pos, cursor.end]),
		)
		assert.deepStrictEqual(
			cursors.map(cursor => readTfdt(cursor)?.baseMediaDecodeTime),
			tfdtTimes('captions_fragmented.mp4'),
		)
	})

	it('should search from the position of a cursor and not move that cursor', function () {
		const data = reduceUint8Arrays([
			leaf('aaaa', 1),
			boxBytes('wrap', leaf('aaaa', 2), leaf('aaaa', 3), leaf('aaaa', 4)),
			leaf('aaaa', 5),
		])
		const cursor = seekIsoBox(data, ['wrap'])

		assert.ok(cursor)

		cursor.pos += 9

		const found = seekIsoBoxes(cursor, ['aaaa'])

		assert.deepStrictEqual(firstBytes(found), [3, 4])
		assert.deepStrictEqual([cursor.start, cursor.pos, cursor.end], [9, 26, 44])
	})

	it('should search the child boxes of a cursor after the caller moves its position', function () {
		const [stsd] = seekIsoBoxes(load('test_frag.mp4'), [
			'moov',
			'trak',
			'mdia',
			'minf',
			'stbl',
			'stsd',
		])

		assert.ok(stsd)

		stsd.pos += 8 // version, flags, and entry_count

		const [avc1] = seekIsoBoxes(stsd, ['avc1'])

		assert.ok(avc1)
		assert.strictEqual(avc1.start, stsd.pos)
		assert.strictEqual(avc1.end - avc1.start, 136)
	})

	it('should return the same box of each track', function () {
		const stsds = seekIsoBoxes(load('test_frag.mp4'), [
			'moov',
			'trak',
			'mdia',
			'minf',
			'stbl',
			'stsd',
		])

		assert.strictEqual(stsds.length, 2)
		assert.ok(stsds[0] && stsds[1] && stsds[0].end <= stsds[1].start)
	})

	it('should read 64-bit fields with the int64 option', function () {
		const cursors = seekIsoBoxes(load('mss_moof_tfdt.mp4'), TFDT_PATH, { int64: readInt64AsBigInt })
		const [cursor] = cursors

		assert.ok(cursor)

		const time = readTfdt(cursor)?.baseMediaDecodeTime

		expectType<Equal<typeof cursors, IsoBoxReadCursor<bigint>[]>>(true)
		expectType<Equal<typeof time, bigint | undefined>>(true)
		assert.strictEqual(time, BigInt(tfdtTimes('mss_moof_tfdt.mp4')[0] ?? -1))
	})

	it('should keep the readers map and the int64 option of a cursor input', function () {
		const readers = { tfdt: readTfdt }
		const cursor = createIsoBoxReadCursor(load('mss_moof_tfdt.mp4'), {
			readers,
			int64: readInt64AsBigInt,
		})
		const cursors = seekIsoBoxes(cursor, TFDT_PATH)
		const [tfdt] = cursors

		assert.ok(tfdt)
		expectType<Equal<typeof cursors, IsoBoxReadCursor<bigint>[]>>(true)
		assert.strictEqual(tfdt.view, cursor.view)
		assert.strictEqual(tfdt.readers, readers)
		assert.strictEqual(tfdt.int64, readInt64AsBigInt)
		assert.strictEqual(
			readTfdt(tfdt)?.baseMediaDecodeTime,
			BigInt(tfdtTimes('mss_moof_tfdt.mp4')[0] ?? -1),
		)
	})

	it('should reject a configuration with a cursor input at compile time', function () {
		const cursor = createIsoBoxReadCursor(load('mss_moof_tfdt.mp4'))

		assert.strictEqual(
			// @ts-expect-error A cursor has its configuration, so the call takes no third argument.
			seekIsoBoxes(cursor, TFDT_PATH, { int64: readInt64AsBigInt }).length,
			1,
		)
	})

	it('should keep the readers map and the int64 option of the configuration', function () {
		const readers = { tfdt: readTfdt }
		const [tfdt] = seekIsoBoxes(load('mss_moof_tfdt.mp4'), TFDT_PATH, {
			readers,
			int64: readInt64AsBigInt,
		})

		assert.ok(tfdt)
		assert.strictEqual(tfdt.readers, readers)
		assert.strictEqual(tfdt.int64, readInt64AsBigInt)
	})

	it('should return a cursor at the first byte of usertype for a uuid box', function () {
		const usertype = new Uint8Array(16).fill(7)
		const [cursor] = seekIsoBoxes(boxBytes('uuid', usertype, new Uint8Array([0xcc])), ['uuid'])

		assert.ok(cursor)
		assert.strictEqual(cursor.pos, 8)
		assert.strictEqual(readUint8(cursor), 7)
	})

	it('should start the list of boxes of a uuid box at the first byte of usertype', function () {
		const data = boxBytes('uuid', leaf('bbbb', 1), leaf('bbbb', 2))

		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['uuid', 'bbbb'])), [1, 2])
	})

	it('should stop before a uuid box with no room for usertype', function () {
		const short = boxBytes('uuid', new Uint8Array(15))

		assert.deepStrictEqual(seekIsoBoxes(boxBytes('uuid'), ['uuid']), [])
		assert.deepStrictEqual(seekIsoBoxes(boxBytes('uuid', new Uint8Array(15)), ['uuid']), [])
		assert.deepStrictEqual(
			firstBytes(
				seekIsoBoxes(reduceUint8Arrays([leaf('aaaa', 1), short, leaf('aaaa', 2)]), ['aaaa']),
			),
			[1],
		)
	})

	it('should return a cursor after the header of a box with a largesize', function () {
		const large = largeBox('mdat', new Uint8Array([0xaa]))
		const cursors = seekIsoBoxes(reduceUint8Arrays([boxBytes('free'), large, large]), ['mdat'])

		assert.deepStrictEqual(
			cursors.map(cursor => [cursor.start, cursor.pos, cursor.end]),
			[
				[8, 24, 25],
				[25, 41, 42],
			],
		)
		assert.deepStrictEqual(firstBytes(cursors), [0xaa, 0xaa])
	})

	it('should search the child boxes of a box with a largesize', function () {
		const [cursor] = seekIsoBoxes(largeBox('aaaa', leaf('bbbb', 5)), ['aaaa', 'bbbb'])

		assert.ok(cursor)
		assert.strictEqual(cursor.start, 16)
		assert.strictEqual(readUint8(cursor), 5)
	})

	it('should return a box with a largesize below the first level', function () {
		const data = boxBytes('aaaa', leaf('bbbb', 1), largeBox('bbbb', leaf('cccc', 5)))
		const cursors = seekIsoBoxes(data, ['aaaa', 'bbbb'])

		assert.deepStrictEqual(
			cursors.map(cursor => [cursor.start, cursor.pos, cursor.end]),
			[
				[8, 16, 17],
				[17, 33, 42],
			],
		)
		assert.deepStrictEqual(firstBytes(seekIsoBoxes(data, ['aaaa', 'bbbb', 'cccc'])), [5])
	})

	it('should find a box whose type has a byte above 0x7f', function () {
		// The type bytes are a9 74 6f 6f, the QuickTime type '©too'.
		const tool = new Uint8Array([0, 0, 0, 9, 0xa9, 0x74, 0x6f, 0x6f, 0x07])
		const [cursor] = seekIsoBoxes(reduceUint8Arrays([boxBytes('free'), tool]), ['©too'])

		assert.ok(cursor)
		assert.strictEqual(cursor.start, 8)
		assert.strictEqual(readUint8(cursor), 0x07)
	})

	it('should return one cursor at the position of the input for an empty path', function () {
		const readers = { tfdt: readTfdt }
		const data = reduceUint8Arrays([
			leaf('aaaa', 1),
			boxBytes('wrap', leaf('aaaa', 2)),
			leaf('aaaa', 3),
		])
		const input = seekIsoBox(data, ['wrap'], { readers, int64: readInt64AsBigInt })

		assert.ok(input)

		input.pos += 3

		const cursors = seekIsoBoxes(input, [])
		const [cursor] = cursors

		assert.strictEqual(cursors.length, 1)
		assert.ok(cursor)
		assert.notStrictEqual(cursor, input)
		assert.deepStrictEqual([cursor.start, cursor.pos, cursor.end], [9, 20, 26])
		assert.strictEqual(cursor.view, input.view)
		assert.strictEqual(cursor.readers, readers)
		assert.strictEqual(cursor.int64, readInt64AsBigInt)
		assert.deepStrictEqual(
			seekIsoBoxes(boxBytes('free'), []).map(found => [found.start, found.pos, found.end]),
			[[0, 0, 8]],
		)
		assert.deepStrictEqual(
			seekIsoBoxes(new Uint8Array(0), []).map(found => [found.start, found.pos, found.end]),
			[[0, 0, 0]],
		)
	})

	it('should keep the depth limit of readChildBoxes for the cursors of a reader', function () {
		// 300 moov boxes, each inside the one before.
		let bytes = boxBytes('free')

		for (let i = 0; i < 300; i++) {
			bytes = boxBytes('moov', bytes)
		}

		const readers = {
			moov: (cursor: IsoBoxReadCursor): MovieBox => {
				const boxes: ParsedIsoBox[] = []

				for (const child of seekIsoBoxes(cursor, ['moov'])) {
					boxes.push(...readChildBoxes({ ...child, pos: child.start }))
				}

				return { type: 'moov', boxes }
			},
		}

		assert.throws(() => readIsoBoxes(bytes, { readers }), {
			name: 'RangeError',
			message: 'The box moov is deeper than the limit of 128 levels',
		})
	})

	it('should keep the depth limit of readChildBoxes for the cursor of an empty path', function () {
		// 300 moov boxes, each inside the one before.
		let bytes = boxBytes('free')

		for (let i = 0; i < 300; i++) {
			bytes = boxBytes('moov', bytes)
		}

		const readers = {
			moov: (cursor: IsoBoxReadCursor): MovieBox => {
				const boxes: ParsedIsoBox[] = []

				for (const child of seekIsoBoxes(cursor, [])) {
					boxes.push(...readChildBoxes(child))
				}

				return { type: 'moov', boxes }
			},
		}

		assert.throws(() => readIsoBoxes(bytes, { readers }), {
			name: 'RangeError',
			message: 'The box moov is deeper than the limit of 128 levels',
		})
	})

	it('should throw a RangeError for a type that does not have 4 characters', function () {
		assert.throws(() => seekIsoBoxes(boxBytes('free'), ['fre']), /"fre"/)
		assert.throws(() => seekIsoBoxes(boxBytes('free'), ['freee']), RangeError)
		assert.throws(() => seekIsoBoxes(new Uint8Array(0), ['x']), RangeError)
	})

	it('should throw a RangeError for a bad type after a missing box', function () {
		assert.throws(() => seekIsoBoxes(boxBytes('free'), ['moov', 'x']), /"x"/)
	})
})

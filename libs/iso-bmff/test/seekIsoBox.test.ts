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
const STSD_PATH = ['moov', 'trak', 'mdia', 'minf', 'stbl', 'stsd']

// A box with one byte of content
function leaf(type: string, value: number): Uint8Array {
	return boxBytes(type, [value, 1])
}

function tfdtTime(): number {
	const [tfdt] = filterBoxes('mss_moof_tfdt.mp4', 'tfdt', { readers: { tfdt: readTfdt } })

	return tfdt?.baseMediaDecodeTime ?? -1
}

describe('seekIsoBox', function () {
	it('should return a cursor for the first box at the path', async function () {
		// #region example
		const segment = await readFile(new URL('./fixtures/mss_moof_tfdt.mp4', import.meta.url))

		const cursor = seekIsoBox(segment, ['moof', 'traf', 'tfdt'])
		const time = cursor ? readTfdt(cursor)?.baseMediaDecodeTime : null
		// #endregion example

		assert.strictEqual(time, tfdtTime())
	})

	it('should cover the bytes of the box from start to end', function () {
		const data = load('mss_moof_tfdt.mp4')
		const [original] = rawBytes('mss_moof_tfdt.mp4', 'tfdt')
		const cursor = seekIsoBox(data, TFDT_PATH)

		assert.ok(cursor && original)
		assert.strictEqual(cursor.pos, cursor.start + 8)
		assert.deepStrictEqual(
			new Uint8Array(
				cursor.view.buffer,
				cursor.view.byteOffset + cursor.start,
				cursor.end - cursor.start,
			),
			original,
		)
	})

	it('should read 64-bit fields with the int64 option', function () {
		const cursor = seekIsoBox(load('mss_moof_tfdt.mp4'), TFDT_PATH, { int64: readInt64AsBigInt })

		assert.ok(cursor)

		const time = readTfdt(cursor)?.baseMediaDecodeTime

		expectType<Equal<typeof time, bigint | undefined>>(true)
		assert.strictEqual(time, BigInt(tfdtTime()))
	})

	it('should return null for a missing box', function () {
		const data = load('mss_moof_tfdt.mp4')

		assert.strictEqual(seekIsoBox(data, ['moof', 'traf', 'sidx']), null)
		assert.strictEqual(seekIsoBox(data, ['moov']), null)
	})

	it('should return null for a truncated box', function () {
		const data = new Uint8Array(load('mss_moof_tfdt.mp4'))
		const tfdt = seekIsoBox(data, TFDT_PATH)

		assert.ok(tfdt)
		assert.strictEqual(seekIsoBox(data.subarray(0, tfdt.start + 10), TFDT_PATH), null)
	})

	it('should count the positions from the first byte of a subarray input', function () {
		const data = new Uint8Array(load('mss_moof_tfdt.mp4'))
		const input = reduceUint8Arrays([new Uint8Array(5), data]).subarray(5)
		const expected = seekIsoBox(data, TFDT_PATH)
		const cursor = seekIsoBox(input, TFDT_PATH)

		assert.ok(cursor && expected)
		assert.strictEqual(cursor.start, expected.start)
		assert.strictEqual(cursor.pos, expected.pos)
		assert.strictEqual(cursor.end, expected.end)
		assert.strictEqual(readTfdt(cursor)?.baseMediaDecodeTime, tfdtTime())
	})

	it('should search from the position of a cursor and not move that cursor', function () {
		// #region cursor
		const stsd = seekIsoBox(load('test_frag.mp4'), ['moov', 'trak', 'mdia', 'minf', 'stbl', 'stsd'])

		if (stsd) {
			stsd.pos += 8 // version, flags, and entry_count
		}

		const avc1 = stsd && seekIsoBox(stsd, ['avc1'])
		// #endregion cursor

		assert.ok(stsd && avc1)
		assert.strictEqual(stsd.pos, stsd.start + 16)
		assert.strictEqual(avc1.end - avc1.start, 136)
		assert.strictEqual(avc1.start, stsd.pos)
		assert.notStrictEqual(avc1, stsd)
	})

	it('should keep the int64 option of a cursor input', function () {
		const cursor = createIsoBoxReadCursor(load('mss_moof_tfdt.mp4'), { int64: readInt64AsBigInt })
		const tfdt = seekIsoBox(cursor, TFDT_PATH)

		assert.ok(tfdt)
		expectType<Equal<typeof tfdt, IsoBoxReadCursor<bigint>>>(true)
		assert.strictEqual(readTfdt(tfdt)?.baseMediaDecodeTime, BigInt(tfdtTime()))
		assert.strictEqual(cursor.pos, 0)
	})

	it('should return a cursor at the first byte of usertype for a uuid box', function () {
		const usertype = new Uint8Array(16).fill(7)
		const cursor = seekIsoBox(boxBytes('uuid', usertype, new Uint8Array([0xcc])), ['uuid'])

		assert.ok(cursor)
		assert.strictEqual(cursor.pos, 8)
		assert.strictEqual(readUint8(cursor), 7)
	})

	it('should return null at a uuid box with no room for usertype', function () {
		const short = boxBytes('uuid', new Uint8Array(15))

		assert.strictEqual(seekIsoBox(boxBytes('uuid'), ['uuid']), null)
		assert.strictEqual(seekIsoBox(reduceUint8Arrays([short, boxBytes('free')]), ['free']), null)
	})

	it('should return a cursor after the header of a box with a largesize', function () {
		const large = new Uint8Array(17)
		const view = new DataView(large.buffer)

		view.setUint32(0, 1)
		view.setUint32(4, 0x6d646174) // mdat
		view.setUint32(12, 17)
		large[16] = 0xaa

		const cursor = seekIsoBox(reduceUint8Arrays([boxBytes('free'), large]), ['mdat'])

		assert.ok(cursor)
		assert.strictEqual(cursor.start, 8)
		assert.strictEqual(cursor.pos, 24)
		assert.strictEqual(readUint8(cursor), 0xaa)
	})

	it('should find a box whose type has a byte above 0x7f', function () {
		// The type bytes are a9 74 6f 6f, the QuickTime type '©too'.
		const tool = new Uint8Array([0, 0, 0, 9, 0xa9, 0x74, 0x6f, 0x6f, 0x07])
		const cursor = seekIsoBox(reduceUint8Arrays([boxBytes('free'), tool]), ['©too'])

		assert.ok(cursor)
		assert.strictEqual(cursor.start, 8)
		assert.strictEqual(readUint8(cursor), 0x07)
	})

	it('should return a cursor at the position of the input for an empty path', function () {
		const cursor = seekIsoBox(boxBytes('free'), [])

		assert.ok(cursor)
		assert.strictEqual(cursor.start, 0)
		assert.strictEqual(cursor.pos, 0)
		assert.strictEqual(cursor.end, 8)
	})

	it('should throw a RangeError for a type that does not have 4 characters', function () {
		assert.throws(() => seekIsoBox(boxBytes('free'), ['fre']), /"fre"/)
		assert.throws(() => seekIsoBox(boxBytes('free'), ['freee']), RangeError)
	})

	it('should throw a RangeError for a bad type after a missing box', function () {
		assert.throws(() => seekIsoBox(boxBytes('free'), ['moov', 'x']), /"x"/)
	})

	it('should search only inside the parent box', function () {
		assert.strictEqual(seekIsoBox(load('mss_moof_tfdt.mp4'), ['moof', 'mdat']), null)
	})

	it('should return null for a child that passes the end of its parent', function () {
		const child = new Uint8Array([0, 0, 0, 16, 0x62, 0x62, 0x62, 0x62])
		const data = reduceUint8Arrays([boxBytes('aaaa', child), boxBytes('free', new Uint8Array(8))])

		assert.strictEqual(seekIsoBox(data, ['aaaa', 'bbbb']), null)
	})

	it('should search a later box of a type when a box of that type has no box at the path', function () {
		const data = reduceUint8Arrays([
			boxBytes('aaaa', leaf('cccc', 9)),
			boxBytes('aaaa', boxBytes('bbbb', leaf('dddd', 9)), boxBytes('bbbb', leaf('cccc', 1))),
			boxBytes('aaaa', boxBytes('bbbb', leaf('cccc', 2))),
		])
		const cursor = seekIsoBox(data, ['aaaa', 'bbbb', 'cccc'])

		assert.ok(cursor)
		assert.deepStrictEqual([cursor.start, cursor.pos, cursor.end], [50, 58, 59])
		assert.strictEqual(readUint8(cursor), 1)
	})

	it('should return the first box at the path', function () {
		const data = reduceUint8Arrays([
			boxBytes('aaaa', leaf('bbbb', 1), leaf('bbbb', 2)),
			boxBytes('aaaa', leaf('bbbb', 3)),
		])
		const cursor = seekIsoBox(data, ['aaaa', 'bbbb'])

		assert.ok(cursor)
		assert.strictEqual(readUint8(cursor), 1)
	})

	it('should return null when no box of a type has a box at the path', function () {
		const data = reduceUint8Arrays([
			boxBytes('aaaa', leaf('cccc', 9)),
			boxBytes('aaaa', boxBytes('dddd', leaf('bbbb', 9))),
			leaf('bbbb', 9),
		])

		assert.strictEqual(seekIsoBox(data, ['aaaa', 'bbbb']), null)
	})

	it('should search a path that has one type at two levels', function () {
		const data = reduceUint8Arrays([
			leaf('aaaa', 9),
			boxBytes('aaaa', leaf('bbbb', 9), leaf('aaaa', 1)),
		])
		const cursor = seekIsoBox(data, ['aaaa', 'aaaa'])

		assert.ok(cursor)
		assert.strictEqual(readUint8(cursor), 1)
	})

	it('should return the first cursor of seekIsoBoxes', function () {
		const cases: [string, string[]][] = [
			['captions_fragmented.mp4', TFDT_PATH],
			['test_frag.mp4', STSD_PATH],
			['test_frag.mp4', ['moov', 'trak']],
			['test_frag.mp4', ['moof', 'traf', 'trun']],
			['mss_moof_tfdt.mp4', ['moof', 'traf', 'sidx']],
		]

		for (const [file, path] of cases) {
			const data = load(file)
			const cursor = seekIsoBox(data, path)
			const [first] = seekIsoBoxes(data, path)

			assert.deepStrictEqual(
				cursor && [cursor.start, cursor.pos, cursor.end],
				first ? [first.start, first.pos, first.end] : null,
			)
		}
	})

	it('should keep the depth limit of readChildBoxes for the cursor of a reader', function () {
		// 300 moov boxes, each inside the one before.
		let bytes = boxBytes('free')

		for (let i = 0; i < 300; i++) {
			bytes = boxBytes('moov', bytes)
		}

		const readers = {
			moov: (cursor: IsoBoxReadCursor): MovieBox => {
				const boxes: ParsedIsoBox[] = []

				const child = seekIsoBox(cursor, ['moov'])

				if (child) {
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

	it('should search the child boxes of a box with a size of 0', function () {
		const last = boxBytes('aaaa', leaf('bbbb', 2))

		new DataView(last.buffer).setUint32(0, 0)

		const cursor = seekIsoBox(reduceUint8Arrays([boxBytes('aaaa', leaf('cccc', 9)), last]), [
			'aaaa',
			'bbbb',
		])

		assert.ok(cursor)
		assert.strictEqual(readUint8(cursor), 2)
	})

	it('should stop at the end of a cursor input', function () {
		const data = reduceUint8Arrays([boxBytes('wrap', leaf('bbbb', 1)), leaf('aaaa', 9)])
		const wrap = seekIsoBox(data, ['wrap'])

		assert.ok(wrap)
		assert.strictEqual(seekIsoBox(wrap, ['aaaa']), null)
	})

	it('should return a new cursor with the readers map of a cursor input', function () {
		const readers = { tfdt: readTfdt }
		const input = createIsoBoxReadCursor(load('mss_moof_tfdt.mp4'), { readers })
		const copy = seekIsoBox(input, [])
		const tfdt = seekIsoBox(input, TFDT_PATH)

		assert.ok(copy && tfdt)
		assert.notStrictEqual(copy, input)
		assert.strictEqual(copy.readers, readers)
		assert.strictEqual(tfdt.readers, readers)
		assert.strictEqual(tfdt.view, input.view)
	})

	it('should find a box past the boxes of other types', function () {
		const data = load('test_frag.mp4')

		assert.ok(seekIsoBox(data, STSD_PATH))
	})
})

import { load } from './util/load.ts'
import { reduceUint8Arrays } from './util/reduceUint8Arrays.ts'
import { boxBytes } from './util/wideBoxes.ts'
import {
	assert,
	createDefaultReaderConfig,
	createIsoBoxReadCursor,
	describe,
	it,
	iterateChildBoxes,
	nextIsoBox,
	readChildBoxes,
	readIsoBoxes,
	seekIsoBox,
	seekIsoBoxes,
} from './util/box.ts'

const TFHD = boxBytes('tfhd', [0, 4], [1, 4])
const TRUN = boxBytes('trun', [0, 4], [0, 4])
// A box with a size below its header size
const BAD = boxBytes('free')
new DataView(BAD.buffer).setUint32(0, 4)
const TRAF = boxBytes('traf', TFHD, TRUN, BAD, TRUN)
const MOOF = boxBytes('moof', TRAF)
const URL_BOX = boxBytes('url ', [0, 1], [1, 3])
const TRAF_START = 8
const BAD_START = TRAF_START + 8 + TFHD.length + TRUN.length

function truncatedError(at: number, cause: string): { name: string; message: string } {
	return { name: 'RangeError', message: `Truncated box at ${at}: ${cause}` }
}

const BAD_ERROR = truncatedError(BAD_START, 'size 4 is below the header size')

describe('truncated', function () {
	it('should stop before a truncated box by default', function () {
		assert.strictEqual(seekIsoBoxes(MOOF, ['moof', 'traf', 'trun']).length, 1)
	})

	it('should throw from seekIsoBoxes with the option', function () {
		assert.throws(
			() => seekIsoBoxes(MOOF, ['moof', 'traf', 'trun'], { truncated: 'throw' }),
			BAD_ERROR,
		)
	})

	it('should not throw from seekIsoBox for a truncated box after the result', function () {
		const cursor = createIsoBoxReadCursor(MOOF, { truncated: 'throw' })

		assert.ok(seekIsoBox(cursor, ['moof', 'traf', 'tfhd']))
	})

	it('should throw from seekIsoBox for a truncated box before the result', function () {
		const cursor = createIsoBoxReadCursor(MOOF, { truncated: 'throw' })

		assert.throws(() => seekIsoBox(cursor, ['moof', 'traf', 'tfdt']), BAD_ERROR)
	})

	it('should return null from seekIsoBox for a missing box in complete data', function () {
		const data = load('mss_moof_tfdt.mp4')

		assert.strictEqual(seekIsoBox(data, ['moof', 'traf', 'abcd'], { truncated: 'throw' }), null)
	})

	it('should give the option to each cursor of a seekIsoBoxes result', function () {
		const [traf] = seekIsoBoxes(MOOF, ['moof', 'traf'], { truncated: 'throw' })

		assert.ok(traf)
		assert.strictEqual(traf.truncated, 'throw')
		nextIsoBox(traf)
		nextIsoBox(traf)
		assert.throws(() => nextIsoBox(traf), BAD_ERROR)
		assert.strictEqual(traf.pos, BAD_START)
	})

	it('should give the option to each cursor of an iteration', function () {
		const moof = createIsoBoxReadCursor(MOOF, { truncated: 'throw' })
		const [[, outer]] = [...iterateChildBoxes(moof)]
		const [[, traf]] = [...iterateChildBoxes(outer)]

		assert.strictEqual(traf.truncated, 'throw')

		const iterator = iterateChildBoxes(traf)

		assert.strictEqual(iterator.next().done, false)
		assert.strictEqual(iterator.next().done, false)
		assert.throws(() => iterator.next(), BAD_ERROR)
	})

	it('should give every cursor the same fields with and without the option', function () {
		for (const config of [undefined, { truncated: 'throw' as const }]) {
			const cursor = createIsoBoxReadCursor(MOOF, config)
			const traf = seekIsoBox(cursor, ['moof', 'traf'])

			assert.ok(traf)
			assert.deepStrictEqual(Object.keys(traf), Object.keys(cursor))
		}
	})

	it('should step to the end of a complete list with nextIsoBox', function () {
		const traf = seekIsoBox(load('mss_moof_tfdt.mp4'), ['moof', 'traf'], { truncated: 'throw' })

		assert.ok(traf)

		let count = 0

		while (nextIsoBox(traf) !== null) {
			count++
		}

		assert.ok(count > 0)
		assert.strictEqual(traf.pos, traf.end)
	})

	it('should throw from readChildBoxes only if the count reaches the truncated box', function () {
		const traf = seekIsoBox(MOOF, ['moof', 'traf'], { truncated: 'throw' })

		assert.ok(traf)
		assert.strictEqual(readChildBoxes(traf, 2).length, 2)
		traf.pos = TRAF_START + 8
		assert.throws(() => readChildBoxes(traf, 3), BAD_ERROR)
	})

	it('should throw from readIsoBoxes for a truncated box in a container', function () {
		assert.throws(() => readIsoBoxes(MOOF, { truncated: 'throw' }), BAD_ERROR)
	})

	it('should throw for a partial box at the end of the data', function () {
		const data = reduceUint8Arrays([TFHD, TRUN.subarray(0, TRUN.length - 1)])

		assert.throws(
			() => readIsoBoxes(data, { truncated: 'throw' }),
			truncatedError(TFHD.length, `data ends at ${data.length}`),
		)
	})

	it('should throw for 1 to 7 bytes after the last box of a list', function () {
		const udta = boxBytes('udta', boxBytes('free'), [0, 4])

		assert.strictEqual(readIsoBoxes(udta).length, 1)
		assert.throws(
			() => readIsoBoxes(udta, { truncated: 'throw' }),
			truncatedError(16, 'data ends at 20'),
		)
	})

	it('should throw for a uuid box with no complete usertype', function () {
		const uuid = boxBytes('uuid', new Uint8Array(8))

		assert.throws(
			() => readIsoBoxes(uuid, { truncated: 'throw' }),
			truncatedError(0, 'size 16 is below the header size'),
		)
	})

	it('should throw for a box with an incomplete largesize', function () {
		const data = new Uint8Array([0, 0, 0, 1, 0x66, 0x72, 0x65, 0x65, 0, 0, 0, 0])

		assert.throws(
			() => readIsoBoxes(data, { truncated: 'throw' }),
			truncatedError(0, 'data ends at 12'),
		)
	})

	it('should throw for a largesize below the header size', function () {
		const data = new Uint8Array([0, 0, 0, 1, 0x66, 0x72, 0x65, 0x65, 0, 0, 0, 0, 0, 0, 0, 8])

		assert.throws(
			() => readIsoBoxes(data, { truncated: 'throw' }),
			truncatedError(0, 'size 8 is below the header size'),
		)
	})

	it('should not read the bytes after the last entry of entry_count', function () {
		const dref = boxBytes('dref', [0, 4], [1, 4], URL_BOX, BAD)

		assert.strictEqual(
			readIsoBoxes(dref, { ...createDefaultReaderConfig(), truncated: 'throw' }).length,
			1,
		)
	})

	it('should throw the truncated error before the entry_count error', function () {
		const dref = boxBytes('dref', [0, 4], [2, 4], URL_BOX, BAD)

		assert.throws(
			() => readIsoBoxes(dref, { ...createDefaultReaderConfig(), truncated: 'throw' }),
			truncatedError(16 + URL_BOX.length, 'size 4 is below the header size'),
		)
	})

	it('should read complete data with the option', function () {
		const data = load('mss_moof_tfdt.mp4')
		const cursor = createIsoBoxReadCursor(data, { truncated: 'throw' })

		assert.strictEqual(seekIsoBoxes(cursor, ['moof', 'traf', 'trun']).length, 1)
		assert.strictEqual(readIsoBoxes(data, { truncated: 'throw' }).length, 2)
		assert.strictEqual(
			readIsoBoxes(data, { ...createDefaultReaderConfig(), truncated: 'throw' }).length,
			2,
		)
		assert.strictEqual([...iterateChildBoxes(cursor)].length, 2)
	})

	it('should not treat a box with size 0 as truncated', function () {
		const last = boxBytes('mdat', [0xaa, 1])
		new DataView(last.buffer).setUint32(0, 0)

		assert.strictEqual(
			readIsoBoxes(reduceUint8Arrays([TFHD, last]), { truncated: 'throw' }).length,
			2,
		)
	})
})

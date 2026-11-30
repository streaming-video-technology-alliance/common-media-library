import { load } from './util/load.ts'
import { reduceUint8Arrays } from './util/reduceUint8Arrays.ts'
import { boxBytes } from './util/wideBoxes.ts'
import {
	assert,
	createIsoBoxReadCursor,
	describe,
	it,
	iterateChildBoxes,
	nextIsoBox,
	readIsoBoxes,
	seekIsoBox,
	seekIsoBoxes,
} from './util/box.ts'

const TFHD = boxBytes('tfhd', [0, 4], [1, 4])
const TRUN = boxBytes('trun', [0, 4], [0, 4])
// A box with a size below its header size
const BAD = new Uint8Array([0, 0, 0, 4, 0x66, 0x72, 0x65, 0x65])
const TRAF = boxBytes('traf', TFHD, TRUN, BAD, TRUN)
const MOOF = boxBytes('moof', TRAF)
const TRAF_START = 8
const BAD_START = TRAF_START + 8 + TFHD.length + TRUN.length

const TRUNCATED = /Truncated box at position/

describe('truncated', function () {
	it('should stop before a truncated box by default', function () {
		assert.strictEqual(seekIsoBoxes(MOOF, ['moof', 'traf', 'trun']).length, 1)
	})

	it('should throw from seekIsoBoxes with the option', function () {
		assert.throws(
			() => seekIsoBoxes(MOOF, ['moof', 'traf', 'trun'], { truncated: 'throw' }),
			(error: unknown) =>
				error instanceof RangeError &&
				error.message === `Truncated box at position ${BAD_START}: the list ends at ${MOOF.length}`,
		)
	})

	it('should throw from seekIsoBox for a box after the truncated box', function () {
		const cursor = createIsoBoxReadCursor(MOOF, { truncated: 'throw' })

		assert.ok(seekIsoBox(cursor, ['moof', 'traf', 'tfhd']))
		assert.throws(() => seekIsoBox(cursor, ['moof', 'traf', 'tfdt']), TRUNCATED)
	})

	it('should give the option to each cursor of a walk', function () {
		const traf = seekIsoBox(MOOF, ['moof', 'traf'], { truncated: 'throw' })

		assert.ok(traf)
		assert.strictEqual(traf.truncated, 'throw')
		assert.throws(() => [...iterateChildBoxes(traf)], TRUNCATED)
	})

	it('should throw from nextIsoBox and keep the position', function () {
		const traf = seekIsoBox(MOOF, ['moof', 'traf'], { truncated: 'throw' })

		assert.ok(traf)
		nextIsoBox(traf)
		nextIsoBox(traf)
		assert.throws(() => nextIsoBox(traf), TRUNCATED)
		assert.strictEqual(traf.pos, BAD_START)
	})

	it('should throw from readIsoBoxes', function () {
		assert.throws(() => readIsoBoxes(MOOF, { truncated: 'throw' }), TRUNCATED)
	})

	it('should throw for a partial box at the end of the data', function () {
		const data = reduceUint8Arrays([TFHD, TRUN.subarray(0, TRUN.length - 1)])

		assert.throws(() => readIsoBoxes(data, { truncated: 'throw' }), TRUNCATED)
	})

	it('should read complete data with the option', function () {
		const data = load('mss_moof_tfdt.mp4')
		const cursor = createIsoBoxReadCursor(data, { truncated: 'throw' })

		assert.strictEqual(seekIsoBoxes(cursor, ['moof', 'traf', 'trun']).length, 1)
		assert.strictEqual(readIsoBoxes(data, { truncated: 'throw' }).length, 2)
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

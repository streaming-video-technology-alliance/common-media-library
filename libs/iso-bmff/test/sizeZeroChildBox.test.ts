import { reduceUint8Arrays } from './util/reduceUint8Arrays.ts'
import { boxBytes } from './util/wideBoxes.ts'
import {
	assert,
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

type Truncated = 'stop' | 'throw'

const FREE = boxBytes('free')
// The header of an mdat box with a size of 0, then 8 bytes
const MDAT_ZERO = boxBytes('mdat', [0, 8])
new DataView(MDAT_ZERO.buffer).setUint32(0, 0)

// The bytes after the free box of a moov box. Each list starts at byte 16.
const TAILS: [name: string, tail: Uint8Array][] = [
	['8 zero bytes', new Uint8Array(8)],
	['16 zero bytes', new Uint8Array(16)],
	['an mdat box with a size of 0', MDAT_ZERO],
]
const TAIL_START = 16
const SIZE_ZERO_ERROR = {
	name: 'RangeError',
	message: `Truncated box at ${TAIL_START}: size 0 is below the header size`,
}

function moovCursor(data: Uint8Array, truncated: Truncated) {
	const moov = seekIsoBox(data, ['moov'], { truncated })

	assert.ok(moov)

	return moov
}

// Returns the number of child boxes of the first box of readIsoBoxes
function countParsed(data: Uint8Array, truncated: Truncated): number {
	const [moov] = readIsoBoxes(data, { truncated })

	return (moov as { boxes?: unknown[] }).boxes?.length ?? 0
}

function countNext(data: Uint8Array, truncated: Truncated): number {
	const moov = moovCursor(data, truncated)
	let count = 0

	while (nextIsoBox(moov) !== null) {
		count++
	}

	return count
}

// Each function returns the number of child boxes that it reads from the moov box
const READERS: [name: string, count: (data: Uint8Array, truncated: Truncated) => number][] = [
	['readIsoBoxes', countParsed],
	['readChildBoxes', (data, truncated) => readChildBoxes(moovCursor(data, truncated)).length],
	[
		'iterateChildBoxes',
		(data, truncated) => [...iterateChildBoxes(moovCursor(data, truncated))].length,
	],
	['nextIsoBox', countNext],
	['seekIsoBoxes', (data, truncated) => seekIsoBoxes(data, ['moov', 'free'], { truncated }).length],
	[
		'seekIsoBox',
		// The search for a missing type reads the complete list
		(data, truncated) => (seekIsoBox(data, ['moov', 'trak'], { truncated }) ? 2 : 1),
	],
]

describe('a box with a size of 0 in a child list', function () {
	for (const [tailName, tail] of TAILS) {
		const moov = boxBytes('moov', FREE, tail)
		const inputs: [name: string, data: Uint8Array][] = [
			['the last box of the data', moov],
			['a box before another box', reduceUint8Arrays([moov, boxBytes('mdat', [0, 4])])],
		]

		for (const [inputName, data] of inputs) {
			for (const [readerName, count] of READERS) {
				it(`should stop ${readerName} before ${tailName} in ${inputName}`, function () {
					assert.strictEqual(count(data, 'stop'), 1)
				})

				it(`should throw from ${readerName} for ${tailName} in ${inputName}`, function () {
					assert.throws(() => count(data, 'throw'), SIZE_ZERO_ERROR)
				})
			}
		}
	}

	it('should keep the cause of 4 zero bytes after the last child box', function () {
		const data = boxBytes('moov', FREE, [0, 4])

		assert.strictEqual(countParsed(data, 'stop'), 1)
		assert.throws(() => readIsoBoxes(data, { truncated: 'throw' }), {
			name: 'RangeError',
			message: `Truncated box at ${TAIL_START}: data ends at 20`,
		})
	})

	it('should read a box with a size of 0 in a top-level list', function () {
		const data = reduceUint8Arrays([boxBytes('moov', FREE), MDAT_ZERO])
		const boxes = readIsoBoxes(data, { truncated: 'throw' })
		const cursor = createIsoBoxReadCursor(data, { truncated: 'throw' })

		assert.deepStrictEqual(
			boxes.map(box => box.type),
			['moov', 'mdat'],
		)
		assert.strictEqual(nextIsoBox(cursor), 'moov')
		assert.strictEqual(nextIsoBox(cursor), 'mdat')
		assert.strictEqual(cursor.pos, data.length)
		assert.strictEqual(seekIsoBoxes(data, ['mdat'], { truncated: 'throw' }).length, 1)
		assert.deepStrictEqual(
			[...iterateChildBoxes(createIsoBoxReadCursor(data, { truncated: 'throw' }))].map(
				([type]) => type,
			),
			['moov', 'mdat'],
		)
	})

	it('should not find a child box with a size of 0', function () {
		const moov = boxBytes('moov', FREE, MDAT_ZERO)

		for (const data of [moov, reduceUint8Arrays([moov, boxBytes('mdat', [0, 4])])]) {
			assert.strictEqual(seekIsoBox(data, ['moov', 'mdat']), null)
			assert.deepStrictEqual(seekIsoBoxes(data, ['moov', 'mdat']), [])
			assert.throws(
				() => seekIsoBox(data, ['moov', 'mdat'], { truncated: 'throw' }),
				SIZE_ZERO_ERROR,
			)
			assert.throws(
				() => seekIsoBoxes(data, ['moov', 'mdat'], { truncated: 'throw' }),
				SIZE_ZERO_ERROR,
			)
		}
	})

	it('should keep the depth of a cursor after an error in a child box', function () {
		const moov = boxBytes('moov', boxBytes('trak', FREE, new Uint8Array(8)))
		const data = reduceUint8Arrays([moov, MDAT_ZERO])
		const cursor = createIsoBoxReadCursor(data, { truncated: 'throw' })

		assert.throws(() => readChildBoxes(cursor), { name: 'RangeError' })
		assert.strictEqual(cursor.pos, 0)

		cursor.pos = moov.length

		assert.strictEqual(nextIsoBox(cursor), 'mdat')
	})

	it('should keep the depth in a cursor of seekIsoBox', function () {
		const data = boxBytes('moov', boxBytes('trak', FREE, new Uint8Array(8)))
		const moov = seekIsoBox(data, ['moov'], { truncated: 'throw' })

		assert.ok(moov)

		const trak = seekIsoBox(moov, ['trak'])
		const same = seekIsoBox(moov, [])

		assert.ok(trak)
		assert.ok(same)
		assert.throws(() => readChildBoxes(trak), { name: 'RangeError' })
		assert.throws(() => readChildBoxes(same), { name: 'RangeError' })
		assert.throws(() => seekIsoBoxes(moov, ['trak', 'free']), { name: 'RangeError' })
	})

	it('should keep the depth in a cursor of iterateChildBoxes and seekIsoBoxes', function () {
		const data = boxBytes('moov', FREE, new Uint8Array(8))
		const top = createIsoBoxReadCursor(data, { truncated: 'throw' })
		const [[, moov]] = [...iterateChildBoxes(top)]
		const [found] = seekIsoBoxes(top, ['moov'])

		assert.throws(() => readChildBoxes(moov), SIZE_ZERO_ERROR)
		assert.throws(() => [...iterateChildBoxes(found)], SIZE_ZERO_ERROR)
	})

	it('should read the list of a new cursor as a top-level list', function () {
		const body = reduceUint8Arrays([FREE, new Uint8Array(8)])
		const cursor = createIsoBoxReadCursor(body, { truncated: 'throw' })

		assert.strictEqual(readChildBoxes(cursor).length, 2)
	})
})

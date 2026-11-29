import { boxBytes, type BoxField } from './util/wideBoxes.ts'
import {
	assert,
	createIsoBoxReadCursor,
	describe,
	it,
	iterateChildBoxes,
	nextIsoBox,
	readInt64AsBigInt,
	readTfdt,
	readTfhd,
	readTrun,
	readTrunTotals,
	seekIsoBox,
	type IsoBoxReadCursor,
	type IsoInt64,
} from './util/box.ts'

const TFHD = boxBytes('tfhd', [0, 1], [0x020000, 3], [1, 4])
const TFDT = boxBytes('tfdt', [1, 1], [0, 3], [90000, 8])
const TRUN = boxBytes('trun', [0, 1], [0x100, 3], [1, 4], [3000, 4])
const EXTRA = new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd])

// The fields of a tfhd box for each flag, in the order of the bytes.
const TFHD_FIELDS: [flag: number, field: BoxField][] = [
	[0x01, [64, 8]],
	[0x02, [1, 4]],
	[0x08, [3000, 4]],
	[0x10, [1200, 4]],
	[0x20, [0x01010000, 4]],
]

// The fields of one sample record of a trun box for each flag, in the order of the bytes.
const TRUN_SAMPLE_FIELDS: [flag: number, field: BoxField][] = [
	[0x100, [3000, 4]],
	[0x200, [1200, 4]],
	[0x400, [0x01010000, 4]],
	[0x800, [6000, 4]],
]

function cursorOf(bytes: Uint8Array): IsoBoxReadCursor {
	const cursor = seekIsoBox(bytes, [String.fromCharCode(...bytes.subarray(4, 8))])

	assert.ok(cursor)

	return cursor
}

function trunBytes(flags: number, sampleCount: number, ...extra: BoxField[]): Uint8Array {
	const fields: BoxField[] = [
		[0, 1],
		[flags, 3],
		[sampleCount, 4],
	]

	if (flags & 0x1) {
		fields.push([64, 4])
	}

	if (flags & 0x4) {
		fields.push([0x02000000, 4])
	}

	for (let i = 0; i < sampleCount; i++) {
		for (const [flag, field] of TRUN_SAMPLE_FIELDS) {
			if (flags & flag) {
				fields.push(field)
			}
		}
	}

	return boxBytes('trun', ...fields, ...extra)
}

// The size field is the size of the box. The test fails for a size of 0 and for a largesize field.
function hasSize32(box: IsoBoxReadCursor<IsoInt64>): boolean {
	return box.view.getUint32(box.start) === box.end - box.start
}

describe('exact layout', function () {
	it('should check the exact layout of the boxes of a traf box', function () {
		const data = boxBytes('moof', boxBytes('traf', TFHD, TFDT, TRUN))

		// #region example
		const traf = seekIsoBox(data, ['moof', 'traf'])

		assert.ok(traf)

		let valid = true
		let end = traf.pos

		for (const [type, child] of iterateChildBoxes(traf)) {
			end = child.end

			// The size field is the size of the box. The test fails for a size of 0 and for a largesize field.
			if (child.view.getUint32(child.start) !== child.end - child.start) {
				valid = false
			}

			if (type === 'tfhd') {
				const tfhd = readTfhd(child)

				// The position test fails for a box with bytes after its last field.
				valid = valid && tfhd.version === 0 && child.pos === child.end
			} else if (type === 'tfdt') {
				const tfdt = readTfdt(child)

				valid = valid && tfdt.version <= 1 && tfdt.flags === 0 && child.pos === child.end
			}
		}

		// The test fails for a truncated box and for bytes after the last box.
		valid = valid && end === traf.end
		// #endregion example

		assert.strictEqual(valid, true)
	})

	describe('the position after a reader', function () {
		it('should be the end of a tfhd box for each combination of the flags', function () {
			for (let bits = 0; bits < 1 << TFHD_FIELDS.length; bits++) {
				const selected = TFHD_FIELDS.filter((_, i) => bits & (1 << i))
				const flags = selected.reduce((sum, [flag]) => sum | flag, 0x020000)
				const fields = selected.map(([, field]) => field)
				const exact = cursorOf(boxBytes('tfhd', [0, 1], [flags, 3], [1, 4], ...fields))
				const longer = cursorOf(boxBytes('tfhd', [0, 1], [flags, 3], [1, 4], ...fields, EXTRA))

				readTfhd(exact)
				readTfhd(longer)

				assert.strictEqual(exact.pos, exact.end, `flags 0x${flags.toString(16)}`)
				assert.strictEqual(longer.pos, longer.end - EXTRA.length, `flags 0x${flags.toString(16)}`)
			}
		})

		it('should be the end of a tfhd box with the int64 option', function () {
			const bytes = boxBytes('tfhd', [0, 1], [0x01, 3], [1, 4], [64, 8])
			const cursor = seekIsoBox(bytes, ['tfhd'], { int64: readInt64AsBigInt })

			assert.ok(cursor)
			assert.strictEqual(readTfhd(cursor).baseDataOffset, BigInt(64))
			assert.strictEqual(cursor.pos, cursor.end)
		})

		it('should be the end of a tfdt box of version 0 and of version 1', function () {
			const version0 = cursorOf(boxBytes('tfdt', [0, 1], [0, 3], [90000, 4]))
			const version1 = cursorOf(TFDT)
			const bigint = seekIsoBox(TFDT, ['tfdt'], { int64: readInt64AsBigInt })

			assert.ok(bigint)
			readTfdt(version0)
			readTfdt(version1)
			readTfdt(bigint)

			assert.strictEqual(version0.pos, version0.end)
			assert.strictEqual(version1.pos, version1.end)
			assert.strictEqual(bigint.pos, bigint.end)
		})

		it('should be before the end of a tfdt box with bytes after the time', function () {
			const version0 = cursorOf(boxBytes('tfdt', [0, 1], [0, 3], [90000, 4], EXTRA))
			const version1 = cursorOf(boxBytes('tfdt', [1, 1], [0, 3], [90000, 8], EXTRA))

			readTfdt(version0)
			readTfdt(version1)

			assert.strictEqual(version0.pos, version0.end - EXTRA.length)
			assert.strictEqual(version1.pos, version1.end - EXTRA.length)
		})

		it('should be 4 bytes after the flags of a tfdt box of a version above 1', function () {
			// The reader reads every version other than 1 as a field of 4 bytes.
			const cursor = cursorOf(boxBytes('tfdt', [2, 1], [0, 3], [90000, 8]))
			const tfdt = readTfdt(cursor)

			assert.strictEqual(tfdt.version, 2)
			assert.strictEqual(cursor.pos, cursor.end - 4)
		})

		it('should be the end of a trun box for each combination of the flags', function () {
			// Bits 0 and 1 select data_offset and first_sample_flags. Bits 2 to 5 select the sample fields.
			for (let bits = 0; bits < 64; bits++) {
				const flags =
					(bits & 1 ? 0x1 : 0) |
					(bits & 2 ? 0x4 : 0) |
					TRUN_SAMPLE_FIELDS.reduce((sum, [flag], i) => sum | (bits & (4 << i) ? flag : 0), 0)

				for (const sampleCount of [0, 1, 3]) {
					const name = `flags 0x${flags.toString(16)}, ${sampleCount} samples`
					const exact = cursorOf(trunBytes(flags, sampleCount))
					const longer = cursorOf(trunBytes(flags, sampleCount, EXTRA))
					const totals = cursorOf(trunBytes(flags, sampleCount))
					const longerTotals = cursorOf(trunBytes(flags, sampleCount, EXTRA))

					readTrun(exact)
					readTrun(longer)
					readTrunTotals(totals)
					readTrunTotals(longerTotals)

					assert.strictEqual(exact.pos, exact.end, name)
					assert.strictEqual(longer.pos, longer.end - EXTRA.length, name)
					assert.strictEqual(totals.pos, totals.end, name)
					assert.strictEqual(longerTotals.pos, longerTotals.end - EXTRA.length, name)
				}
			}
		})

		it('should be the same for readTrun and readTrunTotals with a signed offset', function () {
			const bytes = boxBytes('trun', [1, 1], [0x800, 3], [2, 4], [-3000, 4], [6000, 4], EXTRA)
			const trun = cursorOf(bytes)
			const totals = cursorOf(bytes)

			readTrun(trun)
			readTrunTotals(totals)

			assert.strictEqual(trun.pos, trun.end - EXTRA.length)
			assert.strictEqual(totals.pos, trun.pos)
		})
	})

	describe('the end of a list of boxes', function () {
		it('should be the end of the parent for a list with no other bytes', function () {
			const traf = cursorOf(boxBytes('traf', TFHD, TFDT, TRUN))
			let end = traf.pos

			for (const [, child] of iterateChildBoxes(traf)) {
				end = child.end
			}

			while (nextIsoBox(traf)) {
				// Step over each box.
			}

			assert.strictEqual(end, traf.end)
			assert.strictEqual(traf.pos, traf.end)
		})

		it('should be the first position of the parent for a parent with no boxes', function () {
			const traf = cursorOf(boxBytes('traf'))

			assert.deepStrictEqual([...iterateChildBoxes(traf)], [])
			assert.strictEqual(nextIsoBox(traf), null)
			assert.strictEqual(traf.pos, traf.end)
		})

		it('should be before the end of the parent for bytes after the last box', function () {
			const traf = cursorOf(boxBytes('traf', TFHD, TFDT, new Uint8Array([1, 2, 3])))
			let end = traf.pos

			for (const [, child] of iterateChildBoxes(traf)) {
				end = child.end
			}

			while (nextIsoBox(traf)) {
				// Step over each box.
			}

			assert.strictEqual(end, traf.end - 3)
			assert.strictEqual(traf.pos, traf.end - 3)
		})

		it('should be the first byte of a box with a size above the parent', function () {
			const bytes = boxBytes('traf', TFHD, TFDT)
			const view = new DataView(bytes.buffer)

			view.setUint32(8 + TFHD.length, TFDT.length + 1)

			const traf = cursorOf(bytes)
			let end = traf.pos

			for (const [, child] of iterateChildBoxes(traf)) {
				end = child.end
			}

			while (nextIsoBox(traf)) {
				// Step over each box.
			}

			assert.strictEqual(end, 8 + TFHD.length)
			assert.strictEqual(traf.pos, 8 + TFHD.length)
		})

		it('should be the first byte of a uuid box with no room for usertype', function () {
			const traf = cursorOf(boxBytes('traf', TFHD, boxBytes('uuid', EXTRA)))
			let end = traf.pos

			for (const [, child] of iterateChildBoxes(traf)) {
				end = child.end
			}

			assert.strictEqual(end, 8 + TFHD.length)
		})
	})

	describe('the size field of a box header', function () {
		it('should be the size of a box with the 32-bit size', function () {
			const [[, tfhd]] = iterateChildBoxes(createIsoBoxReadCursor(TFHD))

			assert.strictEqual(hasSize32(tfhd), true)
		})

		it('should differ from the size of a box with a size of 0', function () {
			const bytes = boxBytes('traf', TFHD, TFDT)
			const view = new DataView(bytes.buffer)

			view.setUint32(8 + TFHD.length, 0)

			const boxes = [...iterateChildBoxes(cursorOf(bytes))]

			assert.deepStrictEqual(
				boxes.map(([type]) => type),
				['tfhd', 'tfdt'],
			)
			assert.strictEqual(boxes[1][1].end, bytes.length)
			assert.strictEqual(hasSize32(boxes[0][1]), true)
			assert.strictEqual(hasSize32(boxes[1][1]), false)
		})

		it('should differ from the size of a box with a largesize field', function () {
			// size 1, the type, and a largesize of 28: a header of 16 bytes and the 12 bytes of a tfdt body of version 1.
			const tfdt = new Uint8Array(28)
			const view = new DataView(tfdt.buffer)

			view.setUint32(0, 1)
			tfdt.set(TFDT.subarray(4, 8), 4)
			view.setUint32(12, 28)
			tfdt.set(TFDT.subarray(8), 16)

			const [[type, box]] = iterateChildBoxes(createIsoBoxReadCursor(tfdt))

			assert.strictEqual(type, 'tfdt')
			assert.strictEqual(box.pos, 16)
			assert.strictEqual(box.end, 28)
			assert.strictEqual(hasSize32(box), false)
			assert.strictEqual(readTfdt(box).baseMediaDecodeTime, 90000)
			assert.strictEqual(box.pos, box.end)
		})
	})
})

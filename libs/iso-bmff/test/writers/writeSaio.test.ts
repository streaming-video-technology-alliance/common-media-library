import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	it,
	readInt64AsBigInt,
	readIsoBoxes,
	writeIsoBox,
	writeIsoBoxes,
	writeSaio,
	type SampleAuxiliaryInformationOffsetsBox,
} from '../util/box.ts'
import { boxBytes } from '../util/wideBoxes.ts'
import { writeWith } from '../util/writeWith.ts'

const CENC = new Uint8Array([0x63, 0x65, 0x6e, 0x63])
const BOX: SampleAuxiliaryInformationOffsetsBox = {
	type: 'saio',
	version: 0,
	flags: 0,
	offset: [0],
}

describe('writeSaio', function () {
	it('should write a 32-bit offset of a version 0 box', function () {
		// #region example
		const bytes = writeIsoBox(
			{ type: 'saio', version: 0, flags: 0, offset: [424] },
			{ writers: { saio: writeSaio } },
		)

		assert.deepStrictEqual(
			bytes,
			new Uint8Array([
				0, 0, 0, 20, 0x73, 0x61, 0x69, 0x6f, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0x01, 0xa8,
			]),
		)
		// #endregion example
	})

	it('should write the source bytes of a box from a read', function () {
		for (const bytes of [
			boxBytes('saio', [0, 1], [0, 3], [2, 4], [64, 4], [0xffffffff, 4]),
			boxBytes('saio', [1, 1], [0, 3], [1, 4], [2 ** 33, 8]),
			boxBytes('saio', [1, 1], [1, 3], CENC, [7, 4], [1, 4], [1, 8]),
			boxBytes('saio', [0, 1], [0, 3], [0, 4]),
			// A flag other than 0x000001 adds no fields.
			boxBytes('saio', [0, 1], [2, 3], [1, 4], [64, 4]),
		]) {
			assert.deepStrictEqual(
				writeIsoBoxes(
					readIsoBoxes(bytes, createDefaultReaderConfig()),
					createDefaultWriterConfig(),
				),
				bytes,
			)
		}
	})

	it('should write a bigint offset', function () {
		const bytes = boxBytes('saio', [1, 1], [0, 3], [1, 4], [BigInt('1152921504606846977'), 8])
		const boxes = readIsoBoxes(bytes, createDefaultReaderConfig({ int64: readInt64AsBigInt }))

		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), bytes)
	})

	it('should not write the type of a box with no flag 0x000001', function () {
		assert.deepStrictEqual(
			writeWith(writeSaio, { ...BOX, auxInfoType: 'cenc', auxInfoTypeParameter: 7 }),
			writeWith(writeSaio, BOX),
		)
	})

	it('should throw a RangeError for a box with flag 0x000001 and a missing field', function () {
		assert.throws(() => writeWith(writeSaio, { ...BOX, flags: 1 }), RangeError)
		assert.throws(() => writeWith(writeSaio, { ...BOX, flags: 1, auxInfoType: 'cenc' }), RangeError)
		assert.throws(
			() => writeWith(writeSaio, { ...BOX, flags: 1, auxInfoTypeParameter: 0 }),
			RangeError,
		)
	})

	it('should throw a RangeError for an offset that does not fit the version', function () {
		for (const offset of [2 ** 32, -1, 1.5]) {
			assert.throws(() => writeWith(writeSaio, { ...BOX, offset: [offset] }), RangeError)
		}
	})
})

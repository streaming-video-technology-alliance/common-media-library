import {
	assert,
	createDefaultReaderConfig,
	describe,
	isIsoBoxType,
	it,
	readInt64AsBigInt,
	readIsoBoxes,
	readSaio,
	type IsoBoxMap,
	type SampleAuxiliaryInformationOffsetsBox,
} from '../util/box.ts'
import { expectType, type Equal } from '../util/expectType.ts'
import { boxBytes } from '../util/wideBoxes.ts'

const CENC = new Uint8Array([0x63, 0x65, 0x6e, 0x63])

describe('readSaio', function () {
	it('should read a 32-bit offset of a version 0 box', function () {
		// #region example
		// A saio box of version 0 with one offset, 0x01a8.
		const bytes = new Uint8Array([
			0, 0, 0, 20, 0x73, 0x61, 0x69, 0x6f, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0x01, 0xa8,
		])
		const [box] = readIsoBoxes(bytes, { readers: { saio: readSaio } })

		assert.ok(isIsoBoxType('saio', box))
		assert.deepStrictEqual(box.offset, [424])
		// #endregion example
	})

	it('should read a box with no type and several offsets', function () {
		const bytes = boxBytes('saio', [0, 1], [0, 3], [2, 4], [64, 4], [0xffffffff, 4])
		const [box] = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.deepStrictEqual(box, {
			type: 'saio',
			version: 0,
			flags: 0,
			auxInfoType: undefined,
			auxInfoTypeParameter: undefined,
			offset: [64, 0xffffffff],
		})
	})

	it('should read the type and the 64-bit offsets of a version 1 box', function () {
		const bytes = boxBytes('saio', [1, 1], [1, 3], CENC, [7, 4], [2, 4], [1, 8], [2 ** 33, 8])
		const [box] = readIsoBoxes(bytes, { readers: { saio: readSaio } })

		assert.deepStrictEqual(box, {
			type: 'saio',
			version: 1,
			flags: 1,
			auxInfoType: 'cenc',
			auxInfoTypeParameter: 7,
			offset: [1, 2 ** 33],
		})
	})

	it('should read a box with no offset', function () {
		const bytes = boxBytes('saio', [0, 1], [0, 3], [0, 4])
		const [box] = readIsoBoxes(bytes, { readers: { saio: readSaio } })

		assert.ok(isIsoBoxType('saio', box))
		assert.deepStrictEqual(box.offset, [])
	})

	it('should have bigint offsets with the int64 option', function () {
		const bytes = boxBytes('saio', [0, 1], [0, 3], [1, 4], [64, 4])
		const [box] = readIsoBoxes(bytes, createDefaultReaderConfig({ int64: readInt64AsBigInt }))

		assert.ok(isIsoBoxType('saio', box))
		expectType<Equal<typeof box.offset, bigint[]>>(true)
		assert.deepStrictEqual(box.offset, [BigInt(64)])
	})

	it('should have the saio key in IsoBoxMap', function () {
		expectType<Equal<IsoBoxMap['saio'], SampleAuxiliaryInformationOffsetsBox>>(true)
	})

	it('should throw a RangeError for a count above the data of the box', function () {
		const bytes = boxBytes('saio', [0, 1], [0, 3], [0xffffffff, 4], [1, 4])

		assert.throws(() => readIsoBoxes(bytes, { readers: { saio: readSaio } }), RangeError)
	})
})

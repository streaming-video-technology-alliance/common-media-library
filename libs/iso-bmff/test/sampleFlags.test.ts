import {
	assert,
	decodeSampleFlags,
	describe,
	encodeSampleFlags,
	it,
	type SampleFlags,
} from './util/box.ts'

// ISO/IEC 14496-12:2026 - 8.8.3.1. Each row has a field, its largest value, and that value at the bits of the field.
const FIELDS: [keyof SampleFlags, number, number][] = [
	['isLeading', 3, 0x0c000000],
	['sampleDependsOn', 3, 0x03000000],
	['sampleIsDependedOn', 3, 0x00c00000],
	['sampleHasRedundancy', 3, 0x00300000],
	['samplePaddingValue', 7, 0x000e0000],
	['sampleIsNonSyncSample', 1, 0x00010000],
	['sampleDegradationPriority', 0xffff, 0x0000ffff],
]

describe('decodeSampleFlags and encodeSampleFlags', function () {
	it('should encode and decode the flags of a sample that is not a sync sample', function () {
		// #region example
		// A sample that depends on other samples and is not a sync sample.
		const flags = encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 })

		assert.strictEqual(flags, 0x01010000)
		assert.deepStrictEqual(decodeSampleFlags(flags), {
			isLeading: 0,
			sampleDependsOn: 1,
			sampleIsDependedOn: 0,
			sampleHasRedundancy: 0,
			samplePaddingValue: 0,
			sampleIsNonSyncSample: 1,
			sampleDegradationPriority: 0,
		})
		// #endregion example
	})

	it('should encode a field with the value undefined as 0', function () {
		assert.strictEqual(
			encodeSampleFlags({ sampleDependsOn: undefined, sampleIsNonSyncSample: 1 }),
			0x00010000,
		)
	})

	it('should encode a field with the value null as 0', function () {
		assert.strictEqual(
			encodeSampleFlags({
				sampleDependsOn: null as unknown as undefined,
				sampleIsNonSyncSample: 1,
			}),
			0x00010000,
		)
	})

	it('should place each field at its bits', function () {
		for (const [field, max, bits] of FIELDS) {
			assert.strictEqual(encodeSampleFlags({ [field]: max }), bits, field)
		}
	})

	it('should read each field from its bits', function () {
		const none: SampleFlags = {
			isLeading: 0,
			sampleDependsOn: 0,
			sampleIsDependedOn: 0,
			sampleHasRedundancy: 0,
			samplePaddingValue: 0,
			sampleIsNonSyncSample: 0,
			sampleDegradationPriority: 0,
		}

		for (const [field, max, bits] of FIELDS) {
			assert.deepStrictEqual(decodeSampleFlags(bits), { ...none, [field]: max }, field)
		}
	})

	it('should return the source fields after an encode and a decode', function () {
		const fields = {
			isLeading: 2,
			sampleDependsOn: 1,
			sampleIsDependedOn: 3,
			sampleHasRedundancy: 2,
			samplePaddingValue: 5,
			sampleIsNonSyncSample: 1,
			sampleDegradationPriority: 0x1234,
		}

		assert.deepStrictEqual(decodeSampleFlags(encodeSampleFlags(fields)), fields)
	})

	it('should not return the 4 reserved bits', function () {
		assert.deepStrictEqual(decodeSampleFlags(0xf0000000), decodeSampleFlags(0))
		assert.strictEqual(encodeSampleFlags(decodeSampleFlags(0xffffffff)), 0x0fffffff)
	})

	it('should decode the low 32 bits of a number that is not an unsigned 32-bit integer', function () {
		assert.deepStrictEqual(decodeSampleFlags(-1), decodeSampleFlags(0xffffffff))
		assert.deepStrictEqual(decodeSampleFlags(0x102000000), decodeSampleFlags(0x02000000))
		assert.deepStrictEqual(decodeSampleFlags(1.9), decodeSampleFlags(1))
		assert.deepStrictEqual(decodeSampleFlags(NaN), decodeSampleFlags(0))
	})

	it('should throw a RangeError for a field that is not an integer of its range', function () {
		for (const [field, max] of FIELDS) {
			for (const value of [max + 1, -1, 1.5, NaN]) {
				assert.throws(
					() => encodeSampleFlags({ [field]: value }),
					new RangeError(`${field} must be an integer from 0 to ${max}, received ${value}`),
				)
			}
		}
	})
})

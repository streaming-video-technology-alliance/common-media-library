import { assert, decodeSampleFlags, describe, encodeSampleFlags, it } from './util/box.ts'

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

	it('should decode the flags of a sync sample', function () {
		const flags = decodeSampleFlags(0x02000000)

		assert.strictEqual(flags.sampleDependsOn, 2)
		assert.strictEqual(flags.sampleIsNonSyncSample, 0)
	})

	it('should encode no field as 0', function () {
		assert.strictEqual(encodeSampleFlags({}), 0)
	})

	it('should place each field at its bits', function () {
		assert.strictEqual(encodeSampleFlags({ isLeading: 3 }), 0x0c000000)
		assert.strictEqual(encodeSampleFlags({ sampleDependsOn: 3 }), 0x03000000)
		assert.strictEqual(encodeSampleFlags({ sampleIsDependedOn: 3 }), 0x00c00000)
		assert.strictEqual(encodeSampleFlags({ sampleHasRedundancy: 3 }), 0x00300000)
		assert.strictEqual(encodeSampleFlags({ samplePaddingValue: 7 }), 0x000e0000)
		assert.strictEqual(encodeSampleFlags({ sampleIsNonSyncSample: 1 }), 0x00010000)
		assert.strictEqual(encodeSampleFlags({ sampleDegradationPriority: 0xffff }), 0x0000ffff)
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

	it('should throw a RangeError for a field outside its range', function () {
		assert.throws(
			() => encodeSampleFlags({ isLeading: 4 }),
			new RangeError('isLeading must be an integer from 0 to 3, received 4'),
		)
		assert.throws(() => encodeSampleFlags({ sampleIsNonSyncSample: 2 }), RangeError)
		assert.throws(() => encodeSampleFlags({ sampleDegradationPriority: 0x10000 }), RangeError)
		assert.throws(() => encodeSampleFlags({ samplePaddingValue: -1 }), RangeError)
		assert.throws(() => encodeSampleFlags({ sampleDependsOn: 1.5 }), RangeError)
	})
})

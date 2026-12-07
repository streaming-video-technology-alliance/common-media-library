import { expectType, type Equal } from '../util/expectType.ts'
import { assert, describe, findBox, isIsoBoxType, it, readIsoBoxes, readTrun } from '../util/box.ts'
import { trunBox } from '../util/versionBoxes.ts'
import { boxBytes, type BoxField } from '../util/wideBoxes.ts'

describe('readTrun', function () {
	it('should correctly parse the box from sample data', function () {
		const box = findBox('mss_moof_tfdt.mp4', 'trun', { readers: { trun: readTrun } })

		assert.ok(box.samples)
		assert.strictEqual(box.samples.length, 93)
		assert.strictEqual(box.sampleCount, undefined)
		assert.strictEqual(box.dataOffset, 856)
		assert.strictEqual(box.firstSampleFlags, undefined)

		const sample = box.samples[0]
		assert.strictEqual(sample.sampleDuration, 213334)
		assert.strictEqual(sample.sampleSize, 247)
		assert.strictEqual(sample.sampleFlags, undefined)
		assert.strictEqual(sample.sampleCompositionTimeOffset, undefined)
	})

	it('should give every sample the four keys in the same order', function () {
		const box = findBox('mss_moof_tfdt.mp4', 'trun', { readers: { trun: readTrun } })

		assert.ok(box.samples)

		for (const sample of box.samples) {
			assert.deepStrictEqual(Object.keys(sample), [
				'sampleDuration',
				'sampleSize',
				'sampleFlags',
				'sampleCompositionTimeOffset',
			])
		}
	})
})

describe('readTrun sample_count', function () {
	it('should throw a RangeError before it creates the samples when the records pass the end of the box', function () {
		// Flags 0x300: duration and size, 8 bytes for each sample. The box has one record and a count of 3.
		const bytes = boxBytes('trun', [0, 1], [0x300, 3], [3, 4], [100, 4], [200, 4])

		assert.throws(() => readIsoBoxes(bytes, { readers: { trun: readTrun } }), {
			name: 'RangeError',
			message:
				'readTrun: sample_count must be at most 1 for the 8 bytes of sample records in the box, received 3',
		})
	})

	it('should state a count of 0xffffffff as 4294967295', function () {
		const bytes = boxBytes('trun', [0, 1], [0x100, 3], [0xffffffff, 4], [100, 4])

		assert.throws(
			() => readIsoBoxes(bytes, { readers: { trun: readTrun } }),
			/received 4294967295$/,
		)
	})

	it('should accept a count that fits and reject the next count', function () {
		// Flags 0xf05: data_offset, first_sample_flags, and four fields of 4 bytes for each sample.
		// The box has one record of 16 bytes and 4 more bytes.
		const fields: BoxField[] = [
			[7, 4],
			[9, 4],
			[100, 4],
			[200, 4],
			[300, 4],
			[400, 4],
			[0, 4],
		]
		const fits = boxBytes('trun', [0, 1], [0xf05, 3], [1, 4], ...fields)
		const passes = boxBytes('trun', [0, 1], [0xf05, 3], [2, 4], ...fields)
		const [box] = readIsoBoxes(fits, { readers: { trun: readTrun } })

		assert.ok(isIsoBoxType('trun', box))
		assert.strictEqual(box.sampleCount, undefined)
		assert.deepStrictEqual(box.samples, [
			{
				sampleDuration: 100,
				sampleSize: 200,
				sampleFlags: 300,
				sampleCompositionTimeOffset: 400,
			},
		])
		assert.throws(() => readIsoBoxes(passes, { readers: { trun: readTrun } }), {
			name: 'RangeError',
			message:
				'readTrun: sample_count must be at most 1 for the 20 bytes of sample records in the box, received 2',
		})
	})

	it('should return sampleCount and no samples for a box with no sample record fields', function () {
		// Flags 0x001: data_offset only. Each sample takes its values from the tfhd and trex defaults.
		const bytes = boxBytes('trun', [0, 1], [0x001, 3], [5, 4], [116, 4])
		const [box] = readIsoBoxes(bytes, { readers: { trun: readTrun } })

		assert.ok(isIsoBoxType('trun', box))
		assert.deepStrictEqual(Object.entries(box), [
			['type', 'trun'],
			['version', 0],
			['flags', 0x001],
			['dataOffset', 116],
			['firstSampleFlags', undefined],
			['sampleCount', 5],
			['samples', undefined],
		])
	})

	it('should read a 16-byte box with a count of 0xffffffff and no sample record fields', function () {
		const bytes = boxBytes('trun', [0, 1], [0, 3], [0xffffffff, 4])
		const [box] = readIsoBoxes(bytes, { readers: { trun: readTrun } })

		assert.ok(isIsoBoxType('trun', box))
		assert.strictEqual(box.sampleCount, 4294967295)
		assert.strictEqual(box.samples, undefined)
	})

	it('should give the count as a number with no other check', function () {
		const box = findBox('mss_moof_tfdt.mp4', 'trun', { readers: { trun: readTrun } })
		const { samples, sampleCount } = box
		const count = samples ? samples.length : sampleCount

		expectType<Equal<typeof count, number>>(true)
		assert.strictEqual(count, 93)
	})
})

describe('readTrun versions', function () {
	const offsets = [
		[0, 0xfffffffe],
		[1, -2],
		[2, -2],
	]

	for (const [version, offset] of offsets) {
		it(`should read the composition time offset of a version ${version} box`, function () {
			const [box] = readIsoBoxes(trunBox(version), { readers: { trun: readTrun } })

			assert.ok(isIsoBoxType('trun', box))
			assert.strictEqual(box.version, version)
			assert.ok(box.samples)
			assert.strictEqual(box.samples.length, 1)
			assert.strictEqual(box.samples[0].sampleCompositionTimeOffset, offset)
		})
	}
})

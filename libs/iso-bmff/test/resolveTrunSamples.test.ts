import { expectType, type Equal } from './util/expectType.ts'
import {
	assert,
	describe,
	findBox,
	it,
	readTfhd,
	readTrex,
	readTrun,
	resolveTrunSamples,
	type TrackExtendsBox,
	type TrackFragmentHeaderBox,
	type TrackRunBox,
} from './util/box.ts'

const TREX: TrackExtendsBox = {
	type: 'trex',
	version: 0,
	flags: 0,
	trackId: 1,
	defaultSampleDescriptionIndex: 1,
	defaultSampleDuration: 1000,
	defaultSampleSize: 2000,
	defaultSampleFlags: 0x01010000,
}

const TFHD: TrackFragmentHeaderBox = {
	type: 'tfhd',
	version: 0,
	flags: 0x28,
	trackId: 1,
	baseDataOffset: undefined,
	sampleDescriptionIndex: undefined,
	defaultSampleDuration: 500,
	defaultSampleSize: undefined,
	defaultSampleFlags: 0x03000000,
}

const TRUN: TrackRunBox = {
	type: 'trun',
	version: 0,
	flags: 0x205,
	dataOffset: 100,
	firstSampleFlags: 0x02000000,
	samples: [
		{
			sampleDuration: undefined,
			sampleSize: 10,
			sampleFlags: undefined,
			sampleCompositionTimeOffset: undefined,
		},
		{
			sampleDuration: undefined,
			sampleSize: 20,
			sampleFlags: undefined,
			sampleCompositionTimeOffset: undefined,
		},
	],
}

describe('resolveTrunSamples', function () {
	it('should fill the sample fields from the tfhd and trex defaults', function () {
		// #region example
		const trex = findBox('test_frag.mp4', 'trex', { readers: { trex: readTrex } })
		const tfhd = findBox('test_frag.mp4', 'tfhd', { readers: { tfhd: readTfhd } })
		const trun = findBox('test_frag.mp4', 'trun', { readers: { trun: readTrun } })

		const samples = resolveTrunSamples(trun, tfhd, trex)
		const duration = samples.reduce((sum, sample) => sum + sample.sampleDuration, 0)
		// #endregion example

		expectType<Equal<typeof duration, number>>(true)
		assert.ok(trun.samples)
		assert.strictEqual(samples.length, trun.samples.length)
		assert.ok(duration > 0)
		assert.deepStrictEqual(
			samples.map(sample => sample.sampleCompositionTimeOffset),
			trun.samples.map(sample => sample.sampleCompositionTimeOffset ?? 0),
		)
		assert.ok(samples.some(sample => sample.sampleCompositionTimeOffset !== 0))

		for (const sample of samples) {
			assert.strictEqual(typeof sample.sampleDuration, 'number')
			assert.strictEqual(typeof sample.sampleSize, 'number')
			assert.strictEqual(typeof sample.sampleFlags, 'number')
			assert.strictEqual(typeof sample.sampleCompositionTimeOffset, 'number')
		}
	})

	it('should prefer the trun field, then the tfhd default, then the trex default', function () {
		const samples = resolveTrunSamples(TRUN, TFHD, TREX)

		assert.deepStrictEqual(samples, [
			{
				sampleDuration: 500,
				sampleSize: 10,
				sampleFlags: 0x02000000,
				sampleCompositionTimeOffset: 0,
			},
			{
				sampleDuration: 500,
				sampleSize: 20,
				sampleFlags: 0x03000000,
				sampleCompositionTimeOffset: 0,
			},
		])
	})

	it('should take the trex default for a field that the trun box and the tfhd box do not have', function () {
		const trun: TrackRunBox = {
			...TRUN,
			samples: [
				{
					sampleDuration: undefined,
					sampleSize: undefined,
					sampleFlags: undefined,
					sampleCompositionTimeOffset: -5,
				},
			],
		}

		assert.deepStrictEqual(resolveTrunSamples(trun, TFHD, TREX), [
			{
				sampleDuration: 500,
				sampleSize: 2000,
				sampleFlags: 0x02000000,
				sampleCompositionTimeOffset: -5,
			},
		])
	})

	it('should keep a value of 0 over a default', function () {
		const trun: TrackRunBox = {
			...TRUN,
			firstSampleFlags: undefined,
			samples: [
				{ sampleDuration: 0, sampleSize: 0, sampleFlags: 0, sampleCompositionTimeOffset: 0 },
				{
					sampleDuration: undefined,
					sampleSize: undefined,
					sampleFlags: undefined,
					sampleCompositionTimeOffset: undefined,
				},
			],
		}
		const tfhd: TrackFragmentHeaderBox = {
			...TFHD,
			defaultSampleDuration: 0,
			defaultSampleSize: 0,
			defaultSampleFlags: 0,
		}

		assert.deepStrictEqual(resolveTrunSamples(trun, tfhd, TREX), [
			{ sampleDuration: 0, sampleSize: 0, sampleFlags: 0, sampleCompositionTimeOffset: 0 },
			{ sampleDuration: 0, sampleSize: 0, sampleFlags: 0, sampleCompositionTimeOffset: 0 },
		])
	})

	it('should create one sample for each sample of sampleCount from the defaults', function () {
		const trun: TrackRunBox = {
			type: 'trun',
			version: 0,
			flags: 0x005,
			dataOffset: 100,
			firstSampleFlags: 0x02000000,
			sampleCount: 3,
			samples: undefined,
		}
		const sample = { sampleDuration: 500, sampleSize: 2000, sampleCompositionTimeOffset: 0 }

		assert.deepStrictEqual(resolveTrunSamples(trun, TFHD, TREX), [
			{ ...sample, sampleFlags: 0x02000000 },
			{ ...sample, sampleFlags: 0x03000000 },
			{ ...sample, sampleFlags: 0x03000000 },
		])
	})

	it('should accept sample defaults that do not come from a parsed box', function () {
		// #region defaults
		const samples = resolveTrunSamples(
			TRUN,
			{ defaultSampleDuration: 500 },
			{ defaultSampleDuration: 1000, defaultSampleSize: 2000, defaultSampleFlags: 0 },
		)
		// #endregion defaults

		expectType<Equal<(typeof samples)[number]['sampleDuration'], number>>(true)
		assert.deepStrictEqual(
			samples,
			resolveTrunSamples(
				TRUN,
				{ ...TFHD, defaultSampleDuration: 500, defaultSampleFlags: undefined },
				{ ...TREX, defaultSampleFlags: 0 },
			),
		)
		assert.strictEqual(samples[0]?.sampleDuration, 500)
		assert.strictEqual(samples[1]?.sampleFlags, 0)
	})

	it('should reject a trex box for the tfhd parameter and a tfhd box for the trex parameter', function () {
		// @ts-expect-error: the boxes are in the wrong order
		const samples = resolveTrunSamples(TRUN, TREX, TFHD)

		assert.strictEqual(samples.length, 2)
	})

	it('should return optional fields for trex defaults with a missing field', function () {
		const samples = resolveTrunSamples(TRUN, null, { defaultSampleDuration: 1000 })

		expectType<Equal<(typeof samples)[number]['sampleFlags'], number | undefined>>(true)
		assert.strictEqual(samples[1]?.sampleDuration, 1000)
		assert.strictEqual(samples[1]?.sampleFlags, undefined)
	})

	it('should accept null for the tfhd box and the trex box', function () {
		const samples = resolveTrunSamples(TRUN, null, null)

		expectType<Equal<(typeof samples)[number]['sampleDuration'], number | undefined>>(true)
		assert.deepStrictEqual(samples[1], {
			sampleDuration: undefined,
			sampleSize: 20,
			sampleFlags: undefined,
			sampleCompositionTimeOffset: 0,
		})
	})

	it('should apply firstSampleFlags to the first sample only', function () {
		const trun: TrackRunBox = { ...TRUN, firstSampleFlags: 0x00000000 }
		const samples = resolveTrunSamples(trun, undefined, TREX)

		assert.strictEqual(samples[0]?.sampleFlags, 0)
		assert.strictEqual(samples[1]?.sampleFlags, TREX.defaultSampleFlags)
		assert.strictEqual(samples[0]?.sampleDuration, TREX.defaultSampleDuration)
	})

	it('should keep a sample flags field of the trun box over firstSampleFlags', function () {
		const trun: TrackRunBox = {
			...TRUN,
			samples: [
				{
					sampleDuration: undefined,
					sampleSize: 10,
					sampleFlags: 7,
					sampleCompositionTimeOffset: undefined,
				},
			],
		}

		assert.strictEqual(resolveTrunSamples(trun, TFHD, TREX)[0]?.sampleFlags, 7)
	})

	it('should leave a field undefined when no box has a value for it', function () {
		const [first] = resolveTrunSamples({ ...TRUN, firstSampleFlags: undefined })

		assert.deepStrictEqual(first, {
			sampleDuration: undefined,
			sampleSize: 10,
			sampleFlags: undefined,
			sampleCompositionTimeOffset: 0,
		})
	})

	it('should return an empty list for a trun box with no samples', function () {
		assert.deepStrictEqual(resolveTrunSamples({ ...TRUN, samples: [] }, TFHD, TREX), [])
	})
})

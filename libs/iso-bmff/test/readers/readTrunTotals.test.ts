import {
	assert,
	describe,
	filterBoxes,
	findBox,
	it,
	readTfhd,
	readTrex,
	readTrun,
	readTrunTotals,
	resolveTrunSamples,
	seekIsoBox,
	seekIsoBoxes,
} from '../util/box.ts'
import { load } from '../util/load.ts'
import { boxBytes } from '../util/wideBoxes.ts'

describe('readTrunTotals', function () {
	it('should read the sample count and the duration of each trun box', function () {
		// #region example
		const file = load('captions_fragmented.mp4')
		const trex = seekIsoBox(file, ['moov', 'mvex', 'trex'])
		const trexDuration = trex ? readTrex(trex).defaultSampleDuration : 0
		let sampleCount = 0
		let duration = 0

		for (const traf of seekIsoBoxes(file, ['moof', 'traf'])) {
			const tfhd = seekIsoBox(traf, ['tfhd'])
			const defaultDuration =
				(tfhd ? readTfhd(tfhd).defaultSampleDuration : undefined) ?? trexDuration

			for (const cursor of seekIsoBoxes(traf, ['trun'])) {
				const totals = readTrunTotals(cursor)

				sampleCount += totals.sampleCount
				// A box with no sample durations takes the default for each sample.
				duration += totals.totalSampleDuration ?? totals.sampleCount * defaultDuration
			}
		}
		// #endregion example

		const trexBox = findBox('captions_fragmented.mp4', 'trex', { readers: { trex: readTrex } })
		const tfhds = filterBoxes('captions_fragmented.mp4', 'tfhd', { readers: { tfhd: readTfhd } })
		const truns = filterBoxes('captions_fragmented.mp4', 'trun', { readers: { trun: readTrun } })
		const samples = truns.flatMap((trun, i) => resolveTrunSamples(trun, tfhds[i], trexBox))

		assert.strictEqual(truns.length, tfhds.length)
		assert.ok(truns.some(trun => !(trun.flags & 0x100)))
		assert.strictEqual(sampleCount, samples.length)
		assert.strictEqual(
			duration,
			samples.reduce((sum, sample) => sum + sample.sampleDuration, 0),
		)
	})

	it('should return the header fields and the totals that readTrun gives', function () {
		const cursor = seekIsoBox(load('mss_moof_tfdt.mp4'), ['moof', 'traf', 'trun'])
		const trun = findBox('mss_moof_tfdt.mp4', 'trun', { readers: { trun: readTrun } })
		const samples = trun.samples ?? []

		assert.ok(cursor)
		assert.deepStrictEqual(readTrunTotals(cursor), {
			version: trun.version,
			flags: trun.flags,
			sampleCount: samples.length,
			dataOffset: trun.dataOffset,
			firstSampleFlags: trun.firstSampleFlags,
			totalSampleDuration: samples.reduce((sum, sample) => sum + (sample.sampleDuration ?? 0), 0),
			totalSampleSize: samples.reduce((sum, sample) => sum + (sample.sampleSize ?? 0), 0),
		})
		assert.strictEqual(cursor.pos, cursor.end)
	})

	it('should return the totals that readTrun gives for each trun box of the fixtures', function () {
		const files = ['test_frag.mp4', 'emsg.m4s', 'subsample.m4s', 'vttc.mp4', 'webvtt.m4s']
		let count = 0
		let offsets = 0

		for (const file of files) {
			const truns = filterBoxes(file, 'trun', { readers: { trun: readTrun } })
			const cursors = [...seekIsoBoxes(load(file), ['moof', 'traf', 'trun'])]

			assert.strictEqual(cursors.length, truns.length, file)

			cursors.forEach((cursor, i) => {
				const trun = truns[i]
				const samples = trun.samples ?? []

				assert.deepStrictEqual(
					readTrunTotals(cursor),
					{
						version: trun.version,
						flags: trun.flags,
						sampleCount: samples.length,
						dataOffset: trun.dataOffset,
						firstSampleFlags: trun.firstSampleFlags,
						totalSampleDuration:
							trun.flags & 0x100
								? samples.reduce((sum, sample) => sum + (sample.sampleDuration ?? 0), 0)
								: undefined,
						totalSampleSize:
							trun.flags & 0x200
								? samples.reduce((sum, sample) => sum + (sample.sampleSize ?? 0), 0)
								: undefined,
					},
					`${file} trun ${i}`,
				)
				assert.strictEqual(cursor.pos, cursor.end)
				count++
				offsets += trun.flags & 0x800 ? 1 : 0
			})
		}

		assert.ok(offsets > 0)
		assert.strictEqual(count, 7)
	})

	it('should sum uint32 values at and above 2^31 without a sign or a wrap', function () {
		const bytes = boxBytes(
			'trun',
			[0, 1],
			[0x300, 3],
			[2, 4],
			[0xffffffff, 4],
			[0x80000000, 4],
			[0xffffffff, 4],
			[0x80000000, 4],
		)
		const cursor = seekIsoBox(bytes, ['trun'])

		assert.ok(cursor)

		const totals = readTrunTotals(cursor)

		assert.strictEqual(totals.totalSampleDuration, 0x1fffffffe)
		assert.strictEqual(totals.totalSampleSize, 0x100000000)
	})

	it('should sum each field at its position in the sample record', function () {
		// Flags 0xf05: data offset, first sample flags, and the four sample fields.
		const bytes = boxBytes(
			'trun',
			[1, 1],
			[0xf05, 3],
			[2, 4],
			[64, 4],
			[0x02000000, 4],
			[100, 4],
			[10, 4],
			[7, 4],
			[-5, 4],
			[200, 4],
			[20, 4],
			[7, 4],
			[5, 4],
		)
		const cursor = seekIsoBox(bytes, ['trun'])

		assert.ok(cursor)
		assert.deepStrictEqual(readTrunTotals(cursor), {
			version: 1,
			flags: 0xf05,
			sampleCount: 2,
			dataOffset: 64,
			firstSampleFlags: 0x02000000,
			totalSampleDuration: 300,
			totalSampleSize: 30,
		})
		assert.strictEqual(cursor.pos, cursor.end)
	})

	it('should return undefined for a total that the flags exclude', function () {
		// Flags 0x200: the sample size only.
		const sizes = seekIsoBox(boxBytes('trun', [0, 1], [0x200, 3], [2, 4], [10, 4], [20, 4]), [
			'trun',
		])
		// Flags 0x400: the sample flags only.
		const flags = seekIsoBox(boxBytes('trun', [0, 1], [0x400, 3], [2, 4], [7, 4], [7, 4]), ['trun'])

		assert.ok(sizes && flags)

		const sizeTotals = readTrunTotals(sizes)
		const flagTotals = readTrunTotals(flags)

		assert.strictEqual(sizeTotals.totalSampleDuration, undefined)
		assert.strictEqual(sizeTotals.totalSampleSize, 30)
		assert.strictEqual(flagTotals.totalSampleDuration, undefined)
		assert.strictEqual(flagTotals.totalSampleSize, undefined)
		assert.strictEqual(flags.pos, flags.end)
	})

	it('should return the count of a box with no sample record fields', function () {
		const cursor = seekIsoBox(boxBytes('trun', [0, 1], [0, 3], [0xffffffff, 4]), ['trun'])

		assert.ok(cursor)

		const totals = readTrunTotals(cursor)

		assert.strictEqual(totals.sampleCount, 0xffffffff)
		assert.strictEqual(totals.totalSampleDuration, undefined)
		assert.strictEqual(totals.totalSampleSize, undefined)
	})

	it('should return totals of 0 for a box with flags and no samples', function () {
		const cursor = seekIsoBox(boxBytes('trun', [0, 1], [0x300, 3], [0, 4]), ['trun'])

		assert.ok(cursor)

		const totals = readTrunTotals(cursor)

		assert.strictEqual(totals.totalSampleDuration, 0)
		assert.strictEqual(totals.totalSampleSize, 0)
	})

	it('should throw the RangeError of readTrun when the records pass the end of the box', function () {
		const bytes = boxBytes('trun', [0, 1], [0x300, 3], [3, 4], [100, 4], [200, 4])
		const message =
			'readTrun: sample_count must be at most 1 for the 8 bytes of sample records in the box, received 3'
		const totalsCursor = seekIsoBox(bytes, ['trun'])
		const trunCursor = seekIsoBox(bytes, ['trun'])

		assert.ok(totalsCursor && trunCursor)
		assert.throws(() => readTrunTotals(totalsCursor), { name: 'RangeError', message })
		assert.throws(() => readTrun(trunCursor), { name: 'RangeError', message })
	})

	it('should throw a RangeError for a box that is too short for its header fields', function () {
		const cursor = seekIsoBox(boxBytes('trun', [0, 1], [0x001, 3], [1, 4]), ['trun'])

		assert.ok(cursor)
		assert.throws(() => readTrunTotals(cursor), RangeError)
	})
})

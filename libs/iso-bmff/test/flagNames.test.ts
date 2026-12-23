import {
	assert,
	describe,
	isIsoBoxType,
	it,
	readIsoBoxes,
	readTrun,
	TFHD_BASE_DATA_OFFSET_PRESENT,
	TFHD_DEFAULT_BASE_IS_MOOF,
	TFHD_DEFAULT_SAMPLE_DURATION_PRESENT,
	TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT,
	TFHD_DEFAULT_SAMPLE_SIZE_PRESENT,
	TFHD_DURATION_IS_EMPTY,
	TFHD_SAMPLE_DESCRIPTION_INDEX_PRESENT,
	TKHD_TRACK_ENABLED,
	TKHD_TRACK_IN_MOVIE,
	TKHD_TRACK_IN_PREVIEW,
	TKHD_TRACK_SIZE_IS_ASPECT_RATIO,
	TRUN_DATA_OFFSET_PRESENT,
	TRUN_FIRST_SAMPLE_FLAGS_PRESENT,
	TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT,
	TRUN_SAMPLE_DURATION_PRESENT,
	TRUN_SAMPLE_FLAGS_PRESENT,
	TRUN_SAMPLE_SIZE_PRESENT,
	writeIsoBox,
	writeTrun,
	type TrackRunBox,
} from './util/box.ts'

describe('flag names', function () {
	it('should select the fields of a trun box', function () {
		// #region example
		const box: TrackRunBox = {
			type: 'trun',
			version: 0,
			flags: TRUN_DATA_OFFSET_PRESENT | TRUN_SAMPLE_DURATION_PRESENT | TRUN_SAMPLE_SIZE_PRESENT,
			dataOffset: 8,
			samples: [{ sampleDuration: 3000, sampleSize: 100 }],
		}

		const bytes = writeIsoBox(box, { writers: { trun: writeTrun } })
		const [read] = readIsoBoxes(bytes, { readers: { trun: readTrun } })

		assert.ok(isIsoBoxType('trun', read))
		assert.strictEqual(read.flags, 0x000301)
		assert.strictEqual(read.dataOffset, 8)
		// #endregion example
	})

	it('should have the flag values of the tfhd box', function () {
		// ISO/IEC 14496-12:2026 - 8.8.7.1
		assert.strictEqual(TFHD_BASE_DATA_OFFSET_PRESENT, 0x000001)
		assert.strictEqual(TFHD_SAMPLE_DESCRIPTION_INDEX_PRESENT, 0x000002)
		assert.strictEqual(TFHD_DEFAULT_SAMPLE_DURATION_PRESENT, 0x000008)
		assert.strictEqual(TFHD_DEFAULT_SAMPLE_SIZE_PRESENT, 0x000010)
		assert.strictEqual(TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT, 0x000020)
		assert.strictEqual(TFHD_DURATION_IS_EMPTY, 0x010000)
		assert.strictEqual(TFHD_DEFAULT_BASE_IS_MOOF, 0x020000)
	})

	it('should have the flag values of the trun box', function () {
		// ISO/IEC 14496-12:2026 - 8.8.8.1
		assert.strictEqual(TRUN_DATA_OFFSET_PRESENT, 0x000001)
		assert.strictEqual(TRUN_FIRST_SAMPLE_FLAGS_PRESENT, 0x000004)
		assert.strictEqual(TRUN_SAMPLE_DURATION_PRESENT, 0x000100)
		assert.strictEqual(TRUN_SAMPLE_SIZE_PRESENT, 0x000200)
		assert.strictEqual(TRUN_SAMPLE_FLAGS_PRESENT, 0x000400)
		assert.strictEqual(TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT, 0x000800)
	})

	it('should have the flag values of the tkhd box', function () {
		// ISO/IEC 14496-12:2026 - 8.3.2.3
		assert.strictEqual(TKHD_TRACK_ENABLED, 0x000001)
		assert.strictEqual(TKHD_TRACK_IN_MOVIE, 0x000002)
		assert.strictEqual(TKHD_TRACK_IN_PREVIEW, 0x000004)
		assert.strictEqual(TKHD_TRACK_SIZE_IS_ASPECT_RATIO, 0x000008)
	})
})

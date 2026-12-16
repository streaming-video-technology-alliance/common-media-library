import {
	assert,
	describe,
	encodeSampleFlags,
	it,
	writeAvc1,
	writeAvcC,
	writeInitSegment,
	writeMediaSegment,
	type InitSegmentTrack,
	type MediaSegment,
} from './util/box.ts'

function inputs(): { track: InitSegmentTrack; segment: MediaSegment } {
	const sps = new Uint8Array([0x67, 0x4d, 0x40, 0x1f, 0xab])
	const pps = new Uint8Array([0x68, 0xce, 0x3c, 0x80])
	const track: InitSegmentTrack = {
		trackId: 1,
		timescale: 90000,
		handlerType: 'vide',
		sampleEntry: {
			type: 'avc1',
			dataReferenceIndex: 1,
			width: 1280,
			height: 720,
			horizResolution: 72,
			vertResolution: 72,
			frameCount: 1,
			compressorName: '',
			depth: 24,
			boxes: [
				{
					type: 'avcC',
					configurationVersion: 1,
					avcProfileIndication: 77,
					profileCompatibility: 0,
					avcLevelIndication: 31,
					lengthSizeMinusOne: 3,
					sequenceParameterSets: [sps],
					pictureParameterSets: [pps],
				},
			],
		},
		pssh: [{ type: 'pssh', bytes: new Uint8Array([0, 0, 0, 8, 0x66, 0x72, 0x65, 0x65]) }],
	}
	const frame = new Uint8Array(64).fill(7)
	const segment: MediaSegment = {
		trackId: 1,
		sequenceNumber: 1,
		baseMediaDecodeTime: 900000,
		nalUnitLengthSize: 4,
		samples: [
			{
				sampleDuration: 3000,
				sampleFlags: encodeSampleFlags({ sampleDependsOn: 2 }),
				data: [sps, frame],
			},
			{
				sampleDuration: 3000,
				sampleFlags: 0,
				sampleCompositionTimeOffset: -3000,
				data: frame.subarray(8, 16),
			},
		],
	}

	return { track, segment }
}

const WRITERS = { writers: { avc1: writeAvc1, avcC: writeAvcC } }

function results(): Uint8Array<ArrayBuffer>[] {
	const { track, segment } = inputs()

	return [writeInitSegment(track, WRITERS), writeMediaSegment(segment)]
}

describe('writeInitSegment and writeMediaSegment', function () {
	it('rule 1: should return a result that owns its buffer', function () {
		for (const bytes of results()) {
			assert.strictEqual(bytes.byteOffset, 0)
			assert.strictEqual(bytes.byteLength, bytes.buffer.byteLength)
		}
	})

	it('rule 1: should return a buffer that a caller can transfer', function () {
		for (const bytes of results()) {
			const copy = bytes.slice()
			const moved = structuredClone(bytes.buffer, { transfer: [bytes.buffer] })

			assert.strictEqual(bytes.buffer.byteLength, 0)
			assert.deepStrictEqual(new Uint8Array(moved), copy)
		}
	})

	it('rule 2: should share no memory with the input', function () {
		const { track, segment } = inputs()
		const init = writeInitSegment(track, WRITERS)
		const media = writeMediaSegment(segment)
		const before = inputs()
		const buffers = [
			...(track.handlerType === 'vide' && 'boxes' in track.sampleEntry
				? track.sampleEntry.boxes.flatMap(box =>
						'sequenceParameterSets' in box
							? [...box.sequenceParameterSets, ...box.pictureParameterSets]
							: [],
					)
				: []),
			...(track.pssh ?? []).map(box => ('bytes' in box ? box.bytes : box.data)),
			...segment.samples.flatMap(sample =>
				ArrayBuffer.isView(sample.data) ? [sample.data] : sample.data,
			),
		].map(bytes => bytes.buffer)

		for (const buffer of buffers) {
			assert.notStrictEqual(init.buffer, buffer)
			assert.notStrictEqual(media.buffer, buffer)
		}

		init.fill(0xff)
		media.fill(0xff)

		assert.deepStrictEqual(track, before.track)
		assert.deepStrictEqual(segment, before.segment)
	})

	it('rule 2: should not change the input and should keep no state', function () {
		const { track, segment } = inputs()
		const first = [writeInitSegment(track, WRITERS), writeMediaSegment(segment)]
		const second = [writeInitSegment(track, WRITERS), writeMediaSegment(segment)]

		assert.deepStrictEqual(second, first)
		assert.deepStrictEqual({ track, segment }, inputs())
	})

	it('rule 4: should write no log output', function () {
		const methods = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const
		const originals = methods.map(name => console[name])
		const calls: string[] = []

		methods.forEach(name => {
			console[name] = () => calls.push(name)
		})

		try {
			results()
			assert.throws(() => writeInitSegment({ ...inputs().track, trackId: 0 }, WRITERS))
			assert.throws(() => writeMediaSegment({ ...inputs().segment, baseMediaDecodeTime: -1 }))
		} finally {
			methods.forEach((name, i) => {
				console[name] = originals[i]
			})
		}

		assert.deepStrictEqual(calls, [])
	})
})

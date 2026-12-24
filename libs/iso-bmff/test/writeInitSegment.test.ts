import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	findIsoBox,
	isIsoBoxType,
	it,
	readIsoBoxes,
	traverseIsoBoxes,
	writeAvcC,
	writeInitSegment,
	writeIsoBox,
	writePssh,
	type AvcConfigurationBox,
	type EsdBox,
	type InitSegmentTrack,
	type IsoBoxMap,
	type IsoBoxStreamable,
	type PixelAspectRatioBox,
	type ProtectionSystemSpecificHeaderBox,
} from './util/box.ts'
import { boxBytes } from './util/wideBoxes.ts'

const WRITERS = createDefaultWriterConfig()

const AVCC: AvcConfigurationBox = {
	type: 'avcC',
	configurationVersion: 1,
	avcProfileIndication: 77,
	profileCompatibility: 0x40,
	avcLevelIndication: 31,
	lengthSizeMinusOne: 3,
	sequenceParameterSetNalUnit: [new Uint8Array([0x67, 0x4d, 0x40, 0x1f, 0xab])],
	pictureParameterSetNalUnit: [new Uint8Array([0x68, 0xce, 0x3c, 0x80])],
}

const ESDS: EsdBox = {
	type: 'esds',
	version: 0,
	flags: 0,
	esId: 0,
	streamPriority: 0,
	objectTypeIndication: 0x40,
	streamType: 5,
	upStream: 0,
	bufferSizeDb: 0,
	maxBitrate: 128000,
	avgBitrate: 128000,
	decSpecificInfo: new Uint8Array([0x11, 0x90]),
	sizeLength: undefined,
}

const PASP: PixelAspectRatioBox = { type: 'pasp', hSpacing: 32, vSpacing: 27 }

const PSSH: ProtectionSystemSpecificHeaderBox = {
	type: 'pssh',
	version: 1,
	flags: 0,
	systemId: new Uint8Array(16).fill(0x10),
	kid: [new Uint8Array(16).fill(0x22)],
	data: new Uint8Array(0),
}

type VideoTrack = Extract<InitSegmentTrack, { handlerType: 'vide' }>
type AudioTrack = Extract<InitSegmentTrack, { handlerType: 'soun' }>

function video(fields: Partial<VideoTrack> = {}): InitSegmentTrack {
	return {
		handlerType: 'vide',
		trackId: 1,
		timescale: 90000,
		sampleEntryType: 'avc1',
		width: 1280,
		height: 720,
		boxes: [AVCC],
		...fields,
	}
}

function audio(fields: Partial<AudioTrack> = {}): InitSegmentTrack {
	return {
		handlerType: 'soun',
		trackId: 2,
		timescale: 48000,
		sampleEntryType: 'mp4a',
		channelCount: 2,
		sampleRate: 48000,
		boxes: [ESDS],
		...fields,
	}
}

function write(...tracks: InitSegmentTrack[]): Uint8Array<ArrayBuffer> {
	return writeInitSegment({ tracks }, WRITERS)
}

function types(bytes: Uint8Array): string[] {
	const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())

	return [...traverseIsoBoxes(boxes)].map(box => box.type)
}

function findAll<T extends keyof IsoBoxMap>(bytes: Uint8Array, type: T): IsoBoxMap[T][] {
	const boxes = readIsoBoxes(bytes, createDefaultReaderConfig())
	const found = [...traverseIsoBoxes(boxes)].filter(box => box.type === type)

	assert.ok(
		found.every(box => !('bytes' in box)),
		`no raw ${type} box`,
	)

	return found as unknown as IsoBoxMap[T][]
}

function find<T extends keyof IsoBoxMap>(bytes: Uint8Array, type: T): IsoBoxMap[T] {
	const [box] = findAll(bytes, type)

	assert.ok(box, `a ${type} box`)

	return box
}

const VIDEO_TRAK = [
	...['trak', 'tkhd', 'mdia', 'mdhd', 'hdlr', 'minf', 'vmhd', 'dinf', 'dref', 'url '],
	...['stbl', 'stsd', 'avc1', 'avcC', 'stts', 'stss', 'stsc', 'stsz', 'stco'],
]

const AUDIO_TRAK = [
	...['trak', 'tkhd', 'mdia', 'mdhd', 'hdlr', 'minf', 'smhd', 'dinf', 'dref', 'url '],
	...['stbl', 'stsd', 'mp4a', 'esds', 'stts', 'stsc', 'stsz', 'stco'],
]

describe('writeInitSegment', function () {
	it('should write an initialization segment for a video track', function () {
		const sps = AVCC.sequenceParameterSetNalUnit[0]
		const pps = AVCC.pictureParameterSetNalUnit[0]

		// #region example
		const avcC: AvcConfigurationBox = {
			type: 'avcC',
			configurationVersion: 1,
			avcProfileIndication: sps[1],
			profileCompatibility: sps[2],
			avcLevelIndication: sps[3],
			lengthSizeMinusOne: 3,
			sequenceParameterSetNalUnit: [sps],
			pictureParameterSetNalUnit: [pps],
		}

		const init = writeInitSegment(
			{
				tracks: [
					{
						handlerType: 'vide',
						trackId: 1,
						timescale: 90000,
						sampleEntryType: 'avc1',
						width: 1280,
						height: 720,
						boxes: [avcC],
					},
				],
			},
			// The writers of the box objects in `boxes`
			{ writers: { avcC: writeAvcC } },
		)
		// #endregion example

		assert.deepStrictEqual(init, write(video()))
		assert.deepStrictEqual(types(init), ['ftyp', 'moov', 'mvhd', ...VIDEO_TRAK, 'mvex', 'trex'])
	})

	it('should write the boxes of a video track and an audio track in order', function () {
		const init = write(video(), audio())

		assert.deepStrictEqual(types(init), [
			...['ftyp', 'moov', 'mvhd'],
			...VIDEO_TRAK,
			...AUDIO_TRAK,
			...['mvex', 'trex', 'trex'],
		])
		assert.deepStrictEqual(find(init, 'esds'), ESDS)
		assert.strictEqual(find(init, 'mvhd').nextTrackId, 3)
		assert.strictEqual(find(init, 'mvhd').timescale, 90000)
		assert.deepStrictEqual(
			findAll(init, 'trex').map(box => box.trackId),
			[1, 2],
		)
	})

	it('should write the brand iso6', function () {
		assert.deepStrictEqual(find(write(video()), 'ftyp'), {
			type: 'ftyp',
			majorBrand: 'iso6',
			minorVersion: 0,
			compatibleBrands: ['iso6'],
		})
	})

	it('should write the fields of the header boxes of a video track', function () {
		const init = write(video({ trackId: 5 }))

		assert.deepStrictEqual(find(init, 'mvhd'), {
			type: 'mvhd',
			version: 0,
			flags: 0,
			creationTime: 0,
			modificationTime: 0,
			timescale: 90000,
			duration: 0,
			rate: 1,
			volume: 1,
			matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
			preDefined: [0, 0, 0, 0, 0, 0],
			nextTrackId: 6,
		})
		assert.deepStrictEqual(find(init, 'tkhd'), {
			type: 'tkhd',
			version: 0,
			flags: 7,
			creationTime: 0,
			modificationTime: 0,
			trackId: 5,
			duration: 0,
			layer: 0,
			alternateGroup: 0,
			volume: 0,
			matrix: [1, 0, 0, 0, 1, 0, 0, 0, 1],
			width: 1280,
			height: 720,
		})
		assert.deepStrictEqual(find(init, 'mdhd'), {
			type: 'mdhd',
			version: 0,
			flags: 0,
			creationTime: 0,
			modificationTime: 0,
			timescale: 90000,
			duration: 0,
			language: 'und',
			preDefined: 0,
		})
		assert.strictEqual(find(init, 'hdlr').handlerType, 'vide')
		assert.strictEqual(find(init, 'hdlr').name, '')
		assert.deepStrictEqual(find(init, 'vmhd'), {
			type: 'vmhd',
			version: 0,
			flags: 1,
			graphicsMode: 0,
			opColor: [0, 0, 0],
		})
		assert.strictEqual(find(init, 'url ').flags, 1)
	})

	it('should write the fields of the sample entry of a video track', function () {
		const { boxes, ...entry } = find(write(video()), 'avc1')

		assert.deepStrictEqual(entry, {
			type: 'avc1',
			dataReferenceIndex: 1,
			preDefined1: 0,
			preDefined2: [0, 0, 0],
			width: 1280,
			height: 720,
			horizResolution: 72,
			vertResolution: 72,
			frameCount: 1,
			compressorName: '',
			depth: 24,
			preDefined3: -1,
		})
		assert.strictEqual(boxes.length, 1)
	})

	it('should write the fields of an audio track', function () {
		const init = write(audio({ language: 'eng' }))
		const { boxes, ...entry } = find(init, 'mp4a')
		const tkhd = find(init, 'tkhd')

		assert.deepStrictEqual([tkhd.volume, tkhd.width, tkhd.height], [1, 0, 0])
		assert.strictEqual(find(init, 'hdlr').handlerType, 'soun')
		assert.strictEqual(find(init, 'mdhd').language, 'eng')
		assert.strictEqual(find(init, 'smhd').balance, 0)
		assert.strictEqual(entry.dataReferenceIndex, 1)
		assert.strictEqual(entry.channelCount, 2)
		assert.strictEqual(entry.sampleSize, 16)
		assert.strictEqual(entry.sampleRate, 48000)
		assert.strictEqual(boxes.length, 1)
	})

	it('should write no entry in the boxes of the sample table', function () {
		const init = write(video())

		assert.deepStrictEqual(find(init, 'stts').entries, [])
		assert.deepStrictEqual(find(init, 'stss').sampleNumber, [])
		assert.deepStrictEqual(find(init, 'stsc').entries, [])
		assert.deepStrictEqual(find(init, 'stsz').entrySize, [])
		assert.strictEqual(find(init, 'stsz').sampleSize, 0)
		assert.deepStrictEqual(find(init, 'stco').chunkOffset, [])
	})

	it('should write the defaults of a track in the trex box', function () {
		const init = write(
			video(),
			audio({ defaults: { defaultSampleDuration: 1024, defaultSampleFlags: 0x02000000 } }),
		)

		assert.deepStrictEqual(findAll(init, 'trex'), [
			{
				type: 'trex',
				version: 0,
				flags: 0,
				trackId: 1,
				defaultSampleDescriptionIndex: 1,
				defaultSampleDuration: 0,
				defaultSampleSize: 0,
				defaultSampleFlags: 0,
			},
			{
				type: 'trex',
				version: 0,
				flags: 0,
				trackId: 2,
				defaultSampleDescriptionIndex: 1,
				defaultSampleDuration: 1024,
				defaultSampleSize: 0,
				defaultSampleFlags: 0x02000000,
			},
		])
	})

	it('should write a pasp box and scale the width of the tkhd box for pixelAspectRatio', function () {
		const init = write(
			video({ width: 720, height: 480, pixelAspectRatio: { hSpacing: 32, vSpacing: 27 } }),
		)

		assert.deepStrictEqual(find(init, 'pasp'), PASP)
		assert.strictEqual(find(init, 'tkhd').width, Math.round(((720 * 32) / 27) * 65536) / 65536)
		assert.strictEqual(find(init, 'tkhd').height, 480)
		assert.strictEqual(find(init, 'avc1').width, 720)
		assert.deepStrictEqual(
			find(init, 'avc1').boxes.map(box => box.type),
			['avcC', 'pasp'],
		)
	})

	it('should take a byte array and a raw box with no writer', function () {
		const bytes = writeIsoBox(AVCC, { writers: { avcC: writeAvcC } })
		const expected = write(video())

		assert.deepStrictEqual(writeInitSegment({ tracks: [video({ boxes: [bytes] })] }), expected)
		assert.deepStrictEqual(
			writeInitSegment({ tracks: [video({ boxes: [{ type: 'avcC', bytes }] })] }),
			expected,
		)
	})

	it('should throw the Error of writeChildBoxes for a box object with no writer', function () {
		assert.throws(
			() => writeInitSegment({ tracks: [video()] }),
			new Error('No writer found for box type: avcC'),
		)
		assert.throws(
			() => writeInitSegment({ tracks: [audio({ sampleEntryType: 'enca' })], boxes: [PSSH] }),
			new Error('No writer found for box type: esds'),
		)
		assert.throws(
			() =>
				writeInitSegment({
					tracks: [audio({ sampleEntryType: 'enca', boxes: [] })],
					boxes: [PSSH],
				}),
			new Error('No writer found for box type: pssh'),
		)
	})

	it('should write the boxes of the segment after the mvex box', function () {
		const raw = writeIsoBox(PSSH, { writers: { pssh: writePssh } })
		const init = writeInitSegment({ tracks: [audio()], boxes: [raw, PSSH] }, WRITERS)
		const moov = findIsoBox(readIsoBoxes(init, createDefaultReaderConfig()), box =>
			isIsoBoxType('moov', box),
		)

		assert.deepStrictEqual(
			moov?.boxes.map(box => box.type),
			['mvhd', 'trak', 'mvex', 'pssh', 'pssh'],
		)
		assert.deepStrictEqual(init.subarray(-2 * raw.length, -raw.length), raw)
		assert.deepStrictEqual(init.subarray(-raw.length), raw)
		assert.deepStrictEqual(
			writeInitSegment({ tracks: [audio()], boxes: [] }, WRITERS),
			write(audio()),
		)
	})

	it('should write a segment of more than 1024 bytes with the exact size', function () {
		const free = boxBytes('free', new Uint8Array(5000))
		const init = write(video({ boxes: [AVCC, free] }))

		assert.strictEqual(init.length, write(video()).length + free.length)
		assert.strictEqual(init.byteOffset, 0)
		assert.strictEqual(init.byteLength, init.buffer.byteLength)
	})

	it('should throw a RangeError for an empty list of tracks', function () {
		assert.throws(
			() => writeInitSegment({ tracks: [] }),
			new RangeError('tracks must be a list of 1 or more tracks, received an empty list'),
		)
	})

	it('should throw a RangeError for a trackId that occurs two times', function () {
		assert.throws(
			() => write(video({ trackId: 1 }), audio({ trackId: 1 })),
			new RangeError('trackId must be unique in tracks, received 1'),
		)
		assert.throws(
			() => write(video({ trackId: 1 }), audio({ trackId: 2 }), audio({ trackId: 1 })),
			new RangeError('trackId must be unique in tracks, received 1'),
		)
	})

	it('should throw a RangeError for a handlerType other than vide and soun', function () {
		assert.throws(
			() => write(audio({ handlerType: 'text' as 'soun' })),
			new RangeError("handlerType must be 'vide' or 'soun', received text"),
		)
	})

	it('should write the largest value of each field', function () {
		const init = write(
			video({
				trackId: 0xfffffffe,
				timescale: 0xffffffff,
				width: 0xffff,
				height: 0xffff,
				defaults: {
					defaultSampleDuration: 0xffffffff,
					defaultSampleSize: 0xffffffff,
					defaultSampleFlags: 0xffffffff,
				},
			}),
			audio({ channelCount: 0xffff, sampleRate: 0xffff }),
		)

		assert.strictEqual(find(init, 'mvhd').nextTrackId, 0xffffffff)
		assert.strictEqual(find(init, 'mdhd').timescale, 0xffffffff)
		assert.strictEqual(find(init, 'tkhd').width, 0xffff)
		assert.strictEqual(find(init, 'avc1').height, 0xffff)
		assert.strictEqual(find(init, 'trex').defaultSampleSize, 0xffffffff)
		assert.strictEqual(find(init, 'mp4a').channelCount, 0xffff)
		assert.strictEqual(find(init, 'mp4a').sampleRate, 0xffff)
	})

	const RANGES: [
		name: string,
		track: (value: number) => InitSegmentTrack,
		min: number,
		max: number,
	][] = [
		['trackId', trackId => video({ trackId }), 1, 0xfffffffe],
		['timescale', timescale => video({ timescale }), 1, 0xffffffff],
		['width', width => video({ width }), 0, 0xffff],
		['height', height => video({ height }), 0, 0xffff],
		['channelCount', channelCount => audio({ channelCount }), 0, 0xffff],
		['sampleRate', sampleRate => audio({ sampleRate }), 0, 0xffff],
		['hSpacing', hSpacing => video({ pixelAspectRatio: { hSpacing, vSpacing: 1 } }), 1, 0xffffffff],
		['vSpacing', vSpacing => video({ pixelAspectRatio: { hSpacing: 1, vSpacing } }), 1, 0xffffffff],
		[
			'defaults.defaultSampleDuration',
			defaultSampleDuration => video({ defaults: { defaultSampleDuration } }),
			0,
			0xffffffff,
		],
		[
			'defaults.defaultSampleSize',
			defaultSampleSize => video({ defaults: { defaultSampleSize } }),
			0,
			0xffffffff,
		],
		[
			'defaults.defaultSampleFlags',
			defaultSampleFlags => video({ defaults: { defaultSampleFlags } }),
			0,
			0xffffffff,
		],
	]

	for (const [name, track, min, max] of RANGES) {
		for (const value of [min - 1, max + 1, 1.5, NaN, '1' as unknown as number]) {
			it(`should throw a RangeError for the ${name} ${value} of the type ${typeof value}`, function () {
				assert.throws(
					() => write(track(value)),
					new RangeError(`${name} must be an integer from ${min} to ${max}, received ${value}`),
				)
			})
		}
	}

	it('should throw a RangeError for the timescale 0 of a second track', function () {
		assert.throws(
			() => write(video(), audio({ timescale: 0 })),
			new RangeError('timescale must be an integer from 1 to 4294967295, received 0'),
		)
	})

	it('should throw a RangeError for a pixelAspectRatio with a width above the tkhd field', function () {
		assert.throws(
			() => write(video({ width: 1280, pixelAspectRatio: { hSpacing: 100, vSpacing: 1 } })),
			new RangeError(
				'pixelAspectRatio must be a ratio that gives a width of at most 65535, received 128000',
			),
		)
		assert.throws(
			() => write(video({ width: 32768, pixelAspectRatio: { hSpacing: 2, vSpacing: 1 } })),
			new RangeError(
				'pixelAspectRatio must be a ratio that gives a width of at most 65535, received 65536',
			),
		)

		const ratio = { hSpacing: 1, vSpacing: 1 }
		const init = write(video({ width: 65535, pixelAspectRatio: ratio }))

		assert.strictEqual(find(init, 'tkhd').width, 65535)
	})

	for (const language of ['', 'en', 'engl', 'ENG', 'e`g', 'e{g', 'é n']) {
		it(`should throw a RangeError for the language "${language}"`, function () {
			assert.throws(
				() => write(audio({ language })),
				new RangeError(`language must be 3 letters from a to z, received ${language}`),
			)
		})
	}

	for (const type of ['avc', 'avc1x', 'av\u0100c']) {
		it(`should throw a RangeError for the sampleEntryType "${type}"`, function () {
			assert.throws(
				() => write(video({ sampleEntryType: type as 'avc1' })),
				new RangeError(`sampleEntryType must be 4 characters of 1 byte each, received ${type}`),
			)
		})
	}

	it('should throw a RangeError for a track with pixelAspectRatio and a pasp box', function () {
		const run = (boxes: IsoBoxStreamable[]): Uint8Array =>
			write(video({ boxes, pixelAspectRatio: { hSpacing: 32, vSpacing: 27 } }))
		const error = new RangeError(
			'pixelAspectRatio must be no value for a track with a pasp box in boxes, received both',
		)

		assert.throws(() => run([AVCC, PASP]), error)
		assert.throws(() => run([AVCC, writeIsoBox(PASP, WRITERS)]), error)
		assert.ok(write(video({ boxes: [AVCC, PASP] })))
	})

	it('should throw a RangeError for a sample entry with no configuration box', function () {
		const free = boxBytes('free', new Uint8Array(4))
		const missing = (type: string, count: number): RangeError =>
			new RangeError(`boxes must be a list with the ${type} box, received ${count} boxes`)

		assert.throws(() => write(video({ boxes: [] })), missing('avcC', 0))
		assert.throws(
			() => write(video({ sampleEntryType: 'avc3', boxes: [free] })),
			missing('avcC', 1),
		)
		assert.throws(() => write(audio({ boxes: [] })), missing('esds', 0))
		assert.throws(() => write(audio({ boxes: [AVCC] })), missing('esds', 1))
		// A sample entry of another type has no such check.
		assert.ok(write(video({ sampleEntryType: 'hvc1', boxes: [] })))
		assert.ok(write(video({ sampleEntryType: 'encv', boxes: [] })))
		assert.ok(write(audio({ sampleEntryType: 'enca', boxes: [] })))
	})

	it('should find the configuration box after other boxes of one byte array', function () {
		const avcC = writeIsoBox(AVCC, WRITERS)
		const free = boxBytes('free', new Uint8Array(4))
		// A box with a size of 1 has its size in the 8 bytes after the type.
		const large = new Uint8Array(20)

		large.set([0, 0, 0, 1, 0x66, 0x72, 0x65, 0x65, 0, 0, 0, 0, 0, 0, 0, 20])

		for (const first of [free, large]) {
			assert.ok(write(video({ boxes: [new Uint8Array([...first, ...avcC])] })))
			// A DataView is also a byte array.
			assert.ok(write(video({ boxes: [new DataView(new Uint8Array([...first, ...avcC]).buffer)] })))
		}

		assert.throws(
			() => write(video({ boxes: [new Uint8Array(0)] })),
			new RangeError('boxes must be a list with the avcC box, received 1 boxes'),
		)
	})

	it('should throw a RangeError for bytes in boxes that are not a list of complete boxes', function () {
		const avcC = writeIsoBox(AVCC, WRITERS)
		const endless = avcC.slice()

		endless.set([0, 0, 0, 0])

		for (const [item, at] of [
			[avcC.subarray(0, 12), 0],
			[endless, 0],
			[new Uint8Array([1, 2, 3, ...avcC]), 0],
			[new Uint8Array([...avcC, 1, 2, 3]), avcC.length],
			[new Uint8Array([...avcC, ...endless]), avcC.length],
			// The header of a uuid box has 24 bytes.
			[boxBytes('uuid'), 0],
			[new Uint8Array([...boxBytes('uuid'), ...avcC]), 0],
		] as const) {
			const error = new RangeError(
				`boxes must be a list of complete boxes, received an incomplete box at byte ${at} of an item`,
			)

			assert.throws(() => write(video({ boxes: [item] })), error)
			assert.throws(() => write(video({ boxes: [AVCC, item] })), error)
			assert.throws(() => write(video({ sampleEntryType: 'hvc1', boxes: [item] })), error)
			assert.throws(() => write(video({ boxes: [{ type: 'avcC', bytes: item }] })), error)
			assert.throws(() => write(video({ boxes: [{ type: 'free', bytes: item }, AVCC] })), error)
		}
	})

	it('should throw a RangeError for a raw box of readIsoBoxes with a size of 0', function () {
		const source = writeIsoBox(AVCC, WRITERS)

		source.set([0, 0, 0, 0])

		const [raw] = readIsoBoxes(source)

		assert.strictEqual(raw.type, 'avcC')
		assert.throws(
			() => write(video({ boxes: [raw] })),
			new RangeError(
				'boxes must be a list of complete boxes, received an incomplete box at byte 0 of an item',
			),
		)
	})

	it('should write a complete uuid box and a raw box that readIsoBoxes reads back', function () {
		const avcC = writeIsoBox(AVCC, WRITERS)
		const uuid = boxBytes('uuid', new Uint8Array(16))
		const [raw] = readIsoBoxes(avcC)
		const bytes = write(video({ boxes: [uuid, raw] }))
		const entry = findIsoBox(
			readIsoBoxes(bytes, { ...createDefaultReaderConfig(), truncated: 'throw' }),
			box => isIsoBoxType('avc1', box),
		)

		assert.deepStrictEqual(
			entry?.boxes.map(box => box.type),
			['uuid', 'avcC'],
		)
	})

	it('should write the bytes of a segment with a video track and an audio track', function () {
		const zeros = (length: number): Uint8Array => new Uint8Array(length)
		const matrix = new Uint8Array(36)

		matrix.set([0, 1, 0, 0], 0)
		matrix.set([0, 1, 0, 0], 16)
		matrix.set([0x40, 0, 0, 0], 32)

		const dinf = boxBytes(
			'dinf',
			boxBytes('dref', [0, 4], [1, 4], boxBytes('url ', [0, 1], [1, 3])),
		)
		const tables = [
			boxBytes('stsc', [0, 4], [0, 4]),
			boxBytes('stsz', [0, 4], [0, 4], [0, 4]),
			boxBytes('stco', [0, 4], [0, 4]),
		]
		const mvhd = boxBytes(
			'mvhd',
			[0, 4],
			zeros(8), // creation_time, modification_time
			[90000, 4], // timescale
			[0, 4], // duration
			[0x00010000, 4], // rate
			[0x0100, 2], // volume
			zeros(10), // reserved
			matrix,
			zeros(24), // pre_defined
			[3, 4], // next_track_ID
		)
		const tkhd = (id: number, volume: number, width: number, height: number): Uint8Array =>
			boxBytes(
				'tkhd',
				[0, 1],
				[7, 3], // flags
				zeros(8), // creation_time, modification_time
				[id, 4],
				zeros(4), // reserved
				[0, 4], // duration
				zeros(8), // reserved
				[0, 2], // layer
				[0, 2], // alternate_group
				[volume, 2],
				[0, 2], // reserved
				matrix,
				[width, 2],
				[0, 2],
				[height, 2],
				[0, 2],
			)
		const mdhd = (timescale: number): Uint8Array =>
			boxBytes('mdhd', [0, 4], zeros(8), [timescale, 4], [0, 4], [0x55c4, 2], [0, 2]) // 'und'
		const hdlr = (type: number): Uint8Array =>
			boxBytes('hdlr', [0, 4], [0, 4], [type, 4], zeros(12), [0, 1])
		const trex = (id: number): Uint8Array =>
			boxBytes('trex', [0, 4], [id, 4], [1, 4], [0, 4], [0, 4], [0, 4])
		const avc1 = boxBytes(
			'avc1',
			zeros(6), // reserved
			[1, 2], // data_reference_index
			zeros(16), // pre_defined, reserved, pre_defined
			[1280, 2],
			[720, 2],
			[0x00480000, 4], // horizresolution
			[0x00480000, 4], // vertresolution
			[0, 4], // reserved
			[1, 2], // frame_count
			zeros(32), // compressorname
			[0x18, 2], // depth
			[0xffff, 2], // pre_defined
			writeIsoBox(AVCC, WRITERS),
		)
		const mp4a = boxBytes(
			'mp4a',
			zeros(6), // reserved
			[1, 2], // data_reference_index
			zeros(8), // reserved
			[2, 2], // channelcount
			[16, 2], // samplesize
			[0, 2], // pre_defined
			[0, 2], // reserved
			[48000, 2],
			[0, 2],
			writeIsoBox(ESDS, WRITERS),
		)
		const videoStbl = boxBytes(
			'stbl',
			boxBytes('stsd', [0, 4], [1, 4], avc1),
			boxBytes('stts', [0, 4], [0, 4]),
			boxBytes('stss', [0, 4], [0, 4]),
			...tables,
		)
		const audioStbl = boxBytes(
			'stbl',
			boxBytes('stsd', [0, 4], [1, 4], mp4a),
			boxBytes('stts', [0, 4], [0, 4]),
			...tables,
		)
		const vmhd = boxBytes('vmhd', [0, 1], [1, 3], zeros(8))
		const smhd = boxBytes('smhd', [0, 4], zeros(4))
		const moov = boxBytes(
			'moov',
			mvhd,
			boxBytes(
				'trak',
				tkhd(1, 0, 1280, 720),
				boxBytes(
					'mdia',
					mdhd(90000),
					hdlr(0x76696465), // 'vide'
					boxBytes('minf', vmhd, dinf, videoStbl),
				),
			),
			boxBytes(
				'trak',
				tkhd(2, 0x0100, 0, 0),
				boxBytes(
					'mdia',
					mdhd(48000),
					hdlr(0x736f756e), // 'soun'
					boxBytes('minf', smhd, dinf, audioStbl),
				),
			),
			boxBytes('mvex', trex(1), trex(2)),
		)
		const ftyp = boxBytes('ftyp', [0x69736f36, 4], [0, 4], [0x69736f36, 4]) // 'iso6'

		assert.deepStrictEqual(write(video(), audio()), new Uint8Array([...ftyp, ...moov]))
	})
})

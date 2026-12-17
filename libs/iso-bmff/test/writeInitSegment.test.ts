import {
	assert,
	createDefaultReaderConfig,
	describe,
	findIsoBox,
	isIsoBoxType,
	it,
	readAvcC,
	readEsds,
	readIsoBoxes,
	traverseIsoBoxes,
	writeAvc1,
	writeAvcC,
	writeEsds,
	writeInitSegment,
	writeIsoBox,
	writeMp4a,
	writePssh,
	type AudioSampleEntry,
	type AvcConfigurationBox,
	type EsdBox,
	type InitSegmentTrack,
	type IsoRawBox,
	type ProtectionSystemSpecificHeaderBox,
	type VisualSampleEntry,
} from './util/box.ts'

const SPS = new Uint8Array([0x67, 0x4d, 0x40, 0x1f, 0xab])
const PPS = new Uint8Array([0x68, 0xce, 0x3c, 0x80])

const AVCC: AvcConfigurationBox = {
	type: 'avcC',
	configurationVersion: 1,
	avcProfileIndication: 77,
	profileCompatibility: 0,
	avcLevelIndication: 31,
	lengthSizeMinusOne: 3,
	sequenceParameterSets: [SPS],
	pictureParameterSets: [PPS],
}

const AVC1: VisualSampleEntry<'avc1'> = {
	type: 'avc1',
	dataReferenceIndex: 1,
	width: 1280,
	height: 720,
	horizResolution: 72,
	vertResolution: 72,
	frameCount: 1,
	compressorName: '',
	depth: 24,
	boxes: [AVCC],
}

const ESDS: EsdBox = {
	type: 'esds',
	version: 0,
	flags: 0,
	esId: 1,
	streamPriority: 0,
	objectTypeIndication: 0x40,
	streamType: 5,
	bufferSizeDb: 0,
	maxBitrate: 0,
	avgBitrate: 0,
	decoderSpecificInfo: new Uint8Array([0x11, 0x90]),
}

const MP4A: AudioSampleEntry<'mp4a'> = {
	type: 'mp4a',
	dataReferenceIndex: 1,
	channelCount: 2,
	sampleSize: 16,
	sampleRate: 48000,
	boxes: [ESDS],
}

const VIDEO_WRITERS = { writers: { avc1: writeAvc1, avcC: writeAvcC } }
const AUDIO_WRITERS = { writers: { mp4a: writeMp4a, esds: writeEsds } }

const PSSH: ProtectionSystemSpecificHeaderBox = {
	type: 'pssh',
	version: 0,
	flags: 0,
	systemId: new Uint8Array(16).fill(0xed),
	kid: [],
	data: new Uint8Array([1, 2, 3]),
}

function video(fields: Partial<InitSegmentTrack> = {}): InitSegmentTrack {
	return {
		trackId: 1,
		timescale: 90000,
		handlerType: 'vide',
		sampleEntry: AVC1,
		...fields,
	} as InitSegmentTrack
}

function audio(fields: Partial<InitSegmentTrack> = {}): InitSegmentTrack {
	return {
		trackId: 2,
		timescale: 48000,
		handlerType: 'soun',
		sampleEntry: MP4A,
		...fields,
	} as InitSegmentTrack
}

function read(bytes: Uint8Array) {
	const config = createDefaultReaderConfig()

	return readIsoBoxes(bytes, {
		...config,
		readers: { ...config.readers, avcC: readAvcC, esds: readEsds },
	})
}

function types(bytes: Uint8Array): string[] {
	return [...traverseIsoBoxes(read(bytes))].map(box => box.type)
}

function find<T extends string>(bytes: Uint8Array, type: T) {
	const box = findIsoBox(read(bytes), box => box.type === type)

	assert.ok(box, `a ${type} box`)

	return box as Extract<typeof box, { type: T }>
}

const TREE = [
	'ftyp',
	'moov',
	'mvhd',
	'trak',
	'tkhd',
	'mdia',
	'mdhd',
	'hdlr',
	'minf',
	'vmhd',
	'dinf',
	'dref',
	'url ',
	'stbl',
	'stsd',
	'avc1',
	'avcC',
	'stts',
	'stsc',
	'stsz',
	'stco',
	'mvex',
	'trex',
]

describe('writeInitSegment', function () {
	it('should write an initialization segment for a video track', function () {
		const sps = SPS
		const pps = PPS

		// #region example
		const avcC: AvcConfigurationBox = {
			type: 'avcC',
			configurationVersion: 1,
			avcProfileIndication: 77,
			profileCompatibility: 0,
			avcLevelIndication: 31,
			lengthSizeMinusOne: 3,
			sequenceParameterSets: [sps],
			pictureParameterSets: [pps],
		}

		const init = writeInitSegment(
			{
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
					boxes: [avcC],
				},
			},
			// The writers of the sample entry and of its child boxes
			{ writers: { avc1: writeAvc1, avcC: writeAvcC } },
		)
		// #endregion example

		assert.deepStrictEqual(types(init), TREE)
		assert.strictEqual(TREE.length - 2, 21)
	})

	it('should write an initialization segment for an audio track', function () {
		const init = writeInitSegment(audio(), AUDIO_WRITERS)
		const tree = [...TREE]

		tree.splice(tree.indexOf('vmhd'), 1, 'smhd')
		tree.splice(tree.indexOf('avc1'), 2, 'mp4a', 'esds')

		assert.deepStrictEqual(types(init), tree)
		assert.deepStrictEqual(find(init, 'esds'), {
			...ESDS,
			upStream: 0,
			descriptorLengthSize: undefined,
		})
	})

	it('should write the values of the table', function () {
		const init = writeInitSegment(video({ trackId: 5 }), VIDEO_WRITERS)
		const mvhd = find(init, 'mvhd')
		const tkhd = find(init, 'tkhd')
		const mdhd = find(init, 'mdhd')
		const hdlr = find(init, 'hdlr')
		const vmhd = find(init, 'vmhd')
		const dref = find(init, 'dref')
		const url = find(init, 'url ')
		const trex = find(init, 'trex')

		assert.strictEqual(mvhd.version, 0)
		assert.strictEqual(mvhd.timescale, 90000)
		assert.strictEqual(mvhd.nextTrackId, 6)
		assert.strictEqual(mvhd.rate, 1)
		assert.strictEqual(mvhd.volume, 1)
		assert.deepStrictEqual(mvhd.matrix, [1, 0, 0, 0, 1, 0, 0, 0, 1])
		assert.strictEqual(tkhd.version, 0)
		assert.strictEqual(tkhd.flags, 0x000007)
		assert.strictEqual(tkhd.trackId, 5)
		assert.strictEqual(tkhd.volume, 0)
		assert.strictEqual(tkhd.width, 1280)
		assert.strictEqual(tkhd.height, 720)
		assert.strictEqual(mdhd.version, 0)
		assert.strictEqual(mdhd.timescale, 90000)
		assert.strictEqual(mdhd.language, 'und')
		assert.strictEqual(hdlr.handlerType, 'vide')
		assert.strictEqual(hdlr.name, '')
		assert.strictEqual(vmhd.flags, 1)
		assert.strictEqual(vmhd.graphicsMode, 0)
		assert.deepStrictEqual(vmhd.opColor, [0, 0, 0])
		assert.strictEqual(dref.boxes.length, 1)
		assert.strictEqual(url.flags, 0x000001)
		assert.strictEqual(trex.trackId, 5)
		assert.strictEqual(trex.defaultSampleDescriptionIndex, 1)
		assert.strictEqual(trex.defaultSampleDuration, 0)
		assert.strictEqual(trex.defaultSampleSize, 0)
		assert.strictEqual(trex.defaultSampleFlags, 0)
	})

	it('should write the volume 1, the width 0, the height 0, and an smhd box for an audio track', function () {
		const init = writeInitSegment(audio(), AUDIO_WRITERS)
		const tkhd = find(init, 'tkhd')
		const smhd = find(init, 'smhd')

		assert.strictEqual(tkhd.volume, 1)
		assert.strictEqual(tkhd.width, 0)
		assert.strictEqual(tkhd.height, 0)
		assert.strictEqual(find(init, 'hdlr').handlerType, 'soun')
		assert.strictEqual(smhd.balance, 0)
	})

	it('should write the width and the height of the track', function () {
		const init = writeInitSegment(video({ width: 1024.5, height: 576 }), VIDEO_WRITERS)
		const tkhd = find(init, 'tkhd')

		assert.strictEqual(tkhd.width, 1024.5)
		assert.strictEqual(tkhd.height, 576)
	})

	it('should write the width 0 and the height 0 for a raw sample entry with no width and no height', function () {
		const bytes = writeIsoBox(AVC1, VIDEO_WRITERS)
		const init = writeInitSegment(video({ sampleEntry: { type: 'avc1', bytes } }))
		const tkhd = find(init, 'tkhd')

		assert.strictEqual(tkhd.width, 0)
		assert.strictEqual(tkhd.height, 0)
	})

	it('rule 5: should throw a RangeError for a handlerType other than vide and soun', function () {
		assert.throws(() => writeInitSegment(video({ handlerType: 'text' as 'vide' }), VIDEO_WRITERS), {
			name: 'RangeError',
			message: "handlerType must be 'vide' or 'soun', received text",
		})
	})

	it('rule 1: should copy a raw sample entry and need no writer', function () {
		const bytes = writeIsoBox(AVC1, VIDEO_WRITERS)
		const raw: IsoRawBox = { type: 'avc1', bytes }
		const init = writeInitSegment(video({ sampleEntry: raw, width: 1280, height: 720 }))
		const written = writeInitSegment(video(), VIDEO_WRITERS)

		assert.deepStrictEqual(init, written)
	})

	it('rule 1: should call the writer of the sample entry and the writers of its child boxes', function () {
		const calls: string[] = []
		const init = writeInitSegment(video(), {
			writers: {
				avc1: (cursor, box) => {
					calls.push(box.type)
					writeAvc1(cursor, box)
				},
				avcC: (cursor, box) => {
					calls.push(box.type)
					writeAvcC(cursor, box)
				},
			},
		})

		assert.deepStrictEqual(calls, ['avc1', 'avcC'])
		assert.deepStrictEqual(find(init, 'avcC').sequenceParameterSets, [SPS])
	})

	it('rule 1: should throw the Error of writeChildBoxes if the map has no writer for the sample entry', function () {
		assert.throws(() => writeInitSegment(video()), {
			name: 'Error',
			message: 'No writer found for box type: avc1',
		})
		assert.throws(() => writeInitSegment(video(), { writers: { avc1: writeAvc1 } }), {
			name: 'Error',
			message: 'No writer found for box type: avcC',
		})
	})

	it('rule 2: should not test that a raw box is a sample entry of the handler type', function () {
		const bytes = writeIsoBox(MP4A, AUDIO_WRITERS)
		const init = writeInitSegment(video({ sampleEntry: { type: 'mp4a', bytes } }))

		assert.strictEqual(find(init, 'hdlr').handlerType, 'vide')
		assert.ok(find(init, 'mp4a'))
	})

	it('rule 3: should write 0 in the three duration fields', function () {
		const init = writeInitSegment(video(), VIDEO_WRITERS)

		assert.strictEqual(find(init, 'mvhd').duration, 0)
		assert.strictEqual(find(init, 'tkhd').duration, 0)
		assert.strictEqual(find(init, 'mdhd').duration, 0)
	})

	it('rule 4: should write the stts, stsc, stsz, and stco boxes with no entry', function () {
		const init = writeInitSegment(video(), VIDEO_WRITERS)
		const stsz = find(init, 'stsz')

		assert.deepStrictEqual(find(init, 'stts').entries, [])
		assert.deepStrictEqual(find(init, 'stsc').entries, [])
		assert.strictEqual(stsz.sampleSize, 0)
		assert.deepStrictEqual(stsz.entrySize, [])
		assert.deepStrictEqual(find(init, 'stco').chunkOffset, [])
	})

	const RANGES: [field: 'trackId' | 'timescale', value: number, max: number, min: number][] = [
		['trackId', 0, 0xfffffffe, 1],
		['trackId', 0xffffffff, 0xfffffffe, 1],
		['trackId', 1.5, 0xfffffffe, 1],
		['trackId', NaN, 0xfffffffe, 1],
		['timescale', 0, 0xffffffff, 1],
		['timescale', 2 ** 32, 0xffffffff, 1],
		['timescale', -1, 0xffffffff, 1],
	]

	for (const [field, value, max, min] of RANGES) {
		it(`rule 5: should throw a RangeError for the ${field} ${value}`, function () {
			assert.throws(() => writeInitSegment(video({ [field]: value }), VIDEO_WRITERS), {
				name: 'RangeError',
				message: `${field} must be an integer from ${min} to ${max}, received ${value}`,
			})
		})
	}

	it('rule 5: should write the limits of trackId and timescale', function () {
		const init = writeInitSegment(
			video({ trackId: 0xfffffffe, timescale: 0xffffffff }),
			VIDEO_WRITERS,
		)

		assert.strictEqual(find(init, 'tkhd').trackId, 0xfffffffe)
		assert.strictEqual(find(init, 'mvhd').nextTrackId, 0xffffffff)
		assert.strictEqual(find(init, 'mdhd').timescale, 0xffffffff)
		assert.strictEqual(
			writeInitSegment(video({ trackId: 1, timescale: 1 }), VIDEO_WRITERS).length,
			init.length,
		)
	})

	it('rule 6: should return a copy with the exact size', function () {
		const init = writeInitSegment(video(), VIDEO_WRITERS)
		const view = new DataView(init.buffer)
		const ftypSize = view.getUint32(0)
		const moovSize = view.getUint32(ftypSize)

		assert.strictEqual(init.length, ftypSize + moovSize)
		assert.strictEqual(init.byteOffset, 0)
		assert.strictEqual(init.byteLength, init.buffer.byteLength)
	})

	it('rule 6: should return the exact size for an initialization segment of more than 1024 bytes', function () {
		const bytes = new Uint8Array(5000)

		new DataView(bytes.buffer).setUint32(0, 5000)
		bytes.set([0x61, 0x76, 0x63, 0x31], 4)

		const init = writeInitSegment(video({ sampleEntry: { type: 'avc1', bytes } }))

		assert.ok(init.length > 5000)
		assert.strictEqual(init.byteLength, init.buffer.byteLength)
	})

	it('rule 8: should write the brand iso6 by default', function () {
		const ftyp = find(writeInitSegment(video(), VIDEO_WRITERS), 'ftyp')

		assert.strictEqual(ftyp.majorBrand, 'iso6')
		assert.strictEqual(ftyp.minorVersion, 0)
		assert.deepStrictEqual(ftyp.compatibleBrands, ['iso6'])
	})

	it('rule 8: should write a list with the major brand as the default of compatibleBrands', function () {
		const ftyp = find(writeInitSegment(video({ majorBrand: 'iso5' }), VIDEO_WRITERS), 'ftyp')

		assert.strictEqual(ftyp.majorBrand, 'iso5')
		assert.deepStrictEqual(ftyp.compatibleBrands, ['iso5'])
	})

	it('rule 8: should write the brands of the track', function () {
		const init = writeInitSegment(
			video({ majorBrand: 'cmfc', compatibleBrands: ['iso6', 'cmfc', 'dash'] }),
			VIDEO_WRITERS,
		)
		const ftyp = find(init, 'ftyp')

		assert.strictEqual(ftyp.majorBrand, 'cmfc')
		assert.deepStrictEqual(ftyp.compatibleBrands, ['iso6', 'cmfc', 'dash'])
		assert.deepStrictEqual(
			find(writeInitSegment(video({ compatibleBrands: [] }), VIDEO_WRITERS), 'ftyp')
				.compatibleBrands,
			[],
		)
	})

	it('rule 8: should write a compatibleBrands list with no major brand as it is', function () {
		const init = writeInitSegment(
			video({ majorBrand: 'cmfc', compatibleBrands: ['iso6'] }),
			VIDEO_WRITERS,
		)

		assert.deepStrictEqual(find(init, 'ftyp').compatibleBrands, ['iso6'])
	})

	for (const brand of ['isom', 'avc1', 'iso2', 'iso3', 'iso4']) {
		it(`rule 9: should throw a RangeError for the brand ${brand}`, function () {
			const message = `brand must be a brand other than isom, avc1, iso2, iso3, and iso4, received ${brand}`

			assert.throws(() => writeInitSegment(video({ majorBrand: brand }), VIDEO_WRITERS), {
				name: 'RangeError',
				message,
			})
			assert.throws(
				() => writeInitSegment(video({ compatibleBrands: ['iso6', brand] }), VIDEO_WRITERS),
				{ name: 'RangeError', message },
			)
		})
	}

	it('rule 9: should accept the brand iso5', function () {
		assert.ok(writeInitSegment(video({ compatibleBrands: ['iso5', 'iso6'] }), VIDEO_WRITERS))
	})

	it('rule 10: should write the pssh boxes in order after the mvex box', function () {
		const raw: IsoRawBox = {
			type: 'pssh',
			bytes: writeIsoBox({ ...PSSH, data: new Uint8Array([9]) }, { writers: { pssh: writePssh } }),
		}
		const init = writeInitSegment(video({ pssh: [PSSH, raw] }), {
			writers: { ...VIDEO_WRITERS.writers, pssh: writePssh },
		})
		const moov = find(init, 'moov')
		const children = moov.boxes.map(box => box.type)
		const pssh = moov.boxes.filter(box => isIsoBoxType('pssh', box))

		assert.deepStrictEqual(children, ['mvhd', 'trak', 'mvex', 'pssh', 'pssh'])
		assert.deepStrictEqual(
			pssh.map(box => box.data),
			[new Uint8Array([1, 2, 3]), new Uint8Array([9])],
		)
	})

	it('rule 10: should copy a raw pssh box and need no writer', function () {
		const bytes = writeIsoBox(PSSH, { writers: { pssh: writePssh } })
		const init = writeInitSegment(video({ pssh: [{ type: 'pssh', bytes }] }), VIDEO_WRITERS)

		assert.deepStrictEqual(init.subarray(init.length - bytes.length), bytes)
	})

	it('rule 10: should throw the Error of writeChildBoxes for a pssh box with no writer', function () {
		assert.throws(() => writeInitSegment(video({ pssh: [PSSH] }), VIDEO_WRITERS), {
			name: 'Error',
			message: 'No writer found for box type: pssh',
		})
	})

	it('rule 10: should not test that a raw box is a pssh box', function () {
		const free = new Uint8Array([0, 0, 0, 8, 0x66, 0x72, 0x65, 0x65])
		const init = writeInitSegment(video({ pssh: [{ type: 'free', bytes: free }] }), VIDEO_WRITERS)

		assert.deepStrictEqual(init.subarray(init.length - 8), free)
	})

	it('rule 10: should write no pssh box for an absent or empty list', function () {
		const none = writeInitSegment(video(), VIDEO_WRITERS)
		const empty = writeInitSegment(video({ pssh: [] }), VIDEO_WRITERS)

		assert.deepStrictEqual(empty, none)
		assert.deepStrictEqual(
			find(none, 'moov').boxes.map(box => box.type),
			['mvhd', 'trak', 'mvex'],
		)
	})
})

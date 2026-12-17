---
status: draft
---

# RFC: Segment writers and codec configuration boxes

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-11 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, in release 3.0.0. The default configurations read `avcC` and `esds` as box objects. One compiler error is possible. See [Compatibility](#compatibility). |
| **Issue** | None yet |

## Summary

The package gets two groups of exports.

- `writeInitSegment` writes an initialization segment: `ftyp`, then `moov` with one `trak`. `writeMediaSegment` writes a media segment: `moof`, then `mdat`, from a list of samples.
- `readAvcC`, `writeAvcC`, `readEsds`, and `writeEsds` read and write the codec configuration boxes `avcC` and `esds`.

```ts
import {
	encodeSampleFlags,
	writeAvc1,
	writeAvcC,
	writeInitSegment,
	writeMediaSegment,
	type AvcConfigurationBox,
} from '@svta/cml-iso-bmff'

declare const sps: Uint8Array
declare const pps: Uint8Array
// The NAL units of two video frames, with no start code and no length field.
declare const keyFrame: Uint8Array[]
declare const nextFrame: Uint8Array[]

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
	{ writers: { avc1: writeAvc1, avcC: writeAvcC } },
)

const media = writeMediaSegment({
	trackId: 1,
	sequenceNumber: 1,
	baseMediaDecodeTime: 900000,
	nalUnitLengthSize: 4,
	samples: [
		{
			sampleDuration: 3000,
			sampleFlags: encodeSampleFlags({ sampleDependsOn: 2 }),
			data: keyFrame,
		},
		{
			sampleDuration: 3000,
			sampleFlags: encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 }),
			sampleCompositionTimeOffset: 3000,
			data: nextFrame,
		},
	],
})
```

Each segment writer returns a `Uint8Array<ArrayBuffer>` that owns its buffer. The input types have no field of a transport format, such as MPEG-2 TS. The boxes `hvcC`, `dac3`, and `dec3` are a later addition.

No one read ISO/IEC 14496-15, 14496-14, or 14496-1 for this RFC. The reference software of MPEG is the source for the layouts of `avcC` and `esds`. [Specification sources](#specification-sources) lists each fact.

## Motivation

The package writes each box of a segment, and it has no export that writes a segment. A caller of `writeIsoBoxes` must do three tasks with its own code:

1. **Build the tree of an initialization segment.** The tree has 21 boxes and the sample entry. Most of the values are constants.
2. **Calculate `data_offset` of the `trun` box.** The value is the size of the `moof` box plus 8. The caller needs the size of the `moof` box before the write.
3. **Write the codec configuration box.** The package has no type, no reader, and no writer for `avcC` or `esds`. `readIsoBoxes` returns each of the two boxes as a raw box.

### Planned callers

| Caller | Code today | Exports of this RFC that can replace the code | Not in this RFC |
|---|---|---|---|
| `@svta/cml-transmux` | None. Its [RFC](https://github.com/streaming-video-technology-alliance/common-media-library/pull/826) waits for these exports. | All six functions | `hvcC`, `dac3`, and `dec3`, for its second release |
| hls.js | `src/remux/mp4-generator.ts`, 1,302 lines | `writeInitSegment`, `writeMediaSegment`, `writeAvcC`, `writeEsds` | `hvcC`, `dac3`, the `.mp3` sample entry, `sdtp` |
| Shaka Player | `lib/util/mp4_generator.js`, 1,465 lines | `writeInitSegment`, `writeMediaSegment`, `writeAvcC`, `writeEsds` | `hvcC`, `av1C`, `vpcC`, `dvcC`, `dvvC`, `dac3`, `dec3`, `dOps`, `dfLa`, the `.mp3` sample entry, `sdtp`, `sinf` |
| dash.js | `src/mss/MssFragmentMoovProcessor.js`, 657 lines, for Smooth Streaming | `writeInitSegment`, `writeAvcC`, `writeEsds` | The duration of the stream, the language of the `mdhd` box, the `isom` brand |
| moq-playa | `decoderSpecificInfo` in `packages/locmaf/src/frame.ts` | `readEsds` | The media segment of `packages/locmaf/src/reconstruct.ts` |

The maintainer ruled on 2026-12-11 that the segment writers belong in this package. `@svta/cml-transmux` is the first caller, and its first release waits for these exports.

The author did not ask the maintainers of hls.js, Shaka Player, dash.js, or moq-playa. The table shows the code of each project that has the same task.

moq-playa builds its media segment with a layout that its draft defines. That layout differs from the layout of this RFC. See [Prior art](#prior-art). moq-playa also keeps its own reader for an `esds` box that `EsdBox` cannot hold.

## Guide-level explanation

### Write an initialization segment

Pass one track, and pass the writers of its sample entry. The example in [Summary](#summary) writes a video track. This example writes an audio track:

```ts
import { writeEsds, writeInitSegment, writeMp4a, type EsdBox } from '@svta/cml-iso-bmff'

const esds: EsdBox = {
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
	// The AudioSpecificConfig of AAC-LC with 48 kHz and 2 channels.
	decoderSpecificInfo: new Uint8Array([0x11, 0x90]),
}

const init = writeInitSegment(
	{
		trackId: 1,
		timescale: 48000,
		handlerType: 'soun',
		sampleEntry: {
			type: 'mp4a',
			dataReferenceIndex: 1,
			channelCount: 2,
			sampleSize: 16,
			sampleRate: 48000,
			boxes: [esds],
		},
	},
	{ writers: { mp4a: writeMp4a, esds: writeEsds } },
)
```

`writeInitSegment` writes every other box of the tree. The `writers` map needs only the writer of the sample entry and the writers of its child boxes.

The `ftyp` box has the brand `iso6`. Pass `majorBrand` and `compatibleBrands` for another list of brands.

A sample entry or a child box can be a raw box. A caller that has the bytes of an `avcC` box passes `{ type: 'avcC', bytes }` and needs no writer for that box.

For a protected track, pass the `pssh` boxes in `pssh`. `writeInitSegment` writes the boxes at the end of the `moov` box. A raw `pssh` box needs no writer.

### Write a media segment

A sample has a duration, flags, and data. `sampleCompositionTimeOffset` is the composition time minus the decode time. The value can be negative, and the default is 0.

`data` is one byte array or a list of byte arrays. The writer copies each byte array one time, into the `mdat` box.

If every sample has the same duration, size, or flags, the writer stores that value one time in the `tfhd` box.

With `nalUnitLengthSize`, the writer writes the length of each byte array before that byte array. A demuxer can then pass each NAL unit as a view of its input. For audio, pass each frame as `data` and omit `nalUnitLengthSize`.

The writer keeps no state. The caller supplies `sequenceNumber` and `baseMediaDecodeTime` for each media segment.

### Read a codec configuration box

Register the reader of the box, the reader of its sample entry, and `readStsd`:

```ts
import { findIsoBox, isIsoBoxType, readEsds, readIsoBoxes, readMp4a, readStsd } from '@svta/cml-iso-bmff'

declare const init: Uint8Array

const boxes = readIsoBoxes(init, { readers: { stsd: readStsd, mp4a: readMp4a, esds: readEsds } })
const esds = findIsoBox(boxes, box => isIsoBoxType('esds', box))
const audioSpecificConfig = esds?.decoderSpecificInfo
```

`createDefaultReaderConfig` has all three readers.

moq-playa reads these bytes for the `description` of a WebCodecs decoder.

## Reference-level explanation

### Exports

| Export | Kind | Purpose |
|---|---|---|
| `writeInitSegment` | function | Write `ftyp` and `moov` for one track |
| `writeMediaSegment` | function | Write `moof` and `mdat` for a list of samples |
| `InitSegmentTrack` | type | The input of `writeInitSegment` |
| `MediaSegment`, `MediaSegmentSample` | type | The input of `writeMediaSegment` |
| `readAvcC`, `writeAvcC` | function | Read and write an `avcC` box |
| `AvcConfigurationBox` | type | The fields of an `avcC` box |
| `readEsds`, `writeEsds` | function | Read and write an `esds` box |
| `EsdBox` | type | The fields of an `esds` box |

`IsoBuiltInBoxMap` gets the keys `avcC` and `esds`. `createDefaultReaderConfig` gets `readAvcC` and `readEsds`. `createDefaultWriterConfig` gets `writeAvcC` and `writeEsds`. See [Compatibility](#compatibility).

### Segment types

```ts
type InitSegmentTrack = {
	/** The `track_ID`. An integer from 1 to 2^32 - 2. */
	trackId: number
	/** The timescale of the `mvhd` box and the `mdhd` box. An integer from 1 to 2^32 - 1. */
	timescale: number
	/** The `major_brand` of the `ftyp` box. The default is `iso6`. */
	majorBrand?: string
	/** The `compatible_brands` of the `ftyp` box. The default is a list with the major brand. */
	compatibleBrands?: readonly string[]
	/** The `pssh` boxes of the `moov` box, in order. The default is no `pssh` box. */
	pssh?: readonly (ProtectionSystemSpecificHeaderBox | IsoRawBox)[]
} & (
	| {
		handlerType: 'vide'
		sampleEntry: VisualSampleEntry<VisualSampleEntryType, IsoInt64> | IsoRawBox
		/** The `width` of the `tkhd` box. The default is the `width` of the sample entry, or 0 for a raw box. */
		width?: number
		/** The `height` of the `tkhd` box. The default is the `height` of the sample entry, or 0 for a raw box. */
		height?: number
	}
	| {
		handlerType: 'soun'
		sampleEntry: AudioSampleEntry<AudioSampleEntryType, IsoInt64> | IsoRawBox
	}
)

type MediaSegment = {
	/** The `track_ID` of the `tfhd` box. An integer from 1 to 2^32 - 1. */
	trackId: number
	/** The `sequence_number` of the `mfhd` box. An integer from 0 to 2^32 - 1. */
	sequenceNumber: number
	/** The decode time of the first sample, in timescale units. An integer from 0 to 2^53 - 1. */
	baseMediaDecodeTime: number
	/** The size in bytes of the length field that the writer writes before each byte array of `data`. */
	nalUnitLengthSize?: 1 | 2 | 4
	samples: readonly MediaSegmentSample[]
}

type MediaSegmentSample = {
	sampleDuration: number
	/** The sample flags of clause 8.8.3.1. `encodeSampleFlags` returns the number. */
	sampleFlags: number
	/** The composition time minus the decode time. A signed 32-bit integer. The default is 0. */
	sampleCompositionTimeOffset?: number
	/** The bytes of the sample, as one byte array or as a list of byte arrays in order. */
	data: Uint8Array | readonly Uint8Array[]
}

function writeInitSegment(track: InitSegmentTrack, config?: IsoBoxWriteConfig): Uint8Array<ArrayBuffer>
function writeMediaSegment(segment: MediaSegment): Uint8Array<ArrayBuffer>
```

The field names of a sample are the field names of `TrackRunSample`. The size of a sample is not a field. The writer calculates the size from `data`.

### The initialization segment

| Box | Values |
|---|---|
| `ftyp` | `major_brand` is `majorBrand`. `minor_version` is 0. `compatible_brands` is `compatibleBrands`. |
| `mvhd` | Version 0. `creation_time` and `modification_time` are 0. `timescale` of the track. `duration` is 0. `next_track_ID` is `trackId` + 1. |
| `tkhd` | Version 0. The flags are 0x000007: `track_enabled`, `track_in_movie`, and `track_in_preview` of clause 8.3.2.3. `creation_time` and `modification_time` are 0. `duration` is 0. `volume` is 1 for audio and 0 for video. |
| `mdhd` | Version 0. `creation_time` and `modification_time` are 0. `timescale` of the track. `duration` is 0. `language` is `und`. |
| `hdlr` | `handler_type` is `handlerType`. `name` is an empty string. |
| `vmhd` or `smhd` | The default values of ISO/IEC 14496-12. `handlerType` selects the box. |
| `dinf`, `dref`, `url ` | One `url ` box with the flags 0x000001. The media data is in the same file. |
| `stsd` | The sample entry |
| `stts`, `stsc`, `stsz`, `stco` | No entry |
| `mvex`, `trex` | `default_sample_description_index` is 1. The other default values are 0. |
| `pssh` | The boxes of `pssh`, after the `mvex` box. If the list is absent or empty, the `moov` box has no `pssh` box. |

Rules:

1. `writeInitSegment` handles the sample entry by the rules of `writeChildBoxes`. The function copies a raw box. For any other sample entry, the function calls the writer in `config.writers`. If the map has no writer for the type, the function throws the `Error` of `writeChildBoxes`.
2. The function does not test that a raw box is a sample entry of the handler type.
3. The three `duration` fields are 0, because the `moov` box has no sample. Clauses 7.5.1, 7.5.4, and 7.5.5 of ISO/IEC 23000-19:2020 give the same value for a CMAF track. The caller has no input for a duration.
4. The `stts`, `stsc`, `stsz`, and `stco` boxes have no entry. Clause 8.5.1.1 of ISO/IEC 14496-12:2026 requires the `stsc`, `stsz`, and `stco` boxes for a track that references data. Clause 8.6.1.2.1 marks the `stts` box as mandatory.
5. The function throws a `RangeError` for a `trackId` or a `timescale` outside its range. The message has the format of the other writers. The function also throws a `RangeError` for a `handlerType` other than `vide` and `soun`.
6. The function writes into a write cursor and returns a copy with the exact size, as `writeIsoBoxes` does.
7. The function needs `TextEncoder`, as `writeHdlr` does.
8. The default of `majorBrand` is `iso6`. The default of `compatibleBrands` is a list with the major brand. The function does not add the major brand to a list of the caller. Clause 4.3 of ISO/IEC 14496-12:2026 says that the major brand "should be repeated" in the list.
9. The function throws a `RangeError` if a brand is `isom`, `avc1`, `iso2`, `iso3`, or `iso4`. `writeMediaSegment` sets the `default-base-is-moof` flag. Clause 8.8.7.1 of ISO/IEC 14496-12:2026 forbids that flag with these five brands.
10. The function handles each box of `pssh` by rule 1. The function does not test that a raw box is a `pssh` box. Clause 8.1.1 of ISO/IEC 23001-7:2016 names the `moov` box as a container of the `pssh` box. Table 3 of ISO/IEC 23000-19:2020 lists the `pssh` box after the `mvex` box.

### The media segment

| Box | Values |
|---|---|
| `mfhd` | `sequence_number` is `sequenceNumber`. |
| `tfhd` | The flags have 0x020000, `default-base-is-moof`. `track_ID` is `trackId`. One default value for each field that is equal in every sample. |
| `tfdt` | Version 1. `baseMediaDecodeTime` as 64 bits. |
| `trun` | Version 1. `data_offset` is the size of the `moof` box plus 8. One field for each value that the `tfhd` box does not have. |
| `mdat` | The data of each sample, in the order of `samples` |

The `moof` box has one `traf` box, and the `traf` box has one `trun` box. The function writes no `sdtp` box. The table shows the box that has each value of a sample.

| Value | `tfhd` box | `trun` box |
|---|---|---|
| Duration | `default_sample_duration`, if every sample has the same duration | `sample_duration` of each sample, in every other case |
| Size | `default_sample_size`, if every sample has the same size | `sample_size` of each sample, in every other case |
| Flags | `default_sample_flags`, if every sample has the same flags, or only the first sample differs | `first_sample_flags`, if only the first sample differs. `sample_flags` of each sample, in every other case. |
| Composition time offset | Never | The signed `sample_composition_time_offset` of each sample, if one sample has an offset other than 0 |

Rules:

1. The size of a sample is the total length of its byte arrays. With `nalUnitLengthSize`, the size also includes one length field for each byte array.
2. With `nalUnitLengthSize`, the function throws a `RangeError` for a byte array that is too long for the length field.
3. The function throws a `RangeError` for a `baseMediaDecodeTime` that is not an integer from 0 to 2^53 - 1.
4. The function throws a `RangeError` for any other value that does not fit its field. The message has the format of the other writers.
5. The function throws a `RangeError` for an `mdat` box of more than 2^32 - 1 bytes. The function does not write `largesize`.
6. An empty `samples` list is valid. The `tfhd` box then has no default value. The `trun` box has `sample_count` 0 and the flags 0x000001. The `mdat` box has no payload.
7. The function reads every sample first. That pass calculates the size of each sample and selects the fields. The size of the `moof` box is `88 + 4 * d + 4 * f + 4 * n * samples.length` bytes. `d` is the number of default values in the `tfhd` box. `f` is 1 if the `trun` box has `first_sample_flags`. `n` is the number of fields for each sample. The media segment has 8 more bytes for the header of the `mdat` box, plus the payload.
8. The function then calls `createIsoBoxWriteCursor` with that size as `capacity`, and returns `bytes` of the cursor. The media segment is one allocation.
9. The function throws a `RangeError` for a `trackId` that is not an integer from 1 to 2^32 - 1. Clause 8.2.2.3 of ISO/IEC 14496-12:2026 says that zero is not a valid `track_ID` value.
10. The function throws a `RangeError` for a `nalUnitLengthSize` other than 1, 2, 4, and `undefined`. The value 0 throws.
11. The function checks `trackId`, `sequenceNumber`, `baseMediaDecodeTime`, and `nalUnitLengthSize` before the allocation. Each of these messages names the field. A sample field that does not fit throws from its field function, after the allocation. That message names no field and no sample.

### Rules for both segment writers

1. The result owns its buffer. `byteOffset` is 0, and `byteLength` is the length of the buffer. A caller in a Worker can transfer the buffer.
2. The result shares no memory with the input. Neither function changes its input, and neither function keeps state.
3. Every 64-bit value is a `number`. Neither function calls `BigInt` or a `DataView` method for `bigint` values.
4. Neither function writes log output.

### The `avcC` box

```ts
type AvcConfigurationBox = {
	type: 'avcC'
	configurationVersion: number
	avcProfileIndication: number
	profileCompatibility: number
	avcLevelIndication: number
	/** 0 to 3. The length field of each NAL unit in a sample has this number of bytes plus 1. */
	lengthSizeMinusOne: number
	/** At most 31 NAL units of at most 65,535 bytes each. */
	sequenceParameterSets: Uint8Array[]
	/** At most 255 NAL units of at most 65,535 bytes each. */
	pictureParameterSets: Uint8Array[]
	chromaFormat?: number
	bitDepthLumaMinus8?: number
	bitDepthChromaMinus8?: number
	sequenceParameterSetExts?: Uint8Array[]
}

function readAvcC(cursor: IsoBoxReadCursor<IsoInt64>): AvcConfigurationBox | undefined
function writeAvcC(cursor: IsoBoxWriteCursor, box: AvcConfigurationBox): void
```

Rules:

1. `readAvcC` returns `undefined` if `configurationVersion` is not 1. The functions that read a list of boxes then keep the box as a raw box. The [unknown box version RFC](iso-bmff-unknown-box-version.md) has the same rule for a full box.
2. Each parameter set of the result is a view of the input.
3. `readAvcC` reads the last four fields only if the box has bytes after the picture parameter sets. If the box has no such bytes, the four fields are `undefined`. That rule applies to every profile. Both hls.js and Shaka Player write a High profile box with no such fields.
4. `writeAvcC` writes the last four fields only if `chromaFormat` is not `undefined`, for every profile. The two bit depth fields are then required. The default of `sequenceParameterSetExts` is an empty list.
5. `writeAvcC` does not test `avcProfileIndication`. The reference software of MPEG writes the four fields for the profiles 100, 110, 122, and 144. Three test files of the package have a High profile box with no last four fields. A read and then a write of such a box gives the same bytes.
6. `writeAvcC` throws a `RangeError` for a value that does not fit its field, and for a list that is too long for its count field.
7. Neither function reads the content of a parameter set. The caller supplies the profile fields and the level field.
8. `readAvcC` returns `undefined` if the box has bytes after its last field. The functions that read a list of boxes then keep the box as a raw box, with every byte.
9. `writeAvcC` writes 1 in each reserved bit, as the reference software of MPEG does. `readAvcC` accepts both values of a reserved bit and does not return it.
10. `readAvcC` throws a `RangeError` if a field passes the end of the box. Every field function of the package has that rule.

A read and then a write can change the reserved bits. No other byte changes.

### The `esds` box

```ts
type EsdBox = FullBox & {
	type: 'esds'
	esId: number
	/** 0 to 31. */
	streamPriority: number
	objectTypeIndication: number
	/** 0 to 63. */
	streamType: number
	/** 0 or 1. The default of the writer is 0. */
	upStream?: number
	bufferSizeDb: number
	maxBitrate: number
	avgBitrate: number
	/** The payload of the DecoderSpecificInfo descriptor. For AAC, the bytes are the AudioSpecificConfig. */
	decoderSpecificInfo?: Uint8Array
	/** 1 to 4. The number of bytes of each descriptor length field. With no field, the writer writes the fewest bytes. */
	descriptorLengthSize?: number
}

function readEsds(cursor: IsoBoxReadCursor<IsoInt64>): EsdBox | undefined
function writeEsds(cursor: IsoBoxWriteCursor, box: EsdBox): void
```

The box holds one ES_Descriptor. The ES_Descriptor holds one DecoderConfigDescriptor and one SLConfigDescriptor. The DecoderConfigDescriptor can hold one DecoderSpecificInfo.

Rules:

1. `readEsds` returns `undefined` for a version other than 0.
2. `readEsds` returns `undefined` for a box that `EsdBox` cannot hold. The functions that read a list of boxes then keep the box as a raw box, with every byte. A caller that needs `decoderSpecificInfo` of such a box reads the raw bytes.
3. `EsdBox` cannot hold these boxes:
   - An ES_Descriptor with the flag for a dependent stream, for a URL, or for an OCR stream
   - A descriptor other than the four descriptors of this section
   - An SLConfigDescriptor that is missing or has a value other than 2
   - Descriptors in an order other than the order that `writeEsds` writes
   - A byte after the last descriptor
   - A descriptor length that does not match the content of the descriptor, or a length field of more than 4 bytes
   - A length field with more bytes than its value needs, in a box with length fields of different sizes
4. `readEsds` accepts a length field of 1 to 4 bytes. `readEsds` sets `descriptorLengthSize` only if a length field has more bytes than its value needs. Every length field then has that size, by rule 3. `writeEsds` writes each length field with `descriptorLengthSize` bytes. With no `descriptorLengthSize`, `writeEsds` writes the fewest bytes.
5. `decoderSpecificInfo` of the result is a view of the input.
6. `writeEsds` writes an SLConfigDescriptor with the value 2. The reference software of MPEG names that value `SLConfigPredefinedMP4`.
7. `writeEsds` throws a `RangeError` for a value that does not fit its field. The largest `decoderSpecificInfo` has 2^28 - 30 bytes. A longer one needs a length field of more than 4 bytes.
8. Neither function reads the content of `decoderSpecificInfo`.
9. `writeEsds` writes 1 for the reserved bit of the DecoderConfigDescriptor. `readEsds` accepts both values of that bit and does not return it.
10. `readEsds` throws a `RangeError` if a fixed field passes the end of the box. Every field function of the package has that rule. A box with no ES_Descriptor is not such a case, and neither is an ES_Descriptor length that passes the end of the box. `readEsds` returns `undefined` for both, by rule 2.
11. `writeEsds` throws a `RangeError` if `descriptorLengthSize` is not an integer from 1 to 4. `writeEsds` also throws if the length of the ES_Descriptor does not fit a length field of that size.

A read and then a write can change the reserved bit. No other byte changes.

### Specification sources

| Document | Local copy | Use in this RFC |
|---|---|---|
| ISO/IEC 14496-12:2026 | Yes | Clauses 8.2.2.3, 8.3.2.3, 8.5.1.1, 8.6.1.2.1, 8.8.1, 8.8.3.1, 8.8.5, 8.8.7.1, 8.8.8, 8.8.12, and E.9 |
| ISO/IEC 23000-19:2020 (CMAF) | Yes | Clauses 7.5.1, 7.5.4, 7.5.5, 7.5.16, 7.5.17, and 7.7.3 |
| ISO/IEC 14496-15 (`avcC`) | No | Not read |
| ISO/IEC 14496-14 (`esds`) | No | Not read |
| ISO/IEC 14496-1 (descriptors) | No | Not read |
| Reference software of MPEG, `MPEGGroup/isobmff`, commit 689ac096a | Public | `VCConfigAtom.c` for `avcC`. `ESDAtom.c` and the descriptor files for `esds`. |
| Conformance repository of MPEG, `MPEGGroup/FileFormatConformance` | Public | The class name `AVCConfigurationBox` |

The maintainer ruled on 2026-12-14 that the reference software is the source for the layouts of `avcC` and `esds`. No one checked a fact of this table against the three documents.

| Fact | Source |
|---|---|
| The fields of `avcC` from `configurationVersion` to the picture parameter sets | `VCConfigAtom.c`, and the writers of hls.js and Shaka Player |
| The last four fields of `avcC`, and the profiles that have them | `VCConfigAtom.c` reads and writes the fields for the profiles 100, 110, 122, and 144. FFmpeg writes the fields for every profile other than 66, 77, and 88. |
| The valid values of `lengthSizeMinusOne` | `VCConfigAtom.c` reads two bits and accepts each value from 0 to 3 |
| The class name of the `esds` box, for the type name `EsdBox` | `ESDAtom.c` names the box `ESD`. The conformance repository has no box list for ISO/IEC 14496-14. |
| The fields and the tags of the four descriptors | `MP4ESDescriptor.c`, `MP4DecoderConfigDescriptor.c`, and `MP4Descriptors.h` |
| The descriptor length, with 7 bits in each byte | `MP4Descriptors.c` reads each byte until a byte has no high bit. `BaseDescriptor.c` always writes 4 bytes. The writer of hls.js writes 1 byte. |
| The SLConfigDescriptor value 2 | `MP4Descriptors.h` names the value `SLConfigPredefinedMP4` |
| Other descriptors that an ES_Descriptor can hold | `MP4ESDescriptor.c` has a case for six more tags. The file keeps any other tag as an extension descriptor. `EsdBox` holds none of them. |
| Other descriptors that a DecoderConfigDescriptor can hold | `MP4DecoderConfigDescriptor.c` reads one more descriptor and keeps it only with the tag 5 |
| The order of the descriptors in an ES_Descriptor | `MP4ESDescriptor.c` accepts any order. `readEsds` accepts one order. |
| The reserved bits of `avcC` | `VCConfigAtom.c` writes 1 in each reserved bit |
| The reserved bit of the DecoderConfigDescriptor | The reference software, hls.js, and FFmpeg write 1. The reader of the reference software ignores the bit. See [Unresolved questions](#unresolved-questions), question 12. |

### Compatibility

- Every function is new. No existing function changes its signature.
- One existing type changes. `IsoBuiltInBoxMap` gets the keys `avcC` and `esds`, and the types that use that map change with it.
- `readIsoBoxes` with `createDefaultReaderConfig` returns `avcC` and `esds` as box objects with fields. Every earlier release returns each of the two boxes as a raw box. Code that reads `bytes` of such a box must change. The migration guide of release 3.0.0 has a section for the change.
- A box that `readAvcC` or `readEsds` cannot hold stays a raw box.
- `writeIsoBoxes` with `createDefaultWriterConfig` writes a box object of the type `avcC` or `esds`. A raw box of these types is still a copy of its bytes.
- `isIsoBoxType('avcC', box)` and `isIsoBoxType('esds', box)` now compile.
- An adopter can have `avcC` or `esds` in `IsoCustomBoxMap` today. That adopter gets the compiler error TS2322 on the reader of that key. A box object of that type gets the same error. A test with the compiler showed the error. The adopter then removes the key.
- The author found no such key in moq-playa or in the other CML packages.

### Costs

The first table is older than the trial build. The table shows the size of the existing exports that one implementation of a new function calls, in bytes. No number includes the code of the new function. [Trial build](#trial-build) has the size of each new function.

| Existing exports | Minified | gzip |
|---|---|---|
| A. The box writers of the initialization segment | 7,101 | 2,675 |
| B. Row A with `writeAvc1` | 7,646 | 2,855 |
| C. Row A with `writeMp4a` | 7,354 | 2,741 |
| D. Row A with `writeVisualSampleEntry` and `writeAudioSampleEntry` | 7,878 | 2,897 |
| E. The box writers of the media segment | 4,159 | 1,839 |
| F. The field functions of the media segment | 2,741 | 1,224 |

- Method: `vp pack --minify` with the ESM format, and `@svta/cml-utils` external. The gzip level is 9. The source is the build of commit 775727560. Each entry file has one `export` line with the names of its row.
- Row A: `writeIsoBoxes` and the writers of `ftyp`, `mvhd`, `tkhd`, `mdhd`, `hdlr`, `vmhd`, `smhd`, `dref`, `url `, `stsd`, `stts`, `stsc`, `stsz`, `stco`, and `trex`.
- Row E: `createIsoBoxWriteCursor`, `writeChildBoxes`, `beginIsoBox`, `endIsoBox`, `writeBytes`, `writeUint32`, and the writers of `mfhd`, `tfhd`, `tfdt`, and `trun`.
- Row F: `createIsoBoxWriteCursor`, `beginIsoBox`, `beginIsoFullBox`, `endIsoBox`, `writeBytes`, `writeUint32`, `writeInt32`, and `writeWideUint`.
- Rows E and F are two implementations of `writeMediaSegment`. The implementation of row E builds box objects and calls the box writers. The implementation of row F writes each field at the write cursor.
- The `pssh` input adds no export to row A. The caller passes a raw box, or adds `writePssh` to `config.writers`.
- A bundle that imports none of the new exports and no default configuration does not change.

The trial build gives the size of each default configuration, before and after the four new functions. The method is the method of the first table, and the count does not include the source map comment.

| Export | Minified before | Minified after | gzip before | gzip after |
|---|---|---|---|---|
| `createDefaultReaderConfig` | 14,936 | 16,485 | 4,986 | 5,557 |
| `createDefaultWriterConfig` | 15,893 | 17,429 | 5,206 | 5,804 |

A prototype of `writeMediaSegment` gives the next two tables. The prototype is not part of this RFC. Each size includes the existing exports of row F.

| Prototype | Minified | gzip |
|---|---|---|
| Four fields for each sample in the `trun` box | 3,900 | 1,681 |
| Default values in the `tfhd` box, the layout of this RFC | 4,364 | 1,877 |
| Both layouts, with a caller option | 4,757 | 1,977 |
| Default values, and `trun` version 0 unless an offset is negative | 4,414 | 1,891 |

| Input | Four fields, microseconds | Default values, microseconds | Size of the output |
|---|---|---|---|
| Video, 180 samples, 0.9 MB | 61.3 | 60.6 | 1,428 bytes smaller with default values |
| Audio, 281 samples, 115 kB | 15.2 | 15.0 | 3,364 bytes smaller with default values |

- Method of the time measurement: Node 24 on Apple silicon. Each number is the median of five processes. No measurement ran on Chrome 53 or on a TV.

### Trial build

The trial build is the implementation at commit 1bf2a2822. The measurements ran on 2026-12-16 and 2026-12-17. `writeMediaSegment` writes each field at the write cursor, as in row F of [Costs](#costs).

#### Bundle size

| Export | Minified | gzip |
|---|---|---|
| `writeInitSegment` | 8,178 | 3,055 |
| `writeMediaSegment` | 4,411 | 1,951 |
| `readAvcC` | 976 | 533 |
| `writeAvcC` | 2,470 | 1,147 |
| `readEsds` | 1,445 | 752 |
| `writeEsds` | 2,830 | 1,349 |

- Method: the method of [Costs](#costs). The count does not include the source map comment.
- Each number includes the existing exports that the function calls.

#### Time for one media segment

The table shows the median in microseconds. The video input has 180 samples and 1,760,515 bytes. The audio input has 281 samples and 83,541 bytes.

| Input | Variant | Node 24 | Chrome 53 | TV |
|---|---|---|---|---|
| Video | `writeMediaSegment`, one array for each NAL unit | 100.3 | 768 | 3,779 |
| Video | `writeMediaSegment`, one array for each sample | 95.9 | 711 | 3,928 |
| Video | `MP4.moof` of hls.js and its `mdat` loop | 104.0 | 688 | 4,404 |
| Video | `segmentData` of Shaka Player | 97.8 | 628 | 4,005 |
| Audio | `writeMediaSegment`, one array for each frame | 13.7 | 148 | 224 |
| Audio | `MP4.moof` of hls.js and its `mdat` loop | 23.6 | 95 | 304 |
| Audio | `segmentData` of Shaka Player | 19.3 | 59 | 258 |

- Node 24 runs on Apple silicon. The TV is an LG webOS 22 TV with Chrome 87. Chrome 53 is Electron 1.4.16, an x86-64 program that runs under Rosetta 2 on the same Apple silicon machine.
- Node and the TV: no video difference is outside the range of the runs. For audio, `writeMediaSegment` is the fastest variant.
- Chrome 53: `writeMediaSegment` is the slowest variant for both inputs, and no two ranges overlap.
- The `% 1` integer test of `writeBytes` is the cause of most of that difference. V8 5.3 computes the remainder with the x87 instruction `fprem` on x86-64, and Rosetta 2 emulates that instruction. One test takes about 200 ns there. In Node 24, the test has no cost that the measurement shows.
- A build with `Math.floor` in place of `% 1` takes 87 microseconds for the audio input and 690 for the video input on Chrome 53. No device with Chrome 53 was measured. See question 26.
- On Node, `writeMediaSegment` allocates `ArrayBuffer` memory equal to its result. Both players allocate about 10 kB more for video and about 18 kB more for audio.
- The hls.js variant is a copy of the `mdat` loop of its remuxer in the test code, with no timestamp code. Both players write an `sdtp` box and four fields for each sample.

#### Playback

Each target plays five cases through Media Source Extensions:

1. Video with audio.
2. Video with one array for each NAL unit.
3. Video with one array for each sample.
4. Audio.
5. A High profile `avcC` box with no last four fields.

| Target | Result |
|---|---|
| Chrome 159, headless | The five cases play |
| Firefox 162, headless | The five cases play |
| Safari 27.2 | The five cases play, after one click on the page |
| Chrome 53 (Electron 1.4.16) | The five cases play |
| LG webOS 22 TV (Chrome 87) | The five cases play |

- Every target rejects a segment with a wrong `data_offset`, with a decode error.
- Each initialization segment has the brand `iso6` and the duration 0. No segment has an `sdtp` box. Each video segment has 46 to 49 samples with a negative composition offset.
- The video source with B-frames has the Main profile and 180x144 pixels. The High profile source has no B-frames and 0.5 seconds.
- No source has an `avcC` box with the last four fields.
- The video element is muted in Safari. The audio case there proves that playback time reaches the end, and does not prove that sound came out.

#### `readAvcC` and `readEsds` against a second parser

The second parser is `mp4dump` of Bento4 1.6.0.0. The first set of files is the conformance files of MPEG for the file format, release r20250529. The second set is the MP4 test files of this package, of Shaka Player, of hls.js, and of dash.js.

| Measure | Conformance files | Test files |
|---|---|---|
| Files, unique | 224 | 155 |
| `avcC` boxes | 33 | 36 |
| `esds` boxes | 73 | 23 |
| Boxes that a reader returns as `undefined` | 0 | 0 |
| Fields that differ | 0 | 0 |
| Boxes with different bytes after a write | 1 | 1 |

- Each of the two boxes with different bytes has 0 in a reserved bit of `avcC`, and `writeAvcC` writes 1.
- `mp4dump` does not print the last four fields of `avcC`. These fields are in 13 boxes of the conformance files and in 7 boxes of the test files. All 20 boxes have the same bytes after a write.
- `mp4dump` shows no box for 5 of the 106 boxes of the conformance files. No field of these 5 boxes is compared.
- The box tree of the default configuration has 66 of the 106 boxes. The other 40 boxes are in a box that the default configuration does not read, such as an `mp4s` or `mp4v` sample entry. The comparison found those 40 boxes by a search of the file bytes.

## Drawbacks

- **The package fixes a layout for the first time.** Every other writer writes the box that the caller describes. A later change of the tree changes the output of every caller.
- **Three documents are not read.** The reference software can differ from the documents. A wrong fact in [Specification sources](#specification-sources) can change a type after the first release.
- **hls.js and Shaka Player may not adopt the exports.** Each has a generator that works.
- **A caller cannot write the brands of hls.js or Shaka Player.** Both write `isom` and `avc1`, and `writeInitSegment` throws for these brands. dash.js writes `isom` as a compatible brand.
- **`writeAvcC` writes a High profile box with no last four fields.** The reference software of MPEG has no such box.
- **The default configurations grow.** Every caller of a default configuration gets the four new functions. [Costs](#costs) has the sizes.
- **Release 3.0.0 gets one more breaking change.** [Compatibility](#compatibility) has the change of the default configurations.
- **The sample entry of a video track is long.** The caller writes six fields that have the same value in most files.
- **`readEsds` returns no fields for some valid boxes.** A caller that needs `decoderSpecificInfo` of such a box must read the raw box. moq-playa keeps its own reader for that case.
- **The API grows.** The API report gets 11 exports. [Exports](#exports) lists them.

## Rationale and alternatives

### Why the segment writers are in this package

The maintainer ruled on this question on 2026-12-11. A segment writer has no TS concept, and a caller with its own samples needs no demuxer. The package also holds the write cursor and the box writers that a segment writer needs.

### Why the tree is fixed

A fixed tree has a size that the function can calculate before the write. The function then allocates one buffer and has the value of `data_offset`. Both hls.js and Shaka Player calculate `data_offset` before the write, from constant box sizes and the sample count.

A caller that needs another tree calls `writeIsoBoxes` with its own boxes.

### Why the `pssh` boxes are an input

Two planned callers write `pssh` boxes in the `moov` box: Shaka Player and dash.js. Without the input, each caller builds the whole tree with `writeIsoBoxes` for these boxes alone.

The input does not change the fixed tree. The position is fixed. The sample entry already has the same rule for a raw box and for a writer. `writeInitSegment` imports no writer for the `pssh` box.

### Why the caller passes the sample entry as a box

The alternative is a track with flat fields, such as `sampleEntryType`, `width`, `height`, and `channelCount`. `writeInitSegment` then builds the sample entry, and the call is shorter.

With flat fields, `writeInitSegment` imports both generic writers of sample entries. With a box, the caller imports one writer. The table compares rows B, C, and D of [Costs](#costs), as minified bytes.

| Caller | Sample entry as a box | Flat fields |
|---|---|---|
| Video only | 7,646 | 7,878 |
| Audio only | 7,354 | 7,878 |

A box also accepts a raw box, a protected sample entry, and any child box. The existing types check the fields of the entry. See [Unresolved questions](#unresolved-questions), question 4.

### Why `tfdt` and `trun` always have version 1

One version needs no test of the values. At a 90 kHz timescale, a `tfdt` box of version 0 holds about 13 hours. A `trun` box of version 0 cannot hold a composition time before the decode time.

Annex E.9 of ISO/IEC 14496-12:2026 requires support for the `tfdt` box and for `trun` version 1 under the `iso6` brand. Both hls.js and Shaka Player write `tfdt` with version 1 for every track. Both write `trun` with version 1 for video and version 0 for audio.

Clause 7.7.3 of ISO/IEC 23000-19:2020 requires `trun` version 1 for a video track with the `cmf2` brand. The clause excludes a video track in a CMAF track file. Clause 7.5.17 allows both versions with the `cmfc` brand. A caller that adds `cmf2` to the brands therefore needs version 1 for video.

### Why the `tfhd` box has the default values

The alternative writes four fields for each sample in the `trun` box, as hls.js and Shaka Player do. With default values, the output is smaller and the bundle is larger. The time is equal within 2 percent in Node. [Costs](#costs) has the numbers of a prototype for both layouts.

Clause 7.7.3 of ISO/IEC 23000-19:2020 requires these values in the `tfhd` box or the `trun` box of each chunk. Both layouts follow that rule. moq-playa also writes default values in the `tfhd` box.

### Why `default-base-is-moof` and the `iso6` brand

Clause 7.5.16 of ISO/IEC 23000-19:2020 requires the `default-base-is-moof` flag for a CMAF track. Clause 8.8.7.1 of ISO/IEC 14496-12:2026 forbids the flag with a brand earlier than `iso5`. Note 2 of that clause names `isom`, `avc1`, `iso2`, `iso3`, and `iso4`. Annex E.9 lists the `tfdt` box under the `iso6` brand. So the default brand is `iso6`, and `writeInitSegment` throws for the five brands.

For a `moof` box with one `traf` box, the data origin is the same with and without the flag. Table 6 of clause 8.8.7.1 shows both cases. An option for the flag is therefore possible, and that option adds a second layout. `writeMediaSegment` does not get the brands, so only `writeInitSegment` can check them.

Both hls.js and Shaka Player write the brands `isom` and `avc1`, and neither sets the flag. This RFC does not state that the output is a CMAF track. The writer adds no CMAF brand. A caller adds `cmfc` or `cmf2` with `compatibleBrands`.

### Why the writer writes the NAL unit lengths

A demuxer has each NAL unit as a view of its input. Without the option, the demuxer must copy each sample into a new byte array with the length fields. The writer then copies the sample again. With the option, each byte of a sample is copied one time.

### Why the sample flags are a number

The [flag names RFC](iso-bmff-flag-names.md) keeps every sample flags field as a number and adds `encodeSampleFlags`. `sampleFlags` is required, because the value 0 marks a sync sample. A video caller that omits the flags then marks every frame as a sync sample.

### Why the codec configuration boxes are in this package

A sample entry of `avc1` needs an `avcC` box, and a sample entry of `mp4a` needs an `esds` box. A caller with no TS code also reads them: moq-playa reads the `esds` box of an initialization segment that a sender made.

The package reads no content of a parameter set and no content of an AudioSpecificConfig. That syntax belongs to the codec, and the parser of a codec belongs to the caller.

### Rejected alternatives

| Alternative | Reason |
|---|---|
| A factory that keeps the sequence number and the decode time | The caller has both values. A writer with no state has no reset. |
| `moof` and `mdat` as two results, as in hls.js | Two allocations. `appendBuffer` takes one buffer. |
| A write cursor as the first parameter, as the box writers have | The caller sets the capacity. A wrong capacity grows the buffer and copies it. The result is then a view with unused bytes. |
| `sync: boolean` in place of `sampleFlags` | The sample flags have seven fields. The flag names RFC kept the number. |
| `writeAvcC` reads the profile and the level from the SPS | The package then has a parser of H.264 syntax. |
| The payload of `avcC` as bytes only, as in Shaka Player | A raw box does that today. A caller that builds the box needs the fields. |
| The codec configuration boxes in `@svta/cml-transmux` | A caller with no TS code needs them too. |
| Fields for every descriptor of ISO/IEC 14496-1 in `EsdBox` | No surveyed code reads or writes them, and the document is not read. |
| `readEsds` returns the known fields of every box | A read and then a write drops the other descriptors, with no error. |
| `trun` version 0 unless an offset is negative, as in moq-playa | Clause 7.7.3 of CMAF forbids version 0 for `cmf2` video outside a CMAF track file. The bundle is larger. |
| A duration of the track as input | The `moov` box has no sample. CMAF puts a known duration in the `mehd` box. |
| All 1s for the three duration fields | Clause 7.5.4 of CMAF requires 0 in the `tkhd` box. |
| An `sdtp` box in the `traf` box | The sample flags hold the same four values. |
| An option for the `default-base-is-moof` flag | A second layout, and no check that the two calls agree. |
| `writeAvcC` throws for a High profile box with no last four fields | Three test files of the package have such a box. A read and then a write of such a file then throws with the default configurations. |
| `writeEsds` always writes the fewest bytes for a length field | Three test files of the package have longer length fields. The box then gets shorter. In a file with the `moov` box before the `mdat` box, the chunk offsets are then wrong. |
| A list of any other boxes for the `moov` box | The tree is then not fixed. `writeIsoBoxes` writes such a tree today. |
| The new readers and writers outside the default configurations | Every other built-in reader of a box with no child box is in `createDefaultReaderConfig`. A later change of the default configurations needs release 4.0.0. |
| The exports in release 3.1.0 | The default configurations then cannot change before release 4.0.0. |

## Prior art

| Library | Initialization segment | Media segment | Codec configuration |
|---|---|---|---|
| hls.js | `MP4.initSegment(tracks)`. Each box is its own `Uint8Array`, and the parent copies it. | `MP4.moof`, and an `mdat` buffer in the remuxer. Two results. | Writes the bytes of `avcC` and `esds` inside the sample entry |
| Shaka Player | `initSegment()` of `Mp4Generator`, with the same method for each box | `segmentData()`. One buffer for the `moof` and `mdat` boxes of every stream. | Takes the payload of `avcC` from its transmuxer. Writes `esds` from a template. |
| dash.js | `MssFragmentMoovProcessor`, for Smooth Streaming. One track, with `pssh` boxes at the end of the `moov` box. | None. The code changes the `moof` box of the sender. | Writes the bytes of `avcC` and `esds` |
| moq-playa | None. The sender supplies it. | `buildCanonicalChunk`. One buffer of the exact size. | Reads `decoderSpecificInfo` of `esds` with its own descriptor reader |

Designs that this RFC takes:

- The exact size before the write, then one buffer (moq-playa).
- The data of a sample stays a view until the one copy into the result (Shaka Player, for audio).
- `tfdt` with version 1 for every track (all three).
- Default values in the `tfhd` box (moq-playa).

Differences:

- Both hls.js and Shaka Player write an `sdtp` box in the `traf` box. The box is in hls.js since its first commit in 2015. Shaka Player has the box since 2023. Neither file states the reason. The sample flags hold the same four values. This RFC writes no `sdtp` box.
- Both hls.js and Shaka Player write four fields for each sample in the `trun` box. This RFC writes default values in the `tfhd` box.
- Shaka Player writes the duration of the stream in the `mvhd`, `tkhd`, and `mdhd` boxes. The generator of hls.js writes the duration of the track. For a missing duration, the generator uses 0xFFFFFFFF seconds, in timescale units. dash.js writes the duration of the period, and all 1s for a live stream. This RFC writes 0.
- Shaka Player and dash.js write the language of the stream in the `mdhd` box. hls.js writes `und`, as this RFC does.
- Shaka Player and dash.js write the `pssh` boxes after the `mvex` box. This RFC writes the boxes at the same position.
- hls.js writes `btrt` and `pasp` boxes in the `avc1` entry. With this RFC, the caller adds such a box to `boxes` of the sample entry, as a raw box.
- moq-playa writes the layout of `draft-einarsson-moq-locmaf-01`, section 15. `writeMediaSegment` does not write that layout. The draft requires that layout for conformance tests and not for playback. The layout differs in five points:
  - A default value is absent if it is equal to the default of the `trex` box.
  - The `trun` box has version 0 unless an offset is negative. The draft states no reason.
  - `sequence_number` is 0.
  - Boxes of the sender are before the `moof` box.
  - An encrypted track has the `saiz`, `saio`, and `senc` boxes.

## Unresolved questions

The maintainer decided questions 3 and 4 on 2026-12-11, and questions 1, 2, and 5 to 12 on 2026-12-14. The maintainer decided question 14 on 2026-12-16. The trial build raised questions 15 to 25, and the maintainer decided them on 2026-12-16. On that date the maintainer also decided question 13 and changed the decisions of questions 2, 5, and 6. The measurements of the trial build raised question 26, and the maintainer decided it on 2026-12-17.

1. **Who reads the three documents?** No one has a copy of ISO/IEC 14496-15, 14496-14, or 14496-1. **Decision:** the reference software of MPEG is the source. The RFC keeps the statement that no one read the documents. The acceptance does not wait for a reader.
2. **Does `writeAvcC` throw for a High profile with no last four fields?** Neither hls.js nor Shaka Player writes such fields for any profile. **Decision:** no. `writeAvcC` writes the last four fields only if `chromaFormat` is not `undefined`, for every profile. `readAvcC` accepts such a box. The first decision was a throw for the profiles 100, 110, 122, and 144. Three test files of the package have such a box, and the default configurations must write them.
3. **Which brands does the `ftyp` box have?** Both hls.js and Shaka Player write `isom` and `avc1`. **Decision:** the brands are a caller option, and the default is `iso6`. `writeInitSegment` throws for a brand earlier than `iso5`, and the flag of the `tfhd` box has no option.
4. **Is the sample entry a box, or does the track have flat fields?** **Decision:** a box.
5. **Do the default configurations get the new readers and writers?** **Decision:** yes, in release 3.0.0. The first decision was no. Question 13 has the reason.
6. **Which release has the exports?** **Decision:** 3.0.0. The first decision was 3.1.0. The first release of `@svta/cml-transmux` waits for release 3.0.0.
7. **Are the names correct?** `writeInitializationSegment` is the alternative with no abbreviation. **Decision:** `writeInitSegment`, `writeMediaSegment`, `nalUnitLengthSize`, and `EsdBox` stay. `@svta/cml-c2pa` already exports `InitSegmentValidation`.
8. **Does `readEsds` read a box with other descriptors?** **Decision:** no. Such a box stays a raw box.
9. **Does the `trun` box always have four fields for each sample?** **Decision:** no. The `tfhd` box has a default value for each field that is equal in every sample. The `trun` box always has version 1.
10. **Does a target need the `sdtp` box?** **Decision:** the writer writes no `sdtp` box. **Result:** such a segment plays on the five targets of the trial build.
11. **Is an unknown duration 0 or all 1s?** **Decision:** 0, with no input for a duration.
12. **Which value has the reserved bit of the DecoderConfigDescriptor?** The reference software of MPEG, hls.js, and FFmpeg write 1. **Decision:** `writeEsds` writes 1, and `readEsds` accepts both values.
13. **Does the next major release add the new readers and writers to the default configurations?** That change removes the exception of question 5. Code that reads `bytes` of an `avcC` box then breaks. **Decision:** yes. Release 3.0.0 is that release, because it is not published yet.
14. **Does `writeInitSegment` write `pssh` boxes?** Shaka Player and dash.js write `pssh` boxes in the `moov` box. **Decision:** yes, from an optional list on the track.
15. **What does `readEsds` do with descriptors in another order, a byte after the last descriptor, or a length that does not match?** A scan of 267 local files found 16 different `esds` boxes, and none has such a case. **Decision:** `readEsds` returns `undefined`, so the box stays a raw box.
16. **What does `readAvcC` do with bytes after the last field?** The same scan found 27 different `avcC` boxes, and none has such bytes. **Decision:** `readAvcC` returns `undefined`.
17. **What does a reader do with a box that ends inside a field?** **Decision:** the reader throws a `RangeError`, as every field function of the package does. A length that does not match returns `undefined`, by question 15.
18. **Which value have the reserved bits of `avcC`?** One of the 27 `avcC` boxes of the scan has a reserved bit of 0. **Decision:** `writeAvcC` writes 1, and `readAvcC` accepts both values.
19. **Which value have `creation_time` and `modification_time`?** dash.js writes 0, and hls.js writes the constants 2 and 3. **Decision:** 0. The caller has no input for a time, so two calls give equal bytes.
20. **What does `writeInitSegment` do with a `handlerType` that the type excludes?** With no check, the function writes the audio layout and no error. **Decision:** the function throws a `RangeError`.
21. **What does `writeMediaSegment` do with a `nalUnitLengthSize` that the type excludes?** **Decision:** the function throws a `RangeError`. The value 0 also throws.
22. **Which range has `trackId` of a media segment?** A caller can write a media segment for an initialization segment of another writer. **Decision:** 1 to 2^32 - 1. The standard forbids 0, and the upper limit is the limit of the field.
23. **Which fields does an error message name?** The box writers of the package name no field. A check of each sample field costs three checks for each sample. **Decision:** the message names a field of the segment. A sample field keeps the message of its field function.
24. **What does `writeInitSegment` do with a `compatibleBrands` list that has no major brand?** The standard says "should be repeated" and has no "shall". **Decision:** the function writes the list as it is.
25. **Does a read and then a write of an `esds` box keep the size of its length fields?** Three test files of the package have length fields of 3 or 4 bytes for a small value. **Decision:** yes. `EsdBox` gets the optional field `descriptorLengthSize`.
26. **Does the `% 1` integer test of `writeBytes` change?** The test is slow on Chrome 53 under Rosetta 2. See [Trial build](#trial-build). **Decision:** no. The test stays. No device with Chrome 53 was measured.

## Future possibilities

- `hvcC`, `dac3`, and `dec3`, with the same rules. The second release of `@svta/cml-transmux` needs them.
- An initialization segment with more than one track. `writeInitSegment` can accept a list of tracks with no breaking change. The brands then need a place outside the track.
- The boxes of an encrypted fragment: `senc`, `saiz`, and `saio`. [Issue 830](https://github.com/streaming-video-technology-alliance/common-media-library/issues/830) proposes readers and writers for the three boxes.
- Boxes before the `moof` box: `styp`, `sidx`, `emsg`, and `prft`.
- A duration of the track in an `mehd` box.
- A language for the `mdhd` box.
- A text track, with the `sthd` box.
- An option for the `sdtp` box, if a target needs the box.
- An option for the `default-base-is-moof` flag, if a target needs a brand earlier than `iso5`.
- Fields in `EsdBox` for the other descriptors and for the three optional fields of the ES_Descriptor.

## Final Decision

Pending review.

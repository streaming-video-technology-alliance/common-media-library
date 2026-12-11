---
status: draft
---

# RFC: Segment writers and codec configuration boxes

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-11 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | No. See [Compatibility](#compatibility). |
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

No one read ISO/IEC 14496-15, 14496-14, or 14496-1 for this RFC. [Specification sources](#specification-sources) lists each fact that needs a check.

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
| Shaka Player | `lib/util/mp4_generator.js`, 1,482 lines | `writeInitSegment`, `writeMediaSegment`, `writeAvcC`, `writeEsds` | `hvcC`, `dac3`, `dec3`, `dOps`, `sdtp`, `pssh` in `moov` |
| moq-playa | `decoderSpecificInfo` in `packages/locmaf/src/frame.ts` | `readEsds` | The media segment of `packages/locmaf/src/reconstruct.ts` |

The maintainer ruled on 2026-12-11 that the segment writers belong in this package. `@svta/cml-transmux` is the first caller, and its first release waits for these exports.

The author did not ask the maintainers of hls.js, Shaka Player, or moq-playa. The table shows the code of each project that has the same task.

moq-playa builds its media segment with a layout that its draft defines. That layout differs from the layout of this RFC. See [Prior art](#prior-art).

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

A sample entry or a child box can be a raw box. A caller that has the bytes of an `avcC` box passes `{ type: 'avcC', bytes }` and needs no writer for that box.

### Write a media segment

A sample has a duration, flags, and data. `sampleCompositionTimeOffset` is the composition time minus the decode time. The value can be negative, and the default is 0.

`data` is one byte array or a list of byte arrays. The writer copies each byte array one time, into the `mdat` box.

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

`IsoBuiltInBoxMap` gets the keys `avcC` and `esds`. `createDefaultReaderConfig` and `createDefaultWriterConfig` do not change. See [Compatibility](#compatibility).

### Segment types

```ts
type InitSegmentTrack = {
	/** The `track_ID`. An integer from 1 to 2^32 - 2. */
	trackId: number
	/** The timescale of the `mvhd` box and the `mdhd` box. An integer from 1 to 2^32 - 1. */
	timescale: number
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
	/** The `track_ID` of the `tfhd` box. */
	trackId: number
	/** The `sequence_number` of the `mfhd` box. */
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
| `ftyp` | `major_brand` is `iso6`. `minor_version` is 0. `compatible_brands` has `iso6`. |
| `mvhd` | Version 0. `timescale` of the track. `duration` is 0. `next_track_ID` is `trackId` + 1. |
| `tkhd` | Version 0. The flags are 0x000007, the three track flags of clause 8.3.2.3. `duration` is 0. `volume` is 1 for audio and 0 for video. |
| `mdhd` | Version 0. `timescale` of the track. `duration` is 0. `language` is `und`. |
| `hdlr` | `handler_type` is `handlerType`. `name` is an empty string. |
| `vmhd` or `smhd` | The default values of ISO/IEC 14496-12. `handlerType` selects the box. |
| `dinf`, `dref`, `url ` | One `url ` box with the flags 0x000001. The media data is in the same file. |
| `stsd` | The sample entry |
| `stts`, `stsc`, `stsz`, `stco` | No entry |
| `mvex`, `trex` | `default_sample_description_index` is 1. The other default values are 0. |

Rules:

1. `writeInitSegment` handles the sample entry by the rules of `writeChildBoxes`. The function copies a raw box. For any other sample entry, the function calls the writer in `config.writers`. If the map has no writer for the type, the function throws the `Error` of `writeChildBoxes`.
2. The function does not test that a raw box is a sample entry of the handler type.
3. The three `duration` fields are 0, because the `moov` box has no sample. Clauses 7.5.1, 7.5.4, and 7.5.5 of ISO/IEC 23000-19:2020 give the same value for a CMAF track. See [Unresolved questions](#unresolved-questions), question 11.
4. The `stts`, `stsc`, `stsz`, and `stco` boxes have no entry. Clause 8.5.1.1 of ISO/IEC 14496-12:2026 requires the `stsc`, `stsz`, and `stco` boxes for a track that references data.
5. The function throws a `RangeError` for a `trackId` or a `timescale` outside its range. The message has the format of the other writers.
6. The function writes into a write cursor and returns a copy with the exact size, as `writeIsoBoxes` does.
7. The function needs `TextEncoder`, as `writeHdlr` does.

### The media segment

| Box | Values |
|---|---|
| `mfhd` | `sequence_number` is `sequenceNumber`. |
| `tfhd` | The flags are 0x020000, `default-base-is-moof`. `track_ID` is `trackId`. No other field. |
| `tfdt` | Version 1. `baseMediaDecodeTime` as 64 bits. |
| `trun` | Version 1. The flags are 0x000F01. `data_offset` is the size of the `moof` box plus 8. |
| `mdat` | The data of each sample, in the order of `samples` |

The `moof` box has one `traf` box, and the `traf` box has one `trun` box. The `trun` box has four fields for each sample: the duration, the size, the flags, and the signed composition time offset.

Rules:

1. The size of a sample is the total length of its byte arrays. With `nalUnitLengthSize`, the size also includes one length field for each byte array.
2. With `nalUnitLengthSize`, the function throws a `RangeError` for a byte array that is too long for the length field.
3. The function throws a `RangeError` for a `baseMediaDecodeTime` that is not an integer from 0 to 2^53 - 1.
4. The function throws a `RangeError` for any other value that does not fit its field. The message has the format of the other writers.
5. The function throws a `RangeError` for an `mdat` box of more than 2^32 - 1 bytes. The function does not write `largesize`.
6. An empty `samples` list is valid. The `trun` box then has `sample_count` 0, and the `mdat` box has no payload.
7. The function calculates the size of the media segment first. The size is `96 + 16 * samples.length` bytes plus the bytes of the `mdat` payload.
8. The function then calls `createIsoBoxWriteCursor` with that size as `capacity`, and returns `bytes` of the cursor. The media segment is one allocation.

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
3. `readAvcC` reads the last four fields only if the box has bytes after the picture parameter sets. If the box has no such bytes, the four fields are `undefined`.
4. `writeAvcC` writes the last four fields only if `chromaFormat` is not `undefined`.
5. `writeAvcC` throws a `RangeError` for a value that does not fit its field, and for a list that is too long for its count field.
6. Neither function reads the content of a parameter set. The caller supplies the profile fields and the level field.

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
}

function readEsds(cursor: IsoBoxReadCursor<IsoInt64>): EsdBox | undefined
function writeEsds(cursor: IsoBoxWriteCursor, box: EsdBox): void
```

The box holds one ES_Descriptor. The ES_Descriptor holds one DecoderConfigDescriptor and one SLConfigDescriptor. The DecoderConfigDescriptor can hold one DecoderSpecificInfo.

Rules:

1. `readEsds` returns `undefined` for a version other than 0.
2. `readEsds` returns `undefined` for a box that `EsdBox` cannot hold. The functions that read a list of boxes then keep the box as a raw box, with every byte.
3. `EsdBox` cannot hold these boxes:
   - An ES_Descriptor with the flag for a dependent stream, for a URL, or for an OCR stream
   - A descriptor other than the four descriptors of this section
   - An SLConfigDescriptor that is missing or has a value other than 2
4. `readEsds` accepts a descriptor length of 1 to 4 bytes. `writeEsds` writes the shortest length.
5. `decoderSpecificInfo` of the result is a view of the input.
6. `writeEsds` writes an SLConfigDescriptor with the value 2, as hls.js does.
7. `writeEsds` throws a `RangeError` for a value that does not fit its field.
8. Neither function reads the content of `decoderSpecificInfo`.

A read and then a write can change the length fields of the descriptors. No other byte changes.

### Specification sources

| Document | Local copy | Use in this RFC |
|---|---|---|
| ISO/IEC 14496-12:2026 | Yes | Clauses 8.2.2.3, 8.3.2.3, 8.5.1.1, 8.8.1, 8.8.3.1, 8.8.5, 8.8.7.1, 8.8.8, 8.8.12, and E.9 |
| ISO/IEC 23000-19:2020 (CMAF) | Yes | Clauses 7.5.1, 7.5.4, 7.5.5, and 7.5.16 |
| ISO/IEC 14496-15 (`avcC`) | No | Not read |
| ISO/IEC 14496-14 (`esds`) | No | Not read |
| ISO/IEC 14496-1 (descriptors) | No | Not read |

The layouts of `avcC` and `esds` in this RFC come from the code of the surveyed libraries. These facts need a check against the documents before the status changes to `accepted`:

| Fact | Source today |
|---|---|
| The fields of `avcC` from `configurationVersion` to the picture parameter sets | The writers of hls.js and Shaka Player |
| The last four fields of `avcC`, and the profiles that have them | No surveyed code writes or reads them. The author wrote the fields from memory. |
| The valid values of `lengthSizeMinusOne` | Both writers use the value 3 |
| The class name of the `esds` box, for the type name `EsdBox` | None |
| The fields and the tags of the three descriptors | The writer of hls.js and the reader of moq-playa |
| The descriptor length of 1 to 4 bytes, with 7 bits in each byte | The reader of moq-playa, which names ISO/IEC 14496-1 clause 8.3.3 |
| The SLConfigDescriptor value 2 | The writer of hls.js |
| Other descriptors that a DecoderConfigDescriptor can hold | None |

### Compatibility

- Every export is new. No existing export changes its signature or its result.
- `readIsoBoxes` with `createDefaultReaderConfig` still returns `avcC` and `esds` as raw boxes.
- `isIsoBoxType('avcC', box)` and `isIsoBoxType('esds', box)` now compile.
- An adopter can have `avcC` or `esds` in `IsoCustomBoxMap` today. The new keys of `IsoBuiltInBoxMap` then change the type of that key in `IsoBoxMap`. This RFC did not test that case with the compiler.

### Costs

This RFC has no implementation. The table shows the size of the existing exports that one implementation of a new function calls, in bytes. No number includes the code of the new function.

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
- A bundle that imports none of the new exports does not change.

### Trial build

The Final Decision needs these measurements.

| Measurement | Method |
|---|---|
| Bundle size of each new function | The method of [Costs](#costs), for both implementations of rows E and F |
| Time and allocated bytes for one media segment | The trial build, `MP4.moof` of hls.js, and `segmentData` of Shaka Player. Node, Chrome 53, and an LG webOS TV. |
| The output plays | Chrome, Firefox, Safari, Chrome 53, and the TV. The test includes the `iso6` brand and a segment with no `sdtp` box. |
| `readAvcC` and `readEsds` return the correct fields | The conformance files of MPEG for the file format, against the output of a second parser |

## Drawbacks

- **The package fixes a layout for the first time.** Every other writer writes the box that the caller describes. A later change of the tree changes the output of every caller.
- **Three documents are not read.** A wrong fact in [Specification sources](#specification-sources) can change a type after the first release.
- **hls.js and Shaka Player may not adopt the exports.** Each has a generator that works.
- **The `trun` box has 16 bytes for each sample.** An audio segment with one duration and one set of flags needs 4 bytes for each sample.
- **The sample entry of a video track is long.** The caller writes seven fields that have the same value in most files.
- **`readEsds` returns no fields for some valid boxes.** A caller that needs `decoderSpecificInfo` of such a box must read the raw box.
- **The API grows.** The API report gets 11 exports. [Exports](#exports) lists them.

## Rationale and alternatives

### Why the segment writers are in this package

The maintainer ruled on this question on 2026-12-11. A segment writer has no TS concept, and a caller with its own samples needs no demuxer. The package also holds the write cursor and the box writers that a segment writer needs.

### Why the tree is fixed

A fixed tree has a size that the function can calculate before the write. The function then allocates one buffer and has the value of `data_offset`. Both hls.js and Shaka Player calculate `data_offset` from a sum of constant box sizes.

A caller that needs another tree calls `writeIsoBoxes` with its own boxes.

### Why the caller passes the sample entry as a box

The alternative is a track with flat fields, such as `sampleEntryType`, `width`, `height`, and `channelCount`. `writeInitSegment` then builds the sample entry, and the call is shorter.

With flat fields, `writeInitSegment` imports both generic writers of sample entries. With a box, the caller imports one writer. The table compares rows B, C, and D of [Costs](#costs), as minified bytes.

| Caller | Sample entry as a box | Flat fields |
|---|---|---|
| Video only | 7,646 | 7,878 |
| Audio only | 7,354 | 7,878 |

A box also accepts a raw box, a protected sample entry, and any child box. The existing types check the fields of the entry. See [Unresolved questions](#unresolved-questions), question 4.

### Why `tfdt` and `trun` always have version 1

One layout needs no test of the values and has one formula for the size. At a 90 kHz timescale, a `tfdt` box of version 0 holds about 13 hours. A `trun` box of version 0 cannot hold a composition time before the decode time.

Annex E.9 of ISO/IEC 14496-12:2026 requires support for the `tfdt` box and for `trun` version 1 under the `iso6` brand. Both hls.js and Shaka Player write `tfdt` with version 1 for every track. Both write `trun` with version 1 for video and version 0 for audio.

### Why `default-base-is-moof` and the `iso6` brand

Clause 7.5.16 of ISO/IEC 23000-19:2020 requires the `default-base-is-moof` flag for a CMAF track. Clause 8.8.7.1 of ISO/IEC 14496-12:2026 forbids the flag with a brand earlier than `iso5`. Annex E.9 lists the `tfdt` box under the `iso6` brand. So the `ftyp` box has `iso6` and no earlier brand.

For a `moof` box with one `traf` box, the data origin is the same with and without the flag. Table 6 of clause 8.8.7.1 shows both cases.

Both hls.js and Shaka Player write the brands `isom` and `avc1`. hls.js does not set the flag. This RFC does not state that the output is a CMAF track, and the writer does not write the `cmfc` brand.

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

## Prior art

| Library | Initialization segment | Media segment | Codec configuration |
|---|---|---|---|
| hls.js | `MP4.initSegment(tracks)`. Each box is its own `Uint8Array`, and the parent copies it. | `MP4.moof`, and an `mdat` buffer in the remuxer. Two results. | Writes the bytes of `avcC` and `esds` inside the sample entry |
| Shaka Player | `initSegment()` of `Mp4Generator`, with the same method for each box | `segmentData()`. One buffer for the `moof` and `mdat` boxes of every stream. | Takes the payload of `avcC` from its transmuxer. Writes `esds` from a template. |
| moq-playa | None. The sender supplies it. | `buildCanonicalChunk`. One buffer of the exact size. | Reads `decoderSpecificInfo` of `esds` with its own descriptor reader |

Designs that this RFC takes:

- The exact size before the write, then one buffer (moq-playa).
- The data of a sample stays a view until the one copy into the result (Shaka Player).
- `tfdt` with version 1 for every track (all three).

Differences:

- hls.js and Shaka Player write an `sdtp` box in the `traf` box. Neither file states the reason. The sample flags of the `trun` box hold the same three values. This RFC writes no `sdtp` box.
- hls.js writes `btrt` and `pasp` boxes in the `avc1` entry. With this RFC, the caller adds such a box to `boxes` of the sample entry, as a raw box.
- moq-playa writes the layout of its draft. That layout has default values in the `tfhd` box, and `trun` version 0 unless an offset is negative. That layout also has `sequence_number` 0 and the boxes of an encrypted track. `writeMediaSegment` does not write that layout.

## Unresolved questions

1. **Who reads the three documents?** [Specification sources](#specification-sources) lists eight facts with no check against ISO/IEC 14496-15, 14496-14, or 14496-1. Recommendation: a reviewer with the documents checks each fact before the status changes to `accepted`.
2. **Does `writeAvcC` throw for a High profile with no last four fields?** The answer depends on the text of ISO/IEC 14496-15. Neither hls.js nor Shaka Player writes such fields for any profile. Recommendation: decide after question 1.
3. **Which brands does the `ftyp` box have?** The proposal is `iso6` only. Both hls.js and Shaka Player write `isom` and `avc1`. No test ran on Chrome 53 or on a TV with `iso6`. Recommendation: `iso6`, if the trial build plays on every target.
4. **Is the sample entry a box, or does the track have flat fields?** [Why the caller passes the sample entry as a box](#why-the-caller-passes-the-sample-entry-as-a-box) compares the two designs. Recommendation: a box.
5. **Do the default configurations get the new readers and writers?** With the readers, `readIsoBoxes` returns typed boxes where 3.0.0 returns raw boxes. Code that reads `bytes` of an `avcC` box then breaks. Recommendation: no.
6. **Which release has the exports?** The additions break no code. The release candidate of 3.0.0 is published. Recommendation: 3.1.0. The first release of `@svta/cml-transmux` waits for it.
7. **Are the names correct?** `writeInitSegment`, `writeMediaSegment`, `nalUnitLengthSize`, and `EsdBox` are working names. `writeInitializationSegment` is the alternative with no abbreviation.
8. **Does `readEsds` read a box with other descriptors?** The proposal keeps such a box as a raw box. The alternative returns the known fields, and a write then drops the other descriptors. Recommendation: the raw box.
9. **Does the `trun` box always have four fields for each sample?** The alternative writes a default value in the `tfhd` box when every sample has the same value. That layout is smaller and needs one more pass over the samples. Recommendation: four fields in the first release.
10. **Does a target need the `sdtp` box?** Both hls.js and Shaka Player write it. Recommendation: the trial build tests a segment with no `sdtp` box on Chrome 53 and on the TV.
11. **Is an unknown duration 0 or all 1s?** Clause 8.2.2.3 of ISO/IEC 14496-12:2026 gives all 1s for a duration that cannot be determined. ISO/IEC 23000-19:2020 gives 0 for a CMAF track. hls.js sets a missing duration of a track to 0xFFFFFFFF before it writes the `tkhd` box. Recommendation: 0, if the trial build plays on every target.

## Future possibilities

- `hvcC`, `dac3`, and `dec3`, with the same rules. The second release of `@svta/cml-transmux` needs them.
- An initialization segment with more than one track. `writeInitSegment` can accept a list of tracks with no breaking change.
- The boxes of an encrypted track: `senc`, `saiz`, `saio`, and `pssh` in the `moov` box.
- Boxes before the `moof` box: `styp`, `sidx`, `emsg`, and `prft`.
- A duration of the track in an `mehd` box.
- A text track, with the `sthd` box.
- A layout with default values in the `tfhd` box.

## Final Decision

Pending review.

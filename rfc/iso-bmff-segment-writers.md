---
status: accepted
---

# RFC: Writers for fragmented MP4 segments

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-18 |
| **Revised** | 2026-12-24, with the limit of the bit depth fields in `avcC` and three checks of the segment writers. 2026-12-23, with the rulings of questions 31 to 47, the trial of a protected stream, and the merge of [pull request 832](https://github.com/streaming-video-technology-alliance/common-media-library/pull/832) |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | No function or type changes. `IsoBoxMap` gets three keys. See [Compatibility](#compatibility). |

## Summary

The package gets two functions that write a complete segment of a fragmented MP4 stream. It also gets a reader and a writer for three boxes of a sample entry.

- `writeInitSegment` writes an initialization segment: one `ftyp` box and one `moov` box.
- `writeMediaSegment` writes a media segment: one `moof` box and one `mdat` box.
- `readAvcC` and `writeAvcC` read and write the `avcC` box.
- `readEsds` and `writeEsds` read and write the `esds` box.
- `readPasp` and `writePasp` read and write the `pasp` box.

Both segment writers also write the boxes of a protected track. The caller encrypts the sample bytes. See [A protected track](#a-protected-track).

```ts
import { writeInitSegment, writeMediaSegment } from '@svta/cml-iso-bmff'

// The bytes of an `avcC` box, and the frames of one segment in decode order.
declare const avcC: Uint8Array
declare const frames: { units: Uint8Array[]; pts: number; dts: number; duration: number; sync: boolean }[]

const init = writeInitSegment({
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
})

const media = writeMediaSegment({
	sequenceNumber: 1,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: frames[0].dts,
			samples: frames.map(frame => ({
				nalUnits: frame.units,
				duration: frame.duration,
				sync: frame.sync,
				compositionTimeOffset: frame.pts - frame.dts,
			})),
		},
	],
})
```

A `SourceBuffer` takes `init` and then `media`. The functions copy each sample byte one time.

## Motivation

The package reads and writes single boxes. It has no function for a complete segment, and it has no type for `avcC`, `esds`, or `pasp`. A player that converts a stream to fragmented MP4 writes these parts with its own code.

This RFC read that code in five projects. The section [Prior art](#prior-art) has the list. Three facts repeat:

- Each project has its own writer for the boxes of an initialization segment.
- The `data_offset` field needs the size of the `moof` box. One project assembles the `moof` box two times for that size. One project adds a constant that is valid for one `traf` box only.
- The three players that convert MPEG-2 TS copy each sample byte two to four times.

`@svta/cml-transmux` is the first caller. It has the samples of a TS segment and needs both segments for Media Source Extensions (MSE).

## Requirements

### Use cases

The decision for each use case is "first release", "designed for, later release", or "out of scope".

| Number | Use case | Decision | Reason |
|---|---|---|---|
| 1 | TS and packed audio to fragmented MP4 | First release | Four callers. The first caller has every input for AVC and AAC. |
| 2 | MoQ subscriber, one LOC object for each frame | First release | One sample for each call of `writeMediaSegment`. |
| 2 | MoQ subscriber, LOCMAF object | First release | The caller sets `flags`, `defaults`, `before`, and `trunVersion`. A protected chunk also has the values of use case 6. |
| 3 | MoQ publisher, WebCodecs frames to CMAF chunks | Designed for, later release | The listed code has no caller. `writeMediaSegment` writes the chunk. The trial has no test with an encoder. |
| 4 | dash.js Smooth Streaming, initialization segment from manifest fields | First release | `writeAvcC` and `writeEsds` take the manifest fields. A protected track has a `sinf` box in `boxes` of the track, and its `pssh` boxes in `boxes` of the segment. |
| 5 | Edit of an existing segment | Out of scope | An edit reads, changes, and writes boxes. `readIsoBoxes` and `writeIsoBoxes` do that today. |
| 6 | Encrypted output | First release, for a segment with one protection state | `writeInitSegment` writes the `pssh` boxes. `writeMediaSegment` writes `senc`, `saiz`, and `saio` from two values of each sample. In the trial, four of the five targets play a protected stream. See [What a playback target requires](#what-a-playback-target-requires). |
| 7 | More codecs | Designed for, later release | The first release takes the configuration box of any codec as bytes. A type for each box comes later. |
| 8 | Timed metadata and text | Designed for, later release | No caller writes `emsg`, `wvtt`, or `stpp`. The corpus has 5, 2, and 6 of them. |
| 9 | Silent audio frames | Out of scope | A silent frame is codec data. That data belongs to the transmuxer. |
| 9 | Empty fragments | First release, for a segment with no samples | ISO/IEC 14496-12 defines the form. The flag `duration-is-empty` has a corpus count of 0 and stays outside. |
| 10 | Test files for CML and for adopters | First release, for a valid segment | An invalid segment needs box objects and `writeIsoBoxes`. |
| 11 | Read the codec configuration of an initialization segment | First release | The list of the request lacks this use case. Two callers do it. `readAvcC` and `readEsds` serve it. |

The caller code shows three more tasks. Each one is a part of use case 5:

- Remove the tracks of other types from an initialization segment.
- Keep only the first samples of a fragment.
- Add or remove the encryption boxes of a segment.

### Callers and exports

| Use case | Caller | Exports that serve it | What is missing |
|---|---|---|---|
| 1 | `@svta/cml-transmux`, hls.js, Shaka Player, mux.js | `writeInitSegment`, `writeMediaSegment`, `writeAvcC`, `writeEsds` | A field for the duration, which hls.js and Shaka Player write. A type for `btrt`. The players also write `sdtp`, and this design writes sample flags only. |
| 2, LOC | Shaka Player `loc_transmuxer.js` | `writeInitSegment`, `writeMediaSegment`, `writeAvcC` | Nothing |
| 2, LOCMAF | moq-playa `reconstruct.ts` | `writeMediaSegment` with `flags`, `defaults`, `before`, `trunVersion`, `initializationVector`, and `subsamples` | A `sample_description_index` in `tfhd`, which 0 of 37 reference chunks need. |
| 3 | None in the listed code | `writeInitSegment`, `writeMediaSegment` with `styp` and `prft` in `before` | A test with an encoder. A `cmfc` brand in the header. A check against the rules of CMAF clause 7. |
| 4 | dash.js `MssFragmentMoovProcessor.js` | `writeInitSegment` with `boxes` of the segment, `writeAvcC`, `writeEsds` | A field for the duration |
| 5 | dash.js `MssFragmentMoofProcessor.js`, hls.js `mp4-tools.ts`, Shaka Player `content_workarounds.js` | None | Out of scope |
| 6 | dash.js, Shaka Player, moq-playa | `writeInitSegment` with the entry type `encv` or `enca`, a `sinf` box in `boxes` of the track, and `boxes` of the segment. `writeMediaSegment` with `initializationVector` and `subsamples`. | A sample group for a segment with clear and protected samples. |
| 7 | hls.js, Shaka Player | `writeInitSegment` with the configuration box as bytes | Types for `hvcC`, `dac3`, `dec3`, `dOps`, and `av1C`. The entry type `.mp3` is not in `AudioSampleEntryType`. |
| 8 | None | None | `wvtt` and `stpp` sample entries, and their handler types |
| 9 | mux.js, hls.js, Shaka Player for silent frames | `writeMediaSegment` with an empty `samples` list | Out of scope for silent frames |
| 10 | moq-playa `test-support/cmaf.ts` | `writeInitSegment`, `writeMediaSegment` | Nothing for a valid segment |
| 11 | moq-playa `frame.ts`, hls.js `mp4-tools.ts` | `readAvcC`, `readEsds` | Types for the configuration boxes of other codecs |

### What a playback target requires

The source is the ISO BMFF Byte Stream Format of MSE (W3C Group Note of 2026-11-09), and a test on five targets. The Note requires the next rules, with an append error for a segment that breaks one:

- The `moov` box has an `mvex` box. `stts`, `stsc`, and `stco` have no entries.
- Each `traf` box has a `tfdt` box.
- The first `trun` box of a `traf` box has a data offset. The `tfhd` box has `default-base-is-moof`, or the `moof` box has one `traf` box with no `base-data-offset-present`.
- The `mdat` box has all the samples of the `trun` boxes.

The Note names no brand, no `tfdt` version, and no other `trun` flag. The test gives those facts. Three targets ran on a computer: Chrome 159, Firefox 162, and Safari 27.2. Chrome 53 ran under emulation. Chrome 87 ran on an LG TV, which is a device. The test ran 36 cases with the candidate code of this design.

| Item | Result |
|---|---|
| Brands | No target rejects a brand. Safari rejects a segment with no `ftyp` box. |
| `tfdt` version, `trun` version | Each target accepts 0 and 1. |
| Fields in `tfhd`, in `trun`, or in both | Each target accepts each form, also `first_sample_flags`. |
| Sample flags | Safari and Chrome 53 buffer nothing when no sample is a sync sample by its flags. |
| `avcC` with and with no bytes after the picture parameter sets | Each target accepts both forms for the High profile. |
| `esds` | Each target accepts descriptor sizes of 1 byte and of 4 bytes. |
| A segment with no samples | Safari gives an append error. The other four targets accept it. |
| Two tracks in one initialization segment | Each target accepts it. |

Safari did not play in the test, because the screen was locked. The Safari results are the appends and the buffered ranges.

A prototype of this design is on a branch that is not for a merge. The trial is the test of that prototype. The trial ran 15 more cases on the same five targets, with segments from the prototype build. Ten cases are valid segments. Five cases are negative controls. Three change the baseline: a missing segment, no `mvex` box, and a wrong data offset. Two have data that cannot decode: sample data of 0, and an `esds` box with no decoder configuration.

| Item | Result of the trial |
|---|---|
| The ten valid cases | Each one plays to the end on Chrome 159, Firefox 162, Chrome 53, and the TV. |
| The five negative controls | No target plays one of them to the end. |
| An empty `stss` box in a video track | Each target accepts it. |
| `pixelAspectRatio` 4:3 with a coded width of 320 | Each target plays. The picture width is 427 in Chrome 159 and Chrome 53, 426 in Safari, and 320 in Firefox and on the TV. |
| An `mehd` box with the duration | Each target reports that duration after the initialization segment. |
| No `mehd` box | Four targets report an infinite duration. Safari reports 0. |
| A segment with no samples | Safari gives an append error, as in the first test. |

Safari did not play in the trial, for the same reason.

After the rulings of 2026-12-21, the trial ran again with the prototype that has each of them. The run had the 15 cases and 7 more. The targets were Chrome 159, Firefox 162, Safari 27.3, the Chrome 53 engine, and the TV. The TV is the one device of the run.

| Item | Result of the second run |
|---|---|
| The 15 cases of the first run | The same result on each of the five targets |
| `flags` for each sample | Plays to the end on Chrome 159, Firefox 162, Chrome 53, and the TV |
| `defaults` in the `trex` box and for each track fragment, for video and for audio | Plays to the end on Chrome 159, Firefox 162, Chrome 53, and the TV |
| One sample for each segment, with `flags`, `defaults`, and a `prft` box in `before` | Plays to the end on Chrome 159, Firefox 162, Chrome 53, and the TV |
| `avcC` of the High profile with the four fields | Plays to the end on Chrome 159, Firefox 162, Chrome 53, and the TV |
| Negative control for `flags`: no sample is a sync sample by its flags | Safari and Chrome 53 buffer nothing. Chrome 159, Firefox 162, and the TV play to the end. |
| Negative control for `defaults`: the same segments with a `trex` box that has no defaults | No target plays to the end. |

Safari did not play in the second run. For each of the five new valid cases, Safari accepts each append and buffers the range of the other targets.

On the TV, the first video of an app launch sometimes does not start. The appends give no error, and the element stays at `readyState` 1. Each later video of a launch plays.

| First case of a launch | Launches | Launches with a video that does not start |
|---|---|---|
| The baseline, with the empty `stss` box | 44 | 12 |
| The baseline with no `stss` box | 42 | 7 |

Fisher's exact test gives p = 0.30 for the two rows. The trial does not show that the box changes the rate, and it does not exclude that. The cause is not known.

After the rulings of 2026-12-22 and 2026-12-23, the trial ran a third time, with a protected stream. The prototype of the third run has each ruling to question 46. The targets were the five targets of the second run. Question 44 requires this run.

The stream has the `cenc` scheme of CENC, clause 10.1. The video is AVC, and each sample has one subsample or more. The audio is AAC with no subsamples. The writers do not encrypt, so the script of the trial encrypts the samples. The key system is Clear Key of Encrypted Media Extensions. Each of the five targets accepts the name of that key system.

Safari decodes no protected video sample, so the table has the other four targets: Chrome 159, Firefox 162, Chrome 53, and the TV.

| Item | Result of the third run |
|---|---|
| The protected video, with `saiz`, `saio`, and `senc` | Plays to the end on the four targets |
| The same video with `trunVersion: 0` | Plays to the end on the four targets |
| The same video with an initialization vector of 16 bytes | Plays to the end on the four targets |
| The same video with a `saiz` box that has the size of each sample | Plays to the end on the four targets |
| The same video with one sample for each segment | Plays to the end on the four targets |
| The protected audio, with an initialization vector of 8 bytes and of 16 bytes | Plays to the end on the four targets |
| A `pssh` box in `boxes` of the segment | On the four targets, the `encrypted` event has the bytes of the box. |
| No `pssh` box | The four targets give no `encrypted` event. They play with a key ID from the page. |
| Control: `senc` before `saiz` and `saio` | Plays to the end on the four targets |
| Control: `senc` with no `saiz` box and no `saio` box | Chrome 53 gives an append error. Chrome 159, Firefox 162, and the TV play to the end. |
| Control: a `saio` offset that is 8 bytes too large | Chrome 53 gives an append error. Chrome 159, Firefox 162, and the TV play to the end. |
| Control: the encrypted samples with none of the three boxes, for a track with `default_Per_Sample_IV_Size` 8 | The four targets give an append error. |
| Control: no key | The four targets stop at the start. |
| Control: another key than the key of the samples | Chrome 159 and Firefox 162 give a decode error. Chrome 53 and the TV play to the end. |

A call with `nalUnits` gives the bytes of a call with `data`, for each segment of the protected video.

Safari 27.3 accepts the key, and the key status is `usable`. Safari accepts each append and buffers the range of the other targets. The video element stays at `readyState` 1, and the cause is not known. The clear video of the same stream reaches `readyState` 4. The `encrypted` event of Safari has data of the type `sinf`, and not the `pssh` box. A test of Safari with FairPlay Streaming needs a key server and the `cbcs` scheme. The trial has neither.

The third run has three limits:

- Proof that the samples decrypt exists for video on Chrome 159, Firefox 162, and Chrome 53. It exists for audio on Chrome 159 and Firefox 162. The proof is a decode error for another key, or a picture that is equal to the clear picture.
- On the TV, a stream with another key also plays to the end, and a canvas gets no picture. The run shows that the TV accepts the boxes. It does not show that the TV decrypts the samples.
- No target ran the `cbcs` scheme. That scheme has the two forms with no initialization vector in a sample: `subsamples` alone, and none of the three boxes.

### What the corpus has

A script read 480 files: the MPEG conformance files, and the test files of Shaka Player, dash.js, moq-playa, and CML.

| Item | Count |
|---|---|
| `moov` boxes with an `mvex` box | 116 |
| `moof` boxes | 1,769 |
| `moof` boxes with one `traf` box | 1,738 |
| Samples in the `trun` boxes | 62,951 |
| `avcC` boxes, all with `configurationVersion` 1 and `lengthSizeMinusOne` 3 | 77 |
| `avcC` boxes with bytes after the picture parameter sets | 25 |
| `esds` boxes | 95 |
| `esds` boxes with a descriptor size in more than the least number of bytes | 34 |
| `pasp` boxes | 23 |
| `trun` boxes with a field for each of the four sample values | 72 of 2,292 |
| `tfdt` boxes with a time above 32 bits | 358 |
| `traf` boxes with no `tfdt` box | 88 |
| Video tracks of a `moov` box with an `mvex` box | 86 |
| Of those tracks: no `stss` box, an `stss` box with no entries, an `stss` box with entries | 81, 3, 2 |

## Guide-level explanation

### An initialization segment

A track has an ID, a timescale, a handler type, and the type of its sample entry. `boxes` has the child boxes of the sample entry. An item of `boxes` is the bytes of a box, a raw box, or a box object. An `avc1` or `avc3` sample entry needs an `avcC` box, and an `mp4a` sample entry needs an `esds` box. The writer throws if `boxes` does not have that box.

```ts
import { writeEsds, writeInitSegment, type EsdBox } from '@svta/cml-iso-bmff'

declare const audioSpecificConfig: Uint8Array

const esds: EsdBox = {
	type: 'esds',
	version: 0,
	flags: 0,
	objectTypeIndication: 0x40,
	streamType: 5,
	bufferSizeDb: 0,
	maxBitrate: 128000,
	avgBitrate: 128000,
	decSpecificInfo: audioSpecificConfig,
}

const init = writeInitSegment(
	{
		tracks: [
			{
				handlerType: 'soun',
				trackId: 1,
				timescale: 48000,
				language: 'eng',
				sampleEntryType: 'mp4a',
				channelCount: 2,
				sampleRate: 48000,
				boxes: [esds],
			},
		],
	},
	{ writers: { esds: writeEsds } },
)
```

The second argument has the writer of each box object in `boxes`. An item that is bytes needs no writer.

A video track with pixels that are not square has `pixelAspectRatio`. The writer then writes a `pasp` box and scales the width of the `tkhd` box. The writer throws if `boxes` of that track also has a `pasp` box:

```ts
import { writeAvcC, writeInitSegment, type AvcConfigurationBox } from '@svta/cml-iso-bmff'

declare const sps: Uint8Array
declare const pps: Uint8Array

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
				width: 720,
				height: 480,
				pixelAspectRatio: { hSpacing: 32, vSpacing: 27 },
				boxes: [avcC],
			},
		],
	},
	{ writers: { avcC: writeAvcC } },
)
```

### A media segment

A sample has its bytes, its duration, and optional values. `data` has the bytes as one byte array, and the writer copies them as they are.

A caller with the NAL units of a video sample passes `nalUnits` in place of `data`. `nalUnits` is a list with one NAL unit in each item, as in the example of the [Summary](#summary). The writer writes a length of 4 bytes before each NAL unit. The `avcC` box of the track then needs `lengthSizeMinusOne` 3. A sample has `data` or `nalUnits`, and not both.

```ts
import { writeMediaSegment } from '@svta/cml-iso-bmff'

declare const aacFrames: Uint8Array[]

const media = writeMediaSegment({
	sequenceNumber: 7,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 6144,
			samples: aacFrames.map(data => ({ data, duration: 1024 })),
		},
	],
})
```

A sample is a sync sample unless `sync` is `false`. `compositionTimeOffset` is the composition time minus the decode time, and it can be negative. The `trun` box has version 1, which holds a negative offset.

A caller with one frame for each object passes one sample:

```ts
import { writeMediaSegment } from '@svta/cml-iso-bmff'

declare const payload: Uint8Array
declare const isKeyFrame: boolean

const media = writeMediaSegment({
	sequenceNumber: 0,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 90000n,
			samples: [{ data: payload, duration: 3000, sync: isKeyFrame }],
		},
	],
})
```

Four more inputs serve a caller that has the field values of a chunk, such as a LOCMAF object:

- `trunVersion: 0` selects version 0 of the `trun` box. The writer throws for version 0 with a negative offset.
- `flags` has the 32 bits of the sample flags of clause 8.8.3.1. A sample has `flags` or `sync`, and not both.
- `defaults` has the defaults of the `trex` box of the track. The writer writes no field in `tfhd` for a value that is equal to its default. `writeInitSegment` takes the same `defaults` and writes them into the `trex` box. The type is `TrackRunSampleDefaults` of the package, so a `trex` box is a valid value.
- `before` has the bytes of complete boxes. The writer writes them before the `moof` box. The writer throws for an item that is not a list of complete boxes.

```ts
import { writeMediaSegment } from '@svta/cml-iso-bmff'

declare const prft: Uint8Array
declare const samples: { data: Uint8Array; duration: number; flags: number }[]

const chunk = writeMediaSegment({
	sequenceNumber: 0,
	before: [prft],
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 90000n,
			defaults: { defaultSampleDuration: 3000, defaultSampleFlags: 0x01010000 },
			samples,
		},
	],
})
```

### A protected track

The writers write the boxes of ISO/IEC 23001-7 (Common Encryption). They do not encrypt. The caller passes sample bytes that are encrypted already.

The sample entry of a protected track has the type `encv` or `enca`, and a `sinf` box in `boxes` of the track. `boxes` of the segment has the `pssh` boxes. The writer writes them after the `mvex` box.

```ts
import { writeInitSegment } from '@svta/cml-iso-bmff'

// The bytes of each box.
declare const avcC: Uint8Array
declare const sinf: Uint8Array
declare const pssh: Uint8Array

const init = writeInitSegment({
	tracks: [
		{
			handlerType: 'vide',
			trackId: 1,
			timescale: 90000,
			sampleEntryType: 'encv',
			width: 1280,
			height: 720,
			boxes: [avcC, sinf],
		},
	],
	boxes: [pssh],
})
```

A protected sample has an initialization vector, a list of subsamples, or both. The writer then writes the boxes `saiz`, `saio`, and `senc` into the `traf` box. A segment with a constant initialization vector and no subsamples has neither value, and the writer writes none of the three boxes.

```ts
import { writeMediaSegment } from '@svta/cml-iso-bmff'

declare const frames: {
	encrypted: Uint8Array
	duration: number
	sync: boolean
	iv: Uint8Array
	clearBytes: number
	protectedBytes: number
}[]

const media = writeMediaSegment({
	sequenceNumber: 1,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 0,
			samples: frames.map(frame => ({
				data: frame.encrypted,
				duration: frame.duration,
				sync: frame.sync,
				initializationVector: frame.iv,
				subsamples: [
					{ bytesOfClearData: frame.clearBytes, bytesOfProtectedData: frame.protectedBytes },
				],
			})),
		},
	],
})
```

The section [The sample auxiliary information](#the-sample-auxiliary-information) has the rules. The section [What a playback target requires](#what-a-playback-target-requires) has the playback results, also for the `pssh` box.

### The codec configuration of an initialization segment

```ts
import {
	createDefaultReaderConfig,
	findIsoBox,
	isIsoBoxType,
	readAvcC,
	readIsoBoxes,
} from '@svta/cml-iso-bmff'

declare const init: Uint8Array

const readers = { ...createDefaultReaderConfig().readers, avcC: readAvcC }
const boxes = readIsoBoxes(init, { readers })
const avcC = findIsoBox(boxes, box => isIsoBoxType('avcC', box))
const sps = avcC?.sequenceParameterSetNalUnit[0]
```

## Reference-level explanation

### Exports

```ts
function writeInitSegment(init: InitSegment, config?: IsoBoxWriteConfig): Uint8Array<ArrayBuffer>
function writeMediaSegment(segment: MediaSegment): Uint8Array<ArrayBuffer>

function readAvcC(cursor: IsoBoxReadCursor<IsoInt64>): AvcConfigurationBox | undefined
function writeAvcC(cursor: IsoBoxWriteCursor, box: AvcConfigurationBox): void
function readEsds(cursor: IsoBoxReadCursor<IsoInt64>): EsdBox | undefined
function writeEsds(cursor: IsoBoxWriteCursor, box: EsdBox): void
function readPasp(cursor: IsoBoxReadCursor<IsoInt64>): PixelAspectRatioBox
function writePasp(cursor: IsoBoxWriteCursor, box: PixelAspectRatioBox): void

type InitSegment = {
	tracks: readonly InitSegmentTrack[]
	/** Boxes that the writer writes after the `mvex` box, such as `pssh`. */
	boxes?: readonly IsoBoxStreamable[]
}

type InitSegmentTrack = {
	trackId: number
	timescale: number
	/** The child boxes of the sample entry. `avc1` and `avc3` need an `avcC` box. `mp4a` needs an `esds` box. */
	boxes: readonly IsoBoxStreamable[]
	/** The language of the `mdhd` box: three letters of ISO 639-2/T. The default is `und`. */
	language?: string
	/** The defaults of the `trex` box. The default of each value is 0. */
	defaults?: TrackRunSampleDefaults
} & (
	| {
			handlerType: 'vide'
			sampleEntryType: VisualSampleEntryType
			width: number
			height: number
			pixelAspectRatio?: { hSpacing: number; vSpacing: number }
	  }
	| {
			handlerType: 'soun'
			sampleEntryType: AudioSampleEntryType
			channelCount: number
			sampleRate: number
	  }
)

type MediaSegment = {
	sequenceNumber: number
	/** One track. A later release takes more tracks. */
	tracks: readonly [MediaSegmentTrack]
	/** The bytes of complete boxes, such as `styp`, `prft`, or `emsg`. The writer writes them before the `moof` box, and throws for other bytes. */
	before?: readonly Uint8Array[]
}

type MediaSegmentTrack = {
	trackId: number
	baseMediaDecodeTime: number | bigint
	samples: readonly MediaSegmentSample[]
	/** The defaults of the `trex` box of the track. The writer writes no field in `tfhd` for an equal value. */
	defaults?: TrackRunSampleDefaults
	/** The version of the `trun` box. The default is 1. Version 0 holds no negative composition offset. */
	trunVersion?: 0 | 1
}

type MediaSegmentSample = {
	/** The duration in the timescale of the track. Only the last sample of a segment can have 0. */
	duration: number
	/** The composition time minus the decode time. The default is 0. Each sample of a segment has its own composition time. */
	compositionTimeOffset?: number
	/** The initialization vector of a protected sample: 8 or 16 bytes. */
	initializationVector?: Uint8Array
	/** The clear and the protected byte ranges of a protected sample, in the order of the bytes. */
	subsamples?: readonly { bytesOfClearData: number; bytesOfProtectedData: number }[]
} & (
	| {
			/** The bytes of the sample. The writer copies them as they are. */
			data: Uint8Array
			nalUnits?: undefined
	  }
	| {
			/** The NAL units of the sample, with no length field. The writer writes a length of 4 bytes before each one. */
			nalUnits: readonly Uint8Array[]
			data?: undefined
	  }
) & (
	| {
			/** `false` for a sample that is not a sync sample. The default is `true`. */
			sync?: boolean
			flags?: undefined
	  }
	| {
			/** The 32 bits of the sample flags. A sample with `flags` has no `sync`. */
			flags: number
			sync?: undefined
	  }
)

type AvcConfigurationBox = {
	type: 'avcC'
	configurationVersion: number
	avcProfileIndication: number
	profileCompatibility: number
	avcLevelIndication: number
	lengthSizeMinusOne: number
	sequenceParameterSetNalUnit: Uint8Array[]
	pictureParameterSetNalUnit: Uint8Array[]
	/**
	 * `chroma_format`. The three numbers after the list of PPS are all present or all missing.
	 * Set them for each profile except 66, 77, and 88.
	 */
	chromaFormat?: number
	bitDepthLumaMinus8?: number
	bitDepthChromaMinus8?: number
	/** The SPS extension NAL units. `writeAvcC` writes a count of 0 for a missing value. */
	sequenceParameterSetExtNalUnit?: Uint8Array[]
}

type EsdBox = FullBox & {
	type: 'esds'
	/** `writeEsds` writes 0 for a missing value. */
	esId?: number
	/** `writeEsds` writes 0 for a missing value. */
	streamPriority?: number
	objectTypeIndication: number
	streamType: number
	/** `writeEsds` writes 0 for a missing value. */
	upStream?: number
	bufferSizeDb: number
	maxBitrate: number
	avgBitrate: number
	/** The content of the `DecoderSpecificInfo` descriptor. */
	decSpecificInfo?: Uint8Array
	/**
	 * The number of bytes of each descriptor size, if that number is not the least.
	 * `writeEsds` writes the least number of bytes for a missing value.
	 */
	sizeLength?: 2 | 3 | 4
}

type PixelAspectRatioBox = {
	type: 'pasp'
	hSpacing: number
	vSpacing: number
}
```

The names follow the rules of the [box types RFC](iso-bmff-v2-box-types.md). A type name is the class name of the specification: `AVCConfigurationBox`, `ESDBox`, and `PixelAspectRatioBox`. A field name is the name of the specification in lower camel case. The `esds` type has the fields of three descriptors in one object. `sizeLength` is the one field with no name in the specification. It is the number of bytes of each `sizeOfInstance` value of ISO/IEC 14496-1, clause 8.3.3.

Each input list of the two segment writers is `readonly`. A caller can pass a mutable list or a `readonly` list, and the writers change no list.

### Fields of the initialization segment

"12" is ISO/IEC 14496-12:2026. "CMAF" is ISO/IEC 23000-19:2020. "CENC" is ISO/IEC 23001-7:2016. "MSE" is the ISO BMFF Byte Stream Format. The column "Set by" has the caller, the writer for a value that the writer computes, or "fixed".

| Box | Field | Value | Clause | Set by |
|---|---|---|---|---|
| `ftyp` | `major_brand`, `compatible_brands` | `iso6` | 12: 5.2.1, 8.8.7.1, E.9 | Fixed |
| `ftyp` | `minor_version` | 0 | 12: 5.2.1 | Fixed |
| `mvhd` | `version` | 0 | 12: 8.2.2.2 | Fixed |
| `mvhd`, `tkhd`, `mdhd` | `creation_time`, `modification_time` | 0 | 12: 8.2.2.3 | Fixed |
| `mvhd` | `timescale` | The timescale of the first track | 12: 8.2.2.3 | Writer |
| `mvhd`, `tkhd`, `mdhd` | `duration` | 0 | 12: 8.8.2.1. CMAF: 7.5.1, 7.5.4, 7.5.5 | Fixed |
| `mvhd` | `rate`, `volume`, `matrix` | 1.0, 1.0, the unity matrix | 12: 8.2.2.2. CMAF: 7.5.1 | Fixed |
| `mvhd` | `next_track_ID` | The highest track ID plus 1 | 12: 8.2.2.3 | Writer |
| `tkhd` | `version`, `flags` | 0, and 7 | 12: 8.3.2.3. CMAF: 9.2.3 | Fixed |
| `tkhd` | `track_ID` | `trackId` | 12: 8.3.2.3 | Caller |
| `tkhd` | `layer`, `alternate_group`, `matrix` | 0, 0, the unity matrix | 12: 8.3.2.2 | Fixed |
| `tkhd` | `volume` | 1.0 for `soun`, 0 for `vide` | 12: 8.3.2.2 | Writer |
| `tkhd` | `width` | `width` times `hSpacing`, divided by `vSpacing`. 0 for `soun`. | 12: 8.3.2.3. CMAF: 9.2.3 | Writer |
| `tkhd` | `height` | `height`. 0 for `soun`. | 12: 8.3.2.3 | Caller |
| `mdhd` | `version` | 0 | 12: 8.4.2.2 | Fixed |
| `mdhd` | `timescale` | `timescale` | 12: 8.4.2.3 | Caller |
| `mdhd` | `language` | `language`, or `und` | 12: 8.4.2.3. CMAF: 7.5.5 | Caller |
| `hdlr` | `handler_type` | `handlerType` | 12: 12.1.1, 12.2.1 | Caller |
| `hdlr` | `name` | An empty string | 12: 8.4.3.3 | Fixed |
| `vmhd` | `flags`, `graphicsmode`, `opcolor` | 1, 0, and three zeros | 12: 12.1.2 | Fixed |
| `smhd` | `balance` | 0 | 12: 12.2.2. CMAF: 7.5.7 | Fixed |
| `dref` | Entries | One `url ` box with the flags 1 | 12: 8.7.2.3. CMAF: 7.5.9 | Fixed |
| `stsd` | `version`, entries | 0, and one sample entry | 12: 8.5.2.3 | Fixed |
| Sample entry | Box type | `sampleEntryType` | 12: 8.5.2.2 | Caller |
| Sample entry | `data_reference_index` | 1 | 12: 8.5.2.3 | Fixed |
| Visual sample entry | `width`, `height` | `width`, `height` | 12: 12.1.3.3 | Caller |
| Visual sample entry | `horizresolution`, `vertresolution` | 72 dpi | 12: 12.1.3.2 | Fixed |
| Visual sample entry | `frame_count` | 1 | 12: 12.1.3.1 | Fixed |
| Visual sample entry | `compressorname` | 32 bytes of 0 | 12: 12.1.3.3 | Fixed |
| Visual sample entry | `depth`, the last `pre_defined` | 0x0018, and -1 | 12: 12.1.3.2 | Fixed |
| Audio sample entry | `channelcount`, `samplerate` | `channelCount`, `sampleRate` | 12: 12.2.3.3 | Caller |
| Audio sample entry | `samplesize` | 16 | 12: 12.2.3.2. CMAF: 10.2.5 | Fixed |
| Sample entry | Child boxes | `boxes`, then a `pasp` box for `pixelAspectRatio` | 12: 12.1.3.2, 12.1.4 | Caller |
| `stts`, `stsc`, `stsz`, `stco` | Entries | None | 12: 8.5.1.1. MSE: 3. CMAF: 7.5.12 | Fixed |
| `stss` | Entries | None. The box is present in a `vide` track only. | 12: 8.5.1.1. CMAF: 7.5.17 | Fixed |
| `trex` | `track_ID` | `trackId` | 12: 8.8.3.3 | Caller |
| `trex` | `default_sample_description_index` | 1 | 12: 8.8.3.3 | Fixed |
| `trex` | `default_sample_duration`, `default_sample_size`, `default_sample_flags` | The values of `defaults`. 0 for a missing value. | 12: 8.8.3.3 | Caller |
| `moov` | Boxes after `mvex` | `boxes` of the segment | CENC: 8.1.1. CMAF: table 3 | Caller |

The segment has no `mehd` box. The order of the boxes is `ftyp`, then `moov` with `mvhd`, one `trak` box for each track, `mvex`, and the boxes of `boxes`.

CENC, clause 8.1.1, names the `moov` box as a container of the `pssh` box. Table 3 of CMAF lists the `pssh` box after the `mvex` box. The writer writes each item of `boxes` with `writeChildBoxes`, and it does not read the type of an item.

The reason for each fixed value that a caller sets today:

- **Brands.** The media segment has `tfdt` and `default-base-is-moof`. Clause 8.8.7.1 forbids that flag with a brand earlier than `iso5`, and its note names `isom` and `avc1`. Annex E.9 requires support for `tfdt` under `iso6`. Clause 5.2.1 says that the list of compatible brands should repeat the major brand. No target rejects a brand.
- **Times.** The writer has no clock. Equal input gives equal bytes, which a test with expected bytes needs.
- **Duration.** Clause 8.8.2.1 says that a duration of 0 with movie fragments and no `mehd` box means an indefinite duration. CMAF requires 0 in `tkhd`.
- **Version 0 of the three header boxes.** Each value fits 32 bits.
- **Handler name.** Clause 8.4.3.3 defines the name for inspection only.
- **`compressorname`.** Clause 12.1.3.3 permits 0. ISO/IEC 14496-15:2004, clause 5.3.4.1.3, recommends `AVC Coding` for `avc1`. See question 11.
- **`stss`.** Clause 8.5.1.1 says that the box should be present when a sample of the track is not a sync sample. CMAF requires the empty box for that track. See question 7.

### Fields of the media segment

| Box | Field | Value | Clause | Set by |
|---|---|---|---|---|
| `mfhd` | `sequence_number` | `sequenceNumber` | 12: 8.8.5 | Caller |
| `tfhd` | `tf_flags` | `default-base-is-moof`, and one flag for each default field | 12: 8.8.7.1. MSE: 4. CMAF: 7.5.16 | Writer |
| `tfhd` | `track_ID` | `trackId` | 12: 8.8.7.2 | Caller |
| `tfhd` | `default_sample_duration`, `default_sample_size`, `default_sample_flags` | See the layout rule | 12: 8.8.7.2 | Writer |
| `tfdt` | `version` | 1 | 12: 8.8.12.2 | Fixed |
| `tfdt` | `baseMediaDecodeTime` | `baseMediaDecodeTime` | 12: 8.8.12.3 | Caller |
| `trun` | `version` | `trunVersion`, or 1 | 12: 8.8.8.2. CMAF: 9.2.5 | Caller |
| `trun` | `tr_flags` | `data-offset-present`, and one flag for each field | 12: 8.8.8.1. MSE: 4. CMAF: 7.5.17 | Writer |
| `trun` | `sample_count` | The length of `samples` | 12: 8.8.8.3 | Writer |
| `trun` | `data_offset` | The size of the `moof` box plus 8 | 12: 8.8.8.3. CMAF: 7.5.17 | Writer |
| `trun` | `first_sample_flags`, `sample_flags` | `flags`. With no `flags`: 0x02000000 for a sync sample, 0x00010000 for another sample. | 12: 8.8.3.1, 8.6.4.3 | Caller, or the writer with no `flags` |
| `trun` | `sample_duration`, `sample_composition_time_offset` | `duration`, `compositionTimeOffset` | 12: 8.8.8.2 | Caller |
| `trun` | `sample_size` | The length of `data`. For `nalUnits`, the sum of the lengths, and 4 bytes more for each item. | 12: 8.8.8.2 | Writer |
| `saiz`, `saio`, `senc` | Each field | See [The sample auxiliary information](#the-sample-auxiliary-information) | 12: 8.7.8, 8.7.9. CENC: 7.2 | Writer |
| `mdat` | Data | The samples in the order of `samples` | 12: 8.1.1. CMAF: 7.5.19 | Caller |

The order is the boxes of `before`, then `moof` with `mfhd` and one `traf` box, then `mdat`. The `traf` box has `tfhd`, `tfdt`, and one `trun` box, as clause 8.8.12.1 requires for `tfdt`. A segment with sample auxiliary information also has `saiz`, `saio`, and `senc` after the `trun` box.

The reason for each fixed value:

- **`tfdt` version 1.** Version 0 holds a time below 2^32 only. One version gives one layout for every time. Each target accepts both versions.
- **`trun` version 1 as the default.** Version 1 holds a negative composition offset, and version 0 does not. CMAF, clause 9.2.5, requires version 1 for a video track that has no offset edit list. Both versions have the same size. A caller that needs the bytes of a version 0 chunk sets `trunVersion`. See question 32.
- **`default-base-is-moof` and `data-offset-present`.** MSE gives an append error with no addressing relative to the movie fragment. CMAF requires both flags.
- **Sample flags of a sample with no `flags`.** `sample_depends_on` 2 is true for a sync sample. For another sample, the writer has no value for the dependency, and 0 means "unknown". See question 3.

For `nalUnits`, the bytes of a sample follow ISO/IEC 14496-15:2004, clause 5.3.4.2. Each NAL unit follows a `NALUnitLength` field of 4 bytes. The writer has no input for a length of 1 or 2 bytes. A caller with such a sample passes the bytes in `data`, with the lengths inside.

### Layout of the sample fields

The specification permits each sample value in more than one place. The writer writes each value one time, in the box that holds it for the most samples:

1. If every sample has one duration, `tfhd` has `default_sample_duration`. If not, each sample has `sample_duration` in `trun`.
2. If every sample has one size, `tfhd` has `default_sample_size`. If not, each sample has `sample_size`.
3. If every sample has one flags value, `tfhd` has `default_sample_flags`.
4. If only the first of two or more samples has another flags value, `tfhd` has the value of the others, and `trun` has `first_sample_flags`.
5. In each other case, each sample has `sample_flags`.
6. If a composition offset is not 0, each sample has `sample_composition_time_offset`.

The writer writes no default in `tfhd` for a value that is equal to the default of `trex`. That default is the value of `defaults`, or 0. A segment with no samples has no default field, and its `trun` box has a sample count of 0.

The trial wrote the samples of 1,686 `traf` boxes of the corpus with the prototype and `sync`. A read of each result gives the duration, the size, the composition offset, the sync flag, and the data of the source. The `moof` bytes are 26 percent less than the source. In 46 of those `traf` boxes, each sample flags value is also equal to the source. A caller with another flags value sets `flags`.

The LOCMAF reference set has 37 chunks of Eyevinn, with the MIT license, in the copy of moq-playa. Its rules are those of draft-einarsson-moq-locmaf-01, clause 15. With `flags`, `defaults`, `before`, `trunVersion`, `initializationVector`, and `subsamples`, the prototype gives the bytes of 36 of the 37 chunks. Three of those chunks have `senc`, `saiz`, and `saio`. One chunk has two samples with one composition time, and the writer throws for that input. With `sync` and no other input, the writer gives the bytes of 0 of the 37 chunks.

An earlier prototype selected the `trun` version from the offsets: version 1 for a segment with a negative offset, else version 0. The 36 chunks with equal bytes follow that rule. With this design, the LOCMAF caller sets `trunVersion` by the same rule, as the script of the trial does.

### The sample auxiliary information

A segment has sample auxiliary information if a sample has `initializationVector` or `subsamples`. The `traf` box then has three more boxes after the `trun` box, in the order `saiz`, `saio`, `senc`. A segment with neither value has none of the three boxes. CENC, clause 7.1, says that empty sample auxiliary information should be omitted.

| Box | Field | Value | Clause |
|---|---|---|---|
| `senc` | `version` | 0 | CENC: 7.2.2 |
| `senc` | `flags` | 0x000002 if the samples have `subsamples`, else 0 | CENC: 7.2.3 |
| `senc` | `sample_count` | The length of `samples` | CENC: 7.2.3 |
| `senc` | `InitializationVector` | `initializationVector` | CENC: 7.2.2, 9.1 |
| `senc` | `subsample_count` | The length of `subsamples` | CENC: 7.2.2 |
| `senc` | `BytesOfClearData`, `BytesOfProtectedData` | The two values of each item of `subsamples` | CENC: 7.2.2, 9.1 |
| `saiz` | `version`, `flags` | 0, and 0. The box has no `aux_info_type`. | 12: 8.7.8.2. CENC: 7.1 |
| `saiz` | `default_sample_info_size` | The size of the values of one sample, if each sample has that size. Else 0. | 12: 8.7.8.3 |
| `saiz` | `sample_count` | The length of `samples` | 12: 8.7.8.3 |
| `saiz` | `sample_info_size` | The size of the values of each sample, if the sizes differ | 12: 8.7.8.3 |
| `saio` | `version`, `flags` | 0, and 0 | 12: 8.7.9.2 |
| `saio` | `entry_count` | 1 | 12: 8.7.9.3. CMAF: 8.2.2.1 |
| `saio` | `offset` | The first byte after `sample_count` of the `senc` box, counted from the first byte of the `moof` box | 12: 8.7.9.3. CMAF: 8.2.2.1 |

The rules:

1. The size of the values of one sample is the length of its initialization vector. With `subsamples`, the size has 2 bytes more for the count, and 6 bytes more for each subsample.
2. Each initialization vector of a segment has one length: 8 or 16 bytes. CENC, clause 9.1, has those two sizes, and clause 7.2.3 permits one size in a file. A segment can have no initialization vector, which is the form for a constant initialization vector.
3. Each sample of a segment has an initialization vector, or no sample has one. Each sample has a list of one subsample or more, or no sample has `subsamples`. With the flag 0x000002, each sample of the `senc` box has a count, and CENC, clause 9.1, requires a count of more than 0. The writer therefore writes one protection state for a segment. A segment with clear and protected samples needs a sample group, which this RFC does not have. See question 42.
4. The byte counts of the subsamples of a sample give the size of that sample. No subsample has 0 for both counts. CENC, clause 9.1, requires both rules.
5. The `saiz` box has version 0, so the size of the values of one sample is at most 255. See question 43. That size gives the largest count of subsamples for a sample:
   - 42 with no initialization vector
   - 40 with an initialization vector of 8 bytes
   - 39 with an initialization vector of 16 bytes
6. The writer does not read the `tenc` box of the track. It cannot check that the length of an initialization vector is the `default_Per_Sample_IV_Size` of that box.

The order of the three boxes, and each fixed value of `saiz` and `saio`, is the layout of draft-einarsson-moq-locmaf-01, clauses 15.2 and 15.8. The three protected chunks of the LOCMAF reference set have that layout. Each chunk has 2 samples, and each sample has an initialization vector of 8 bytes and 1 subsample. The `default_sample_info_size` is 16. ISO/IEC 14496-12 and CMAF give no order for the three boxes. The prototype writes the bytes of the three chunks.

The trial has two results for this layout. No target needs the order of the three boxes. The Chrome 53 engine needs `saiz` and `saio`, and the other targets read `senc`. The section [What a playback target requires](#what-a-playback-target-requires) has the cases.

`writeMediaSegment` writes the bytes of the three boxes, as it writes the bytes of `tfhd` and `trun`. The type, the reader, and the writer of each box are in the package since [pull request 832](https://github.com/streaming-video-technology-alliance/common-media-library/pull/832). This RFC does not change them. See question 45.

### Fields of the three boxes

`avcC` follows ISO/IEC 14496-15:2004, clause 5.2.4.1.1, for the fields to the end of the list of PPS. The writer writes the reserved bits as 1.

The fields after the list of PPS come from a later text. ISO/IEC 14496-15:2010, clause 5.2.4.1, says that the record can have the chroma format and the bit depths. The clause also names an array of SPS extension NAL units for `profile_idc` 100, 110, 122, and 144. This RFC read that clause in the preview of a reseller, which ends before the syntax. The bit widths come from two public drafts of MPEG, N14837 of October 2014 and W14123 of January 2014, clause 5.3.3.1.2. This RFC did not read the syntax clause of a published edition. All 25 boxes of the corpus with bytes after the list of PPS fit this layout.

| Field after the list of PPS | Bits | Value |
|---|---|---|
| Reserved | 6 | Each bit is 1 |
| `chromaFormat` | 2 | `chroma_format` |
| Reserved | 5 | Each bit is 1 |
| `bitDepthLumaMinus8` | 3 | 0 to 6 |
| Reserved | 5 | Each bit is 1 |
| `bitDepthChromaMinus8` | 3 | 0 to 6 |
| Count of `sequenceParameterSetExtNalUnit` | 8 | The length of the list |
| For each NAL unit: its length, then its bytes | 16, then 8 for each byte | |

The two drafts limit both bit depth fields to 0 to 4. H.264, clause 7.4.2.1.1, permits 0 to 6, and clause A.2.7 permits each of these values for profile 244. `writeAvcC` accepts profile 244, so it uses the limit of H.264.

A record has the four fields for each profile except 66, 77, and 88. The check uses `avcProfileIndication`, because the functions do not read an SPS. This rule follows the field definition `avc_decoder_configuration_record.ksy` of the MPEG repository `isobmff-kaitai-experiment`, of 2020. Two drafts of 2014 have the fields for profiles 100, 110, 122, and 144 only. The corpus has no box of a profile where the two rules differ. The reader sets the four fields if the box has them. A box with no byte after the list of PPS has none of the four fields. The writer accepts a box of such a profile with none of the four fields. It then writes no byte after the list of PPS. See question 19.

`esds` follows ISO/IEC 14496-14:2020, clause 6.7.2, and ISO/IEC 14496-1:2010, clauses 7.2.6.5 to 7.2.6.7. The writer writes an `ES_Descriptor` with a `DecoderConfigDescriptor`, an optional `DecoderSpecificInfo`, and an `SLConfigDescriptor` with `predefined` 2. Clause 8.3.3 of ISO/IEC 14496-1 permits a descriptor size in 1 to 4 bytes. The writer writes each descriptor size in the least number of bytes. If the box has `sizeLength`, the writer writes each size in that number of bytes. The reader sets `sizeLength` if every size of the box has one length and that length is not the least for each size.

`pasp` follows ISO/IEC 14496-12:2026, clause 12.1.4.2. Clause 12.1.4.1 requires values of more than 0. `readPasp` reads each value, and `writePasp` throws for a 0.

A reader returns `undefined` for a form that its type does not hold. `readIsoBoxes` then returns a raw box, as for an unknown box version.

| Reader | Form with the result `undefined` | Clause | Corpus count |
|---|---|---|---|
| `readAvcC` | `configurationVersion` other than 1 | 14496-15: 5.2.4.1 | 0 of 77 |
| `readAvcC` | Bytes after the list of PPS for profile 66, 77, or 88 | The field definition of MPEG | 0 of 77 |
| `readAvcC` | Bytes after the list of PPS that the four fields do not hold | N14837: 5.3.3.1.2, a draft | 0 of 77 |
| `readEsds` | `version` other than 0 | 14496-14: 6.7.2 | 0 of 95 |
| `readEsds` | `streamDependenceFlag`, `URL_Flag`, or `OCRstreamFlag` is 1 | 14496-14: 4.1.2 | 0 of 95 |
| `readEsds` | An `SLConfigDescriptor` other than `predefined` 2, or none | 14496-14: 4.1.2 | 0 of 95 |
| `readEsds` | No `DecoderConfigDescriptor`, or a descriptor that the type does not hold | 14496-1: 7.2.6.5 | 0 of 95 |
| `readEsds` | Descriptor sizes of different lengths, with one that is not the least | 14496-1: 8.3.3 | 0 of 95 |

A read and a write of a box keep the fields. They do not always keep the bytes:

| Box | Equal bytes | Other bytes | Cause |
|---|---|---|---|
| `avcC` | 75 | 2 | Reserved bits that are not 1 |
| `esds` | 95 | 0 | |
| `pasp` | 23 | 0 | |

The counts come from the trial, with the default readers and the default writers of the prototype.

### Input checks

A check with the result "Error" throws a `RangeError`. The message names the field, the permitted values, and the received value, such as `trackId must be an integer from 1 to 4294967295, received 0`.

| Function | Check | Clause | Result |
|---|---|---|---|
| `writeInitSegment` | `tracks` has one track or more | 12: 8.3.1.1 | Error |
| `writeInitSegment` | `trackId` is an integer from 1 to 2^32 - 2 | 12: 8.3.2.3, 8.2.2.3 | Error. `next_track_ID` is then larger than each track ID, as clause 8.2.2.3 requires. |
| `writeInitSegment` | Each `trackId` occurs one time | 12: 8.3.2.3 | Error |
| `writeInitSegment` | `handlerType` is `vide` or `soun` | 12: 12.1.1, 12.2.1 | Error. The type has the two values, and the check is for a caller with no compiler check. |
| `writeInitSegment` | `timescale` is an integer from 1 to 2^32 - 1 | 12: 8.4.2.3 | Error. The clause defines the value as the number of time units in one second. See question 41. |
| `writeInitSegment` | `language` has three letters from `a` to `z` | 12: 8.4.2.3 | Error. 8 of 129 `mdhd` boxes of the corpus have another value, and a caller omits `language` for them. |
| `writeInitSegment` | `width`, `height`, and `channelCount` are integers from 0 to 65535 | 12: 12.1.3.2, 12.2.3.2 | Error |
| `writeInitSegment` | `sampleRate` is an integer from 0 to 65535 | 12: 12.2.3.2 | Error. A higher rate needs `AudioSampleEntryV1`. |
| `writeInitSegment` | `hSpacing` and `vSpacing` are integers from 1 to 2^32 - 1 | 12: 12.1.4.1 | Error |
| `writeInitSegment` | A track with `pixelAspectRatio` has no `pasp` box in `boxes` | 12: 12.1.3.2 | Error. The syntax of the sample entry has one `pasp` box. |
| `writeInitSegment` | `sampleEntryType` has four characters of one byte | 12: 4.2 | Error |
| `writeInitSegment` | Each value of `defaults` is an integer from 0 to 2^32 - 1 | 12: 8.8.3.3 | Error |
| `writeInitSegment` | A box object in `boxes` of a track or of the segment has a writer | | Error, from `writeChildBoxes` |
| `writeInitSegment` | Each item of `boxes` of the segment is a `pssh` box | CENC: 8.1.1 | Accepted. The writer does not read the type of an item. |
| `writeInitSegment` | `boxes` has an `avcC` box for an `avc1` or `avc3` sample entry, and an `esds` box for an `mp4a` sample entry | 14496-15: 5.3.4.1.1. 14496-14: 6.7.2 | Error. The writer has no check for another sample entry type. |
| `writeInitSegment` | A byte array or the `bytes` of a raw box in `boxes` of a track is a list of complete boxes | 12: 4.1, 4.2.2 | Error. A box with the size 0 and a `uuid` box with fewer than 24 bytes are not complete. |
| `writeMediaSegment` | `tracks` has one track | | Error |
| `writeMediaSegment` | `trackId` is an integer from 1 to 2^32 - 1 | 12: 8.3.2.3 | Error |
| `writeMediaSegment` | `sequenceNumber` is an integer from 0 to 2^32 - 1 | 12: 8.8.5.2 | Error |
| `writeMediaSegment` | `baseMediaDecodeTime` is an integer from 0 to 2^64 - 1. A `number` is a safe integer. | 12: 8.8.12.2 | Error |
| `writeMediaSegment` | `duration` is an integer from 1 to 2^32 - 1. The last sample of the segment can have 0. | 12: 8.8.8.2, 8.6.1.1 | Error |
| `writeMediaSegment` | `trunVersion` is 0 or 1 | 12: 8.8.8.2 | Error |
| `writeMediaSegment` | With version 1, `compositionTimeOffset` is an integer from -2^31 to 2^31 - 1 | 12: 8.8.8.2 | Error |
| `writeMediaSegment` | With version 0, `compositionTimeOffset` is an integer from 0 to 2^32 - 1 | 12: 8.8.8.2 | Error |
| `writeMediaSegment` | A sample has `data` or `nalUnits`, and not both | | Error. The type of a sample also rejects both fields. |
| `writeMediaSegment` | `data` is a `Uint8Array` | | Error. The type of a sample also rejects another value. See question 47. |
| `writeMediaSegment` | `flags` is an integer from 0 to 2^32 - 1 | 12: 8.8.3.1 | Error |
| `writeMediaSegment` | Each value of `defaults` is an integer from 0 to 2^32 - 1 | 12: 8.8.3.3 | Error |
| `writeMediaSegment` | `initializationVector` and each item of `nalUnits` and `before` are a `Uint8Array` | | Error |
| `writeMediaSegment` | The `moof` box has at most 2^31 - 9 bytes | 12: 8.8.8.2 | Error. The signed field `data_offset` has the size of the box plus 8. |
| `writeMediaSegment` | The `mdat` box has at most 2^32 - 1 bytes | 12: 4.2 | Error. The writer writes no `largesize`. |
| `writeMediaSegment` | `samples` has no sample | 12: 8.8.12.1 | Accepted. See question 8. |
| `writeMediaSegment` | A sample has 0 bytes | | Accepted |
| `writeMediaSegment` | A sample with `sync` not `false` is a sync sample | 12: 8.6.2.1 | Accepted. The writer does not read the sample data. |
| `writeMediaSegment` | A sample has `flags` or `sync`, and not both | | Error. The type of a sample also rejects both fields. |
| `writeMediaSegment` | `flags` has only the bits that clause 8.8.3.1 defines | 12: 8.8.3.1 | Accepted. The writer writes the 32 bits as given. |
| `writeMediaSegment` | `defaults` has the values of the `trex` box of the track | 12: 8.8.3.3 | Accepted. The writer does not have the initialization segment. |
| `writeMediaSegment` | Each item of `before` is a list of complete boxes | 12: 4.1, 4.2.2 | Error. The writer reads the size of each box, also a size of 64 bits. An empty item is accepted. |
| `writeMediaSegment` | A `styp` box is first in `before`, and a `prft` box follows it | 12: 8.14.2.1, 8.14.5.1 | Accepted. The writer does not read the type of a box of `before`. |
| `writeMediaSegment` | Each sample of the segment has its own composition time | 12: 8.6.1.3.1 | Error. The writer checks a segment with a composition offset. It does not have the samples of another segment. One of the 37 LOCMAF reference chunks has such a segment. |
| `writeMediaSegment` | The decode time is not less than the end of the earlier segment | 12: 8.8.12.1 | Accepted. The writer keeps no state. |
| `writeMediaSegment` | `initializationVector` has 8 or 16 bytes | CENC: 9.1 | Error |
| `writeMediaSegment` | Each initialization vector of the segment has one length | CENC: 7.2.3 | Error |
| `writeMediaSegment` | Each sample has `initializationVector`, or no sample has it | CENC: 7.2.3 | Error. See question 42. |
| `writeMediaSegment` | Each sample has `subsamples` with one item or more, or no sample has it | CENC: 9.1 | Error. See question 42. |
| `writeMediaSegment` | `bytesOfClearData` is an integer from 0 to 65535, and `bytesOfProtectedData` from 0 to 2^32 - 1 | CENC: 7.2.2 | Error |
| `writeMediaSegment` | No subsample has 0 for both counts | CENC: 9.1 | Error |
| `writeMediaSegment` | The counts of the subsamples of a sample give the size of the sample | CENC: 9.1 | Error |
| `writeMediaSegment` | The size of the values of one sample is at most 255 | 12: 8.7.8.2 | Error. See question 43. CENC, clause 7.2.2, has a limit of 65535 subsamples. That limit is larger, so it has no check of its own. |
| `writeMediaSegment` | The length of an initialization vector is the value of the `tenc` box | CENC: 9.1 | Accepted. The writer does not have the initialization segment. |
| `writeMediaSegment` | The sample bytes are encrypted | | Accepted. The writer does not read the sample data. |
| `writeAvcC` | `configurationVersion` is 1 | 14496-15: 5.2.4.1 | Error |
| `writeAvcC` | `lengthSizeMinusOne` is 0, 1, or 3 | 14496-15: 5.2.4.1.2 | Error |
| `writeAvcC` | At most 31 sequence parameter sets and 255 picture parameter sets, each of at most 65535 bytes | 14496-15: 5.2.4.1.1 | Error |
| `writeAvcC` | No parameter set has an identifier below the identifier of the set before it | 14496-15: 5.2.4.1.2 | Error. Two sets with one identifier are accepted. |
| `writeAvcC` | `chromaFormat`, `bitDepthLumaMinus8`, and `bitDepthChromaMinus8` are all present or all missing | N14837: 5.3.3.1.2, a draft | Error |
| `writeAvcC` | `chromaFormat` is 0 to 3 | N14837: 5.3.3.1.2, a draft | Error |
| `writeAvcC` | `bitDepthLumaMinus8` and `bitDepthChromaMinus8` are 0 to 6 | H.264: 7.4.2.1.1 | Error |
| `writeAvcC` | At most 255 SPS extension NAL units, each of at most 65535 bytes | N14837: 5.3.3.1.2, a draft | Error |
| `writeAvcC` | `sequenceParameterSetExtNalUnit` is present and `chromaFormat` is missing | N14837: 5.3.3.1.2, a draft | Error |
| `writeAvcC` | The four fields are missing for profile 66, 77, and 88 | The field definition of MPEG | Error |
| `writeAvcC` | The four fields are present for each profile except 66, 77, and 88 | N14837: 5.3.3.1.2, a draft | Accepted. The writer then writes no field after the list of PPS, which is the record of the 2004 edition. See question 19. |
| `writeEsds` | `version` is 0 | 14496-14: 6.7.2 | Error |
| `writeEsds` | Each field fits its bits | 14496-1: 7.2.6.5, 7.2.6.6 | Error |
| `writeEsds` | `esId` is 0 | 14496-14: 4.1.2 | Accepted. See question 12. |
| `writeEsds` | `sizeLength` is 2, 3, or 4, and each descriptor size fits that number of bytes | 14496-1: 8.3.3 | Error |
| `writePasp` | `hSpacing` and `vSpacing` are integers from 1 to 2^32 - 1 | 12: 12.1.4.1 | Error |

TypeScript rejects a `vide` track with an audio entry type, and a `soun` track with a visual entry type. The functions do not repeat that check at run time.

### Compatibility

- `IsoBoxMap` gets the keys `avcC`, `esds`, and `pasp`. A program that declares one of them in `IsoCustomBoxMap` deletes that declaration.
- `createDefaultWriterConfig` gets the three writers.
- `createDefaultReaderConfig` gets the three readers. With the default readers, the three boxes are then box objects. Earlier releases return raw boxes.

The third item changes the result of existing code. Version 3.0.0 makes the same change for `ssrt`, `saio`, `saiz`, and `senc`. See question 1. The trial measured three effects with the prototype:

- A program that reads the `bytes` of a raw `avcC`, `esds`, or `pasp` box gets no `bytes` field.
- An `esds` box that ends inside a field throws a `RangeError`. Earlier releases return a raw box. No file of the corpus has such a box. 8 tests of the package build one.
- A read and a write of a file can give other bytes. The writer of `avcC` writes the reserved bits as 1, which changes 2 of 77 boxes of the corpus. Each of the 95 `esds` boxes of the corpus keeps its bytes, because of the field `sizeLength`. See question 15.

12 existing tests of the package fail with the prototype, in 4 files. Eight failures are the second effect. Four failures are a list or a count of the box types of the default readers in a test.

The two default configurations grow for each program that imports them. The columns "before" are a build of `main` at 441647a2e, which has the readers and the writers of [pull request 832](https://github.com/streaming-video-technology-alliance/common-media-library/pull/832):

| Import | Minified before, bytes | Minified with `avcC`, `esds`, and `pasp`, bytes | gzip before, bytes | gzip with `avcC`, `esds`, and `pasp`, bytes |
|---|---|---|---|---|
| `createDefaultReaderConfig` | 15,687 | 17,177 | 5,177 | 5,769 |
| `createDefaultWriterConfig` | 16,498 | 19,471 | 5,346 | 6,434 |

### How a later release adds a part

Each addition is an optional field, a wider type, or a new export. No call of the first release changes.

A codec gets one type, one reader, and one writer. The segment writers do not change. The check for the configuration box stays with `avc1`, `avc3`, and `mp4a`. A new type in that check makes a call throw, which is a breaking change. See question 26.

```ts
function readHvcC(cursor: IsoBoxReadCursor<IsoInt64>): HevcConfigurationBox | undefined
function writeHvcC(cursor: IsoBoxWriteCursor, box: HevcConfigurationBox): void
```

A second track makes the list of tracks longer. The `moof` box then has one `traf` box for each track:

```ts
type MediaSegment = {
	sequenceNumber: number
	tracks: readonly [MediaSegmentTrack, ...MediaSegmentTrack[]]
	before?: readonly Uint8Array[]
}
```

A later release can let `before` take box objects. The type gets wider, so a call with byte arrays does not change. The second parameter has the writers of the box objects. See question 20.

```ts
function writeMediaSegment(segment: MediaSegment, config?: IsoBoxWriteConfig): Uint8Array<ArrayBuffer>

type MediaSegment = {
	sequenceNumber: number
	tracks: readonly [MediaSegmentTrack, ...MediaSegmentTrack[]]
	/** Boxes that the writer writes before the `moof` box, such as `styp`, `prft`, or `emsg`. */
	before?: readonly IsoBoxStreamable[]
}
```

Encryption has two later parts:

- A segment with clear and protected samples. It needs the sample group boxes `sbgp` and `sgpd`, and a value for the group of each sample.
- A `saiz` box of version 1 or 2, for a sample with more than 255 bytes of values.

### Package and release

The functions are in `@svta/cml-iso-bmff` for three reasons:

- `boxes` takes `IsoBoxStreamable` values, and `writeInitSegment` writes them with `writeChildBoxes`. Both are parts of this package.
- The three box types are keys of `IsoBoxMap`, as each other box type is.
- An adopter that imports none of the new functions gets none of their code. The [Costs](#costs) table shows a bundle with one import for each row.

A new package needs this package as a peer for the same types. An adopter then installs two packages for one task.

The release is 3.0.0, which has a release candidate and no final release. The reason is the [Compatibility](#compatibility) section. See question 1. Version 3.0.0 final therefore waits for the merge of the code.

## Costs

The numbers come from two prototype builds of the package, on branches that are not for a merge. The sizes come from the prototype of the third run with one later change, the check of question 47. No target ran the build with that check. The tables of [Bundle size](#bundle-size) and [Compatibility](#compatibility) come from that prototype merged with `main` at 441647a2e. The merge changed only the rows with a default configuration. The times come from the prototype of the second run, which has the rulings of questions 1 to 30. No run has the time of the later prototype, and no run has the time of a call with protected samples.

The next table has the size of each part of the rulings of 2026-12-22 and 2026-12-23. Each row is the difference between two builds, in bytes of the function. The method is the method of [Bundle size](#bundle-size).

| Part | Function | Minified, bytes | gzip, bytes |
|---|---|---|---|
| The limits of `trackId` and `timescale` | `writeInitSegment` | -3 | -3 |
| `nalUnits` in place of a list in `data` | `writeMediaSegment` | +130 | +55 |
| `trunVersion` in place of a rule for the version | `writeMediaSegment` | -79 | -33 |
| `boxes` of the initialization segment | `writeInitSegment` | +17 | +11 |
| The bytes of `saiz`, `saio`, and `senc` | `writeMediaSegment` | +566 | +261 |
| The input checks of `initializationVector` and `subsamples` | `writeMediaSegment` | +713 | +236 |
| The check that `data` is a `Uint8Array` | `writeMediaSegment` | +65 | +32 |

- The `readonly` lists change the types only.
- The `nalUnits` row includes the two errors of the input check for `data` and `nalUnits`.
- A copy of the earlier prototype with `nalUnits` had 74 more minified bytes. In Node, the times of that copy differ by about 1 percent, and the ranges of five runs overlap for most rows.
- A caller with no protected track also gets the bytes of the two rows for a protected track, because both parts are inside `writeMediaSegment`.

### Bundle size

Method: an entry file exports the names of the row. `vp pack` bundles the entry with `@svta/cml-iso-bmff` inside the bundle, with `@svta/cml-utils` external, and minifies the result. The count has no source map comment. The column "gzip" is the result of `gzip -9`.

| Import | Minified, bytes | gzip, bytes |
|---|---|---|
| `readAvcC` | 1,061 | 588 |
| `writeAvcC` | 3,605 | 1,584 |
| `readEsds` | 1,232 | 689 |
| `writeEsds` | 2,928 | 1,371 |
| `readPasp` | 315 | 248 |
| `writePasp` | 1,403 | 760 |
| `writeInitSegment` | 5,881 | 2,575 |
| `writeMediaSegment` | 4,591 | 2,176 |
| `writeInitSegment` and `writeMediaSegment` | 10,211 | 4,312 |
| The two segment writers, `writeAvcC`, and `writeEsds` | 13,050 | 5,373 |
| All 8 functions | 15,058 | 6,032 |
| Today: `writeTrun` | 2,006 | 982 |
| Today: `writeIsoBoxes` and `createDefaultWriterConfig` | 17,107 | 5,571 |
| `writeIsoBoxes` and `createDefaultWriterConfig` with `avcC`, `esds`, and `pasp` | 20,080 | 6,659 |

- `writeMediaSegment` imports the integer check and the error function of the package, and no other function. It writes the bytes with a `DataView`.
- `writeInitSegment` uses the write cursor and `writeChildBoxes`. `writeChildBoxes` alone is 2,052 bytes minified.
- The section [Compatibility](#compatibility) has the size of the two default configurations.
- The resolved questions have the size of each input check. Those numbers come from candidate code in the plan files, with the same method.

### Time

The table has three environments. Node 24.24.0 ran on an Apple M1 Pro with no emulation. The Chrome 53 engine is Electron 1.4.16 under Rosetta 2, which is emulation. Rosetta 2 runs some instructions slowly, so a number of that column is not a device time. The TV is an LG TV with Chrome 87, which is a device.

Method in Node: one process for each row. The process makes 2,000 calls first, then 50 batches of 5 ms or more. Method in the Chrome 53 engine and on the TV: one page load for each row, with batches of 20 ms or more. The value of a run is its median batch. The table has the median of 5 runs, in nanoseconds for each call.

| Call | Node | Chrome 53 engine, emulation | TV, device |
|---|---|---|---|
| `readAvcC` | 156 | 679 | 1,389 |
| `readAvcC`, a box with the four fields | 206 | 851 | 1,497 |
| `writeAvcC` | 504 | 3,340 | 4,747 |
| `writeAvcC`, a box with the four fields | 538 | 3,611 | 5,120 |
| `readEsds` | 205 | 1,552 | 1,531 |
| `readEsds`, descriptor sizes of 4 bytes | 249 | 2,223 | 1,529 |
| `writeEsds` | 491 | 2,656 | 4,802 |
| `writeEsds`, `sizeLength` 4 | 524 | 3,323 | 5,393 |
| `readPasp` | 58 | 240 | 405 |
| `writePasp` | 336 | 1,272 | 3,558 |
| `writeInitSegment`, one video track | 1,691 | 17,324 | 17,295 |
| `writeInitSegment`, one video track and one audio track | 3,082 | 31,807 | 37,510 |
| `writeMediaSegment`, 60 video samples of 3 NAL units with `sync`, 251,460 bytes | 18,881 | 211,133 | 407,969 |
| The same samples with `flags` and `defaults` | 18,543 | 310,000 | 396,328 |
| A copy of the same sample bytes into a new buffer | 19,157 | 154,688 | 342,266 |
| `writeMediaSegment`, 94 audio samples, 34,780 bytes | 5,151 | 70,615 | 98,242 |
| A copy of the same sample bytes into a new buffer | 4,435 | 19,990 | 74,180 |
| `writeMediaSegment`, 1 sample of 4,000 bytes with `sync` | 591 | 5,762 | 11,768 |
| The same sample with `flags`, `defaults`, and one `prft` box of 32 bytes in `before` | 680 | 6,450 | 13,352 |
| A copy of the same sample bytes into a new buffer | 425 | 3,513 | 11,907 |

- Each write row of a box includes a new write cursor and a copy of the result.
- The video samples have the frame order I P B B, so each sample has its own composition time.
- In Node, the row with 60 video samples is below its copy row. The ranges of the two rows overlap, so the table shows no gain.

In the Chrome 53 engine, the two rows with 60 video samples differ by 98,867 ns. On the TV, the row with `flags` and `defaults` is 11,641 ns below the row with `sync`, and the runs overlap. The runs in the Chrome 53 engine do not settle the cause of the difference there:

| Row | Chrome 53 engine, runs in ns | TV, runs in ns |
|---|---|---|
| 60 video samples with `sync` | 210,234, 210,938, 211,133, 212,383, and 302,187 | 388,750, 397,188, 407,969, 411,172, and 413,047 |
| The same samples with `flags` and `defaults` | 253,398, 303,828, 310,000, 313,437, and 315,000 | 392,109, 393,281, 396,328, 403,594, and 414,609 |

A CPU profile of each call in the Chrome 53 engine gives no single cause. The table has the share of the samples that are not idle:

| Function | 1 sample with `sync` | 60 video samples with `sync` | 60 video samples with `flags` and `defaults` |
|---|---|---|---|
| The garbage collector | 19.4% | 15.3% | 15.6% |
| `(program)` | 17.3% | 13.3% | 13.3% |
| `writeMediaSegment` itself | 12.3% | 15.1% | 17.5% |
| The constructor of `Uint8Array` | 10.5% | 15.2% | 14.5% |
| `DataView.setUint32` | 5.1% | 2.1% | 2.3% |
| The inner function that stores one integer | 5.0% | 2.4% | 2.1% |
| The constructor of `Uint32Array` | 4.8% | 0.6% | 0.6% |
| `TypedArray.set` | 2.2% | 5.8% | 5.5% |
| The `next` function of an array iterator | 1.4% | 6.9% | 5.9% |
| `ModulusStub`, from the integer check `value % 1` | 0.7% | 4.9% | 4.3% |
| `Set.add`, from the check of the composition times | No such call | 1.2% | 1.0% |

`ModulusStub` uses x87 code, which Rosetta 2 emulates slowly. Its share says nothing about a device. An implementation can change each of these items with no change of the API.

On the TV, the runs of the copy row with 1 sample differ by 3,390 ns. That range is larger than the difference between that row and the write row.

## Drawbacks

- 8 functions and 8 types increase the API of the package. Each one needs a major version for a removal or a rename.
- `writeInitSegment` repeats the layout of 19 boxes that the package also has a writer for. A change of a box layout needs a change in two places.
- The initialization segment has fixed values where four callers write their own values. A caller with a need for a duration, a handler name, or other brands waits for a later release, or writes box objects.
- `writeMediaSegment` has one layout. A caller cannot select a `trun` box with every field.
- The writer does not check that `sync` is true for the sample data, or that the times of two segments agree.
- A caller gives `defaults` to both functions. `writeMediaSegment` cannot check that the two values are equal. A difference gives a wrong duration, size, or flags value, with no error.
- The writer does not check a `flags` value. A wrong number in `flags` gives a segment that Safari and Chrome 53 do not buffer.
- The writer of a protected segment has no check against the `tenc` box. An initialization vector of another size than `default_Per_Sample_IV_Size` gives a segment that does not decrypt, with no error.
- The writer writes one protection state for a segment. A caller with clear and protected samples in one segment waits for a later release.
- The trial of the protected part has no proof of decryption on Safari and on the TV. It has no test of the `cbcs` scheme, and no time of a call with protected samples.

## Rationale and alternatives

### Box objects that the caller edits

A function can return the box objects of the initialization segment. The caller changes a field and passes the objects to `writeIsoBoxes`. Each value is then open, and the package gets no new writer.

The cost is size and time. The table has the candidate of this design and a function that builds box objects for the 17 writers of the package. Both give equal bytes for an audio track. Each row comes from the candidate code in the plan files, with the methods of [Costs](#costs) and the Node environment.

| `writeInitSegment` | Minified, bytes | gzip, bytes | Time for one video track, ns |
|---|---|---|---|
| This design, with the write cursor | 5,121 | 2,257 | 1,572 |
| Box objects and 17 writers | 9,375 | 3,382 | 3,852 |
| Box objects and `createDefaultWriterConfig` | 18,774 | 6,099 | Not measured |

A caller that needs box objects has them today: each box type and each writer is an export.

### A layout with four fields for each sample

hls.js, Shaka Player, and mux.js write a `trun` box with the flags 0x000f01 for video. Each sample then has four fields. The code is shorter by the rules of the section "Layout of the sample fields". The `moof` bytes of the corpus samples are then 2.05 times the bytes of this design. Each target plays both layouts. A candidate in the plan files has an input for this layout next to the layout rule. The input adds 53 minified bytes and 32 gzip bytes to `writeMediaSegment`. With the input, the `moof` box of 60 video samples has 1,048 bytes and not 580. With no input, the bytes of a call do not change, and the time ranges of the two candidates overlap. A later release can add the input with no breaking change.

### A caller that adds the length of each NAL unit

A sample can have one byte array only. A TS caller then copies each NAL unit after its length into a new array, and the writer copies that array again. The list of NAL units removes the first copy. The cost is one rule of ISO/IEC 14496-15 in a writer of ISO/IEC 14496-12 boxes, and 133 minified bytes. For 60 video samples of 3 NAL units each, a candidate with the list takes 18,306 ns. A candidate with no list takes 55,732 ns, with the copy of the caller. The numbers are from Node.

The corpus has `lengthSizeMinusOne` 3 in 77 of 77 `avcC` boxes. The first release has no input for a length of 1 or 2 bytes. A copy of the prototype with that input has 241 more minified bytes and 120 more gzip bytes in `writeMediaSegment`. The time ranges of the two builds overlap in Node. A list of NAL units comes from a demuxer, which selects the length freely, so the input saves bytes only. See question 36.

### A list of NAL units in `data`

An earlier prototype had one field for the bytes: `data` is one byte array or a list, and a list gets the lengths. The type of the value then selects the meaning.

The first caller has one sample type with a list of byte arrays. An audio sample of that type is a list with its one frame. A call with that list as `data` compiles. On that prototype, 94 audio frames then get 376 more bytes, with no error. With `nalUnits`, that call is a compile error. The field adds 130 minified bytes, with the two errors of its input check.

A second alternative has `nalUnits`, and also joins a list in `data` with no length. It adds 189 minified bytes, for a case with no caller. See question 37.

### A box object for the sample entry

The track can have `sampleEntry`: a `VisualSampleEntry` or an `AudioSampleEntry` object of the package, or a raw box. The pull request of this RFC first had that form. It permits each field value of the entry, and an entry as the bytes of a source file.

The costs are a call with 10 fields for a video track, and the writer of the sample entry in `writers`. With a raw box, the writer has no size for the `tkhd` box, and the caller passes the size again.

A complete sample entry exists only in an ISO BMFF source, and no caller of the use cases has one. A caller with such a source copies four values of the parsed entry. The fixed values of this design then replace the values of the source. A later release can add the raw form with no breaking change. See question 31.

### Another rule for the `trun` version

Two alternatives have no input. The first always writes version 1. A chunk of draft-einarsson-moq-locmaf-01 with version 0 then differs in one byte.

The second selects the version from the offsets, as an earlier prototype did. A video track with no negative offset then has version 0. CMAF, clause 9.2.5, permits that version only with an offset edit list, and draft-einarsson-moq-locmaf-02 requires version 1 for that track. See question 32.

### `sync` as the only input for the sample flags

The first release can have `sync` and no `flags` field. The four TS callers and the LOC caller have one boolean for each frame. The corpus has one of the two values of this design in 17,020 of 62,951 samples, and flags of 0 in 26,664 samples. The LOCMAF caller has the 32 bits of each sample. With `sync` only, that caller gets the bytes of 0 of 37 reference chunks. See question 16.

### Box objects in `before`

The first release does not have this form. `before` can be a list of `IsoBoxStreamable` values, as `boxes` of the initialization segment is. `writeMediaSegment` then gets a `config` parameter and calls `writeIsoBoxes`. A bundle with `writeMediaSegment` then has `writeIsoBoxes`, also for a caller with no `before` list.

Each row comes from candidate code in the plan files, with the methods of [Costs](#costs) and the Node environment. Both candidates give the bytes of 34 of 37 reference chunks. The two time columns have a call with 1 sample and one `prft` box.

| `before` | `writeMediaSegment`, minified and gzip, bytes | With `writeInitSegment`, minified and gzip, bytes | The caller has bytes, ns | The caller has a box object, ns |
|---|---|---|---|---|
| Byte arrays | 2,497 and 1,302 | 7,424 and 3,264 | 637 | 1,005 |
| `IsoBoxStreamable` values | 5,096 and 2,389 | 7,878 and 3,446 | 1,000 | 1,007 |

With byte arrays, a caller with a box object calls `writeIsoBox` first. The LOCMAF caller has a type and a payload for each box, and builds the bytes of the box for both forms. A later release can widen the type with no breaking change. See question 20.

### Names of the specification for the sample fields

The package names the fields of a `trun` sample `sampleDuration`, `sampleSize`, `sampleFlags`, and `sampleCompositionTimeOffset`. `MediaSegmentSample` can use those names. The result of `resolveTrunSamples` is then a part of the input. This design has shorter names, because a sample of `writeMediaSegment` is not a row of a `trun` box: it has `data` and `sync`. A candidate with the three long names has 84 more minified bytes and 7 more gzip bytes. See question 5.

### `type: 'video'` in place of `handlerType: 'vide'`

`'video'` and `'audio'` are the words of MSE and of the first caller. `handlerType` is the field of the `hdlr` box, and its values are the values that the writer writes. A later release adds `'text'` and `'subt'` from the same clause. See question 6.

### A `pasp` box in `boxes` only

The caller can pass the `pasp` box in `boxes`, as each other child box. The writer then has no value for the width of the `tkhd` box, and writes the width of the sample entry. Three players write this form: hls.js, Shaka Player, and mux.js.

For pixels that are not square, CMAF clause 9.2.3 requires the scaled width. ISO/IEC 14496-12, clause 8.3.2.1, recommends it. Each of the 5 corpus tracks with such pixels has the scaled width. With `pixelAspectRatio`, one value gives both fields. The field adds 182 minified bytes and 84 gzip bytes to `writeInitSegment`.

In a test, both forms gave the same picture width on Chrome 159, Chrome 53, Safari, and Firefox. A caller can still write this form: the caller passes the box in `boxes` and no field. The writer throws for the box and the field in one track. See questions 10 and 29.

### A name in `compressorname`

The writer writes 0 in each byte of `compressorname`. Two alternatives write a name.

| `writeInitSegment` | Minified bytes | gzip bytes |
|---|---|---|
| The first release: 0 for each sample entry | 5,121 | 2,257 |
| `AVC Coding` for `avc1` and `avc3` | 5,231 | 2,302 |
| A field `compressorName` in a video track | 5,329 | 2,350 |

ISO/IEC 14496-15:2004, clause 5.3.4.1.3, recommends `AVC Coding` for the AVC sample entry. That rule is a rule of one codec, and each later codec needs its own rule. The corpus has 61 `avc1` entries. 30 of them have 0, and 27 have `AVC Coding`.

A later release can add the field with no breaking change. See question 11.

### A separate package

See [Package and release](#package-and-release).

## Prior art

This RFC read the code of each project at one commit. Nobody asked the maintainers of another project a question for this RFC. Player code is evidence of the data and the needs of a caller. It is not the source of a layout or of a rule in this RFC.

| Project | Code | Use cases |
|---|---|---|
| hls.js | `src/remux/mp4-generator.ts`, `src/remux/mp4-remuxer.ts`, `src/utils/mp4-tools.ts` | 1, 5, 7, 9 |
| Shaka Player | `lib/util/mp4_generator.js`, `lib/transmuxer/`, `lib/media/content_workarounds.js` | 1, 2, 5, 6, 7, 9 |
| mux.js | `lib/mp4/mp4-generator.js`, `lib/mp4/transmuxer.js` | 1, 9 |
| dash.js | `src/mss/MssFragmentMoovProcessor.js`, `src/mss/MssFragmentMoofProcessor.js` | 4, 5, 6 |
| moq-playa | `packages/locmaf/src/reconstruct.ts`, `packages/locmaf/test-support/cmaf.ts` | 2, 6, 10, 11 |

What the three TS players write, where this design differs:

| Item | hls.js | Shaka Player | mux.js | This design |
|---|---|---|---|---|
| Brands | `isom`, `avc1` | `isom`, `avc1` | `isom`, `avc1` | `iso6` |
| `tfhd` flags | 0 | 0x00003a | 0x00003a | `default-base-is-moof`, and defaults |
| `trun` flags for video | 0x000f01 | 0x000f01 | 0x000f01 | By the layout rule |
| `sample_depends_on` of a sample that is not a sync sample | 1 | 1 | 1 | 0 |
| `sdtp` box | Yes | Yes | For video | No |
| Copies of each sample byte | 2 | 2 | 4 | 1 |

## Unresolved questions

The maintainer decided the 47 questions from 2026-12-18 to 2026-12-23. Each question has its decision.

1. **The release.** The three readers in `createDefaultReaderConfig` change the result of existing code. The section [Compatibility](#compatibility) has the three effects and the size. Version 3.0.0 has no final release. Resolved on 2026-12-18: version 3.0.0 has the three boxes in both default configurations. The rejected alternative is a minor version that keeps the three boxes out of both default configurations. A caller then adds each reader and each writer to its own configuration.
2. **The bytes after the picture parameter sets in `avcC`.** Resolved on 2026-12-21: the type has the four fields `chromaFormat`, `bitDepthLumaMinus8`, `bitDepthChromaMinus8`, and `sequenceParameterSetExtNalUnit`. In the corpus, 25 of 77 boxes have 4 bytes there, and each of them fits the layout. The source of the bit widths is a draft, so a reviewer with a published edition can confirm clause 5.3.3.1.2. The rejected alternatives are a field `extension` with the bytes, a result of `undefined` for those boxes, and no `avcC` type.
3. **The flags of a sample that is not a sync sample.** Resolved on 2026-12-21: 0x00010000. The value 0x00010000 says that the dependency is unknown. The value 0x01010000 says that the sample depends on others. That statement is false for an I picture that is not a sync sample. CMAF, clause 9.2.6, says that `sample_depends_on` should be 1 or 2. The three TS players write `sample_depends_on` 1. The corpus has 0x00010000 in 15,444 samples and 0x01010000 in 14,709 samples. Four targets play both values, and Safari buffers both. A caller can write the other value with `flags`. The rejected alternative is 0x01010000.
4. **One layout.** Resolved on 2026-12-21: the layout rule of this RFC, with no input for another layout. The rejected alternative is [a layout with four fields for each sample](#a-layout-with-four-fields-for-each-sample).
5. **The names of the sample fields.** Resolved on 2026-12-21: `duration`, `sync`, `flags`, and `compositionTimeOffset`. The rejected alternative is [the names of the specification](#names-of-the-specification-for-the-sample-fields): `sampleDuration`, `sampleFlags`, and `sampleCompositionTimeOffset`.
6. **The track discriminant.** Resolved on 2026-12-21: `handlerType` with `'vide'` and `'soun'`. The rejected alternative is [`type` with `'video'` and `'audio'`](#type-video-in-place-of-handlertype-vide).
7. **An empty `stss` box in a video track.** Resolved on 2026-12-21: the writer writes the box for each `vide` track. The writer does not have the samples of the track. CMAF, clause 7.5.17, requires the empty box for a track with a sample that is not a sync sample. Of 86 video tracks of the corpus, 3 have it and 81 have no `stss` box. Each target of the trial accepts the box. On the TV, the first video of a launch sometimes does not start, with the box and with no box. The test shows no effect of the box and does not exclude one. The rejected alternatives are no box, and a field that selects the box. A later release can add that field with no breaking change.
8. **A segment with no samples.** Resolved on 2026-12-21: the writer accepts the input. Clause 8.8.12.1 permits an empty track fragment. Safari gives an append error in both tests. The corpus has 2 `trun` boxes with no sample. Both are LOCMAF reference chunks with an `emsg` box, and the candidate writes each one with equal bytes. The rejected alternative is an error for an empty list.
9. **A list of NAL units.** Resolved on 2026-12-21: a sample can have a list of NAL units, with a length of 4 bytes. The rejected alternative is [one byte array only](#a-caller-that-adds-the-length-of-each-nal-unit). Question 37 has the field of the list.
10. **`pixelAspectRatio`.** Resolved on 2026-12-21: the field stays. The rejected alternative is [a `pasp` box in `boxes` only](#a-pasp-box-in-boxes-only).
11. **`compressorname`.** Resolved on 2026-12-21: 0 for each codec. The rejected alternatives are [a codec rule and a field for the name](#a-name-in-compressorname).
12. **`esId` other than 0 in `writeEsds`.** Resolved on 2026-12-21: the writer accepts the value. ISO/IEC 14496-14, clause 4.1.2, says "set to 0 as stored". The corpus has 95 boxes, and 20 have another value. Each of the 20 has the lower 16 bits of the track ID. Four callers write a value other than 0. A read and a write of a box do not throw, and they keep the bytes. The rejected alternatives are an error, and a type with no `esId` field.
13. **A field for the duration.** Resolved on 2026-12-21: the first release writes no duration. A later release adds `duration` and writes the value into an `mehd` box. Three players write a duration into `mvhd`, `tkhd`, and `mdhd`: hls.js, Shaka Player, and dash.js. No caller writes an `mehd` box. The corpus has 114 initialization segments, and 71 have an `mehd` box. In a test on four targets, an `mehd` box gave the duration on each target, and a duration in `mvhd` only gave it on two. The field adds 780 minified bytes and 288 gzip bytes to `writeInitSegment`.
14. **The decisions of the use cases.** Resolved on 2026-12-18. The table in [Use cases](#use-cases) stays as proposed. On 2026-12-21, the LOCMAF row of use case 2 changed to the first release, for a clear chunk. On the same day, the maintainer kept use case 3 for a later release. On 2026-12-22, use case 6 changed to the first release. Use cases 2 and 4 then also serve a protected track. See questions 33 and 34.
15. **The bytes of an `esds` box after a read and a write.** Resolved on 2026-12-18: `EsdBox` has the optional field `sizeLength`. ISO/IEC 14496-1, clause 8.3.3, permits a descriptor size in 1 to 4 bytes. In the corpus, 34 of 95 boxes use 3 or 4 bytes. Each of them has one length for every size of the box. With the field, a read and a write give equal bytes for 95 of 95 boxes. The first rejected alternative writes the least number of bytes, so those 34 boxes get shorter. The second rejected alternative returns a raw box for those 34 boxes, and use case 11 then fails for them.
16. **A `flags` field in the first release.** Resolved on 2026-12-21: the first release has `flags` next to `sync`. The ruling on the LOCMAF use case decides it. In the trial, 46 of 1,686 track fragments of the corpus keep each flags value after a write with `sync`. The rejected alternative is [`sync` as the only input](#sync-as-the-only-input-for-the-sample-flags).
17. **The brands.** Resolved on 2026-12-21: the fixed value. The writer writes the major brand `iso6`, the minor version 0, and the compatible brand `iso6`. The three TS players write `isom` and `avc1`, and their `tfhd` box has no `default-base-is-moof` flag. No target rejects a brand. CMAF, clause 7.2, says that a CMAF track should have each structural CMAF brand that it conforms to. The fixed value has no `cmfc` brand. In the corpus, 44 of 114 `ftyp` boxes have `cmfc`. The first rejected alternative is a field for the major brand, the minor version, and the compatible brands. The second rejected alternative is a field for compatible brands after `iso6`. A later release can add that field with no breaking change. A candidate of each alternative has about 330 more minified bytes. An earlier text of this pull request had the first alternative. The maintainer confirmed the fixed value on 2026-12-22.
18. **The condition for the four fields of `avcC`.** Resolved on 2026-12-21: each profile except 66, 77, and 88 has the fields. The drafts have three forms. N14837 and W14123 test `profile_idc` for 100, 110, 122, and 144. The draft of ISO/IEC 14496-15:2013 COR 1 tests `AVCProfileIndication` for the same values. A field definition of MPEG of 2020 tests that `AVCProfileIndication` is not 66, 77, or 88, and the ruling follows that form. The corpus has no box of a profile where the forms differ. A reviewer with a published edition can confirm the condition of clause 5.3.3.1.2. An earlier text of this pull request had the fields for every profile. The maintainer confirmed this ruling on 2026-12-22.
19. **A record with no such fields for a profile that has them.** Resolved on 2026-12-21: `readAvcC` reads that form, and `writeAvcC` accepts it and writes no field after the list of PPS. The syntax of the drafts gives no such form. The 2004 edition has no field there for each profile. In the corpus, 17 of 42 boxes of profile 100 end after the list of PPS. Four players write that form. Each target of the test plays both forms. The rejected alternatives are an error, and a writer that reads the SPS.
20. **The form of `before`.** Resolved on 2026-12-21: a list of byte arrays. A caller with a box object calls `writeIsoBox` first. The rejected alternative is a list of `IsoBoxStreamable` values and a `config` parameter. See [Box objects in `before`](#box-objects-in-before).
21. **The type of `defaults`.** The package has the type `TrackRunSampleDefaults` for the same three values, with the names `defaultSampleDuration`, `defaultSampleSize`, and `defaultSampleFlags`. A `trex` box of the package is assignable to that type. Resolved on 2026-12-21: `defaults?: TrackRunSampleDefaults`. The first rejected alternative is a new type with `sampleDuration`, `sampleSize`, and `sampleFlags`. The second rejected alternative has `duration`, `size`, and `flags`, as the sample fields have. A caller with a `trex` box then copies three fields.
22. **A `pasp` value of 0.** Resolved on 2026-12-21: `writeInitSegment` and `writePasp` throw for an `hSpacing` or a `vSpacing` of 0. ISO/IEC 14496-12:2026, clause 12.1.4.1, requires values of more than 0. The corpus has 23 `pasp` boxes, and none has a 0. `readPasp` reads each value.
23. **A sample duration of 0.** Resolved on 2026-12-21: `writeMediaSegment` throws for a `duration` of 0 on each sample except the last sample of the segment. ISO/IEC 14496-12:2026, clause 8.6.1.1, forbids two samples with one decoding timestamp. The writer does not have the next segment, so the last sample can have 0. The corpus has 62,899 samples with a duration in the file or in an `init.mp4` file next to it. None has a 0 before the last sample of its track fragment. The check adds 7 minified bytes to `writeMediaSegment`.
24. **Two samples with one composition time.** Resolved on 2026-12-21: `writeMediaSegment` throws for two samples of the segment with one composition time. ISO/IEC 14496-12:2026, clause 8.6.1.3.1, requires a unique composition timestamp for each sample. The corpus has 533 track fragments with composition offsets. One breaks the rule: the LOCMAF reference chunk `negative-ctos/g000_o002`. The maintainer confirmed the error on 2026-12-22 with that fact. The count before the ruling had 524 track fragments and no such case. That count did not have the 40 track fragments with a default duration in another file. The check adds 213 minified bytes and 101 gzip bytes. In Node, one call with 60 video samples takes 18,892 ns with the check and 18,033 ns with none. No number is from a device.
25. **The order of the parameter sets in `avcC`.** Resolved on 2026-12-21: `writeAvcC` throws for a parameter set with an identifier below the identifier of the set before it. ISO/IEC 14496-15:2004, clause 5.2.4.1.2, requires the ascending order. The writer reads the identifier of each set, which adds 411 minified bytes and 195 gzip bytes. The corpus has 78 `avcC` boxes, and none breaks the rule. Two boxes have one parameter set more than one time, and the writer accepts that form. The rejected alternatives are no check, and an error also for an equal identifier.
26. **A sample entry with no configuration box.** Resolved on 2026-12-21: `writeInitSegment` throws for an `avc1` or `avc3` sample entry with no `avcC` box in `boxes`, and for an `mp4a` sample entry with no `esds` box. ISO/IEC 14496-15:2004, clause 5.3.4.1.1, and ISO/IEC 14496-14:2020, clause 6.7.2, require the box. An item of `boxes` can be raw bytes with more than one box, so the check reads the size and the type of each box. The check adds 457 minified bytes and 192 gzip bytes. The corpus has 111 sample entries of the three types, and each one has the box. Chrome, Firefox, and the Chrome 53 engine give an error for a segment with no such box. The error text does not name the box. Safari gives no error for the `mp4a` case. The rejected alternatives are no check, and a check for nine sample entry types.
27. **The content of `before`.** Resolved on 2026-12-21: `writeMediaSegment` throws for an item of `before` that is not a list of complete boxes. ISO/IEC 14496-12:2026, clause 4.1, permits no data outside a box. The writer reads the size of each box, which adds 296 minified bytes and 133 gzip bytes. Chrome, Firefox, Safari, and the Chrome 53 engine give an error for a segment with an incomplete box before the `moof` box. The writer does not check the order of the boxes. Clauses 8.14.2.1 and 8.14.5.1 require a `styp` box first, and a `prft` box after it. The four targets accept the other order, and the corpus has no such case. A LOCMAF receiver writes the boxes in the order of the publisher. The rejected alternatives are no check, and a check of the order also.
28. **A `handlerType` that the type does not have.** Resolved on 2026-12-21: `writeInitSegment` throws for a `handlerType` other than `'vide'` and `'soun'`. The compiler rejects such a value for a TypeScript caller. A JavaScript caller has no such check. With no check in the writer, a call with `'audio'` writes an audio track, and a call with `'video'` gives an error that names `channelCount`. The check adds 62 minified bytes and 30 gzip bytes. A later release adds `'text'` and `'subt'`, and a call with such a value then starts to work. The rejected alternative is no check.
29. **`pixelAspectRatio` with a `pasp` box in `boxes`.** Resolved on 2026-12-21: `writeInitSegment` throws for a track with both. ISO/IEC 14496-12:2026, clause 12.1.3.2, has one `pasp` box in the syntax of the sample entry. With no check, the writer writes two boxes. In a test, no target gave an error for two boxes. Chrome, Safari, and the Chrome 53 engine used the first box, and the width of the `tkhd` box came from the field. The check adds 103 minified bytes and 42 gzip bytes. The corpus has 288 visual sample entries, and none has two `pasp` boxes. The rejected alternatives are two boxes, and no box from the field.
30. **A sample with `flags` and `sync`.** Resolved on 2026-12-21: `writeMediaSegment` throws for a sample with both fields. The type of a sample is a union of two forms, so a TypeScript caller gets a compile error. The two fields are two sources for the bit `sample_is_non_sync_sample` of clause 8.8.3.1. The check adds 88 minified bytes and 50 gzip bytes. The rejected alternatives are a `flags` value that replaces `sync`, and an error only for two values that differ.
31. **The form of the sample entry.** Resolved on 2026-12-22: flat fields of the track. The rejected alternative is [a box object](#a-box-object-for-the-sample-entry), which an earlier text of this pull request had.
32. **The version of the `trun` box.** Resolved on 2026-12-22: the input `trunVersion`, with the default 1. The writer throws for version 0 with a negative offset. The rejected alternatives are [two rules with no input](#another-rule-for-the-trun-version).
33. **The `pssh` boxes.** Resolved on 2026-12-22: the first release has `boxes` on the initialization segment. A protected Smooth Streaming track of dash.js needs the boxes. The rejected alternative is a later release.
34. **The sample auxiliary information.** Resolved on 2026-12-22: the first release writes `senc`, `saiz`, and `saio`. Three of the 37 LOCMAF reference chunks have the boxes. The rejected alternative is a later release. The prototype of the third run has this part. The section [Costs](#costs) has the size, and the section [What a playback target requires](#what-a-playback-target-requires) has the playback results.
35. **The field names of `avcC` and `esds`.** Resolved on 2026-12-22: the names of the specification, by rules 3 and 4 of the box types RFC. The rejected alternative has `sequenceParameterSets`, `pictureParameterSets`, `decoderSpecificInfo`, and `descriptorLengthSize`.
36. **The length of a NAL unit.** Resolved on 2026-12-22: 4 bytes, with no input. The rejected alternative is [an input for 1, 2, or 4 bytes](#a-caller-that-adds-the-length-of-each-nal-unit).
37. **The field for a list of NAL units.** Resolved on 2026-12-23: `nalUnits`, and `data` is one byte array. The rejected alternatives are [two forms of a list in `data`](#a-list-of-nal-units-in-data).
38. **The error message for a sample field.** Resolved on 2026-12-22: the message names the field, as each other message of the two writers does. The rejected alternative is the message of the field function, which names no field of the sample.
39. **The upper limit of `trackId` in `writeInitSegment`.** Resolved on 2026-12-23: 2^32 - 2. With 2^32 - 1, `next_track_ID` cannot be larger than the track ID, which clause 8.2.2.3 requires. `writeMediaSegment` keeps the limit 2^32 - 1.
40. **`readonly` input lists.** Resolved on 2026-12-23: each input list of the two segment writers is `readonly`. The change is in the types only.
41. **A `timescale` of 0.** Resolved on 2026-12-22: `writeInitSegment` throws. Clause 8.4.2.3 defines the timescale as the number of time units in one second. No test wrote a timescale of 0. The rejected alternative accepts the value, because no clause forbids it.
42. **One protection state for a segment.** Resolved on 2026-12-23: `writeMediaSegment` throws for a segment where only some samples have `initializationVector`, or only some have `subsamples`. CENC, clause 9.1, requires a subsample count of more than 0. draft-einarsson-moq-locmaf-02, clause 15.8, writes a count of 0 for a sample with no subsample. Draft 01 has the same text. The reference set has no such chunk. A caller can pass one subsample with 0 clear bytes for the complete sample, if the protection scheme permits that subsample. The values of that sample are then 6 bytes longer than in the layout of the draft. A later release can accept a count of 0 with no breaking change. The rejected alternative follows the draft and writes a count of 0. The maintainer ruled the same error for `encodeSencSamples` of the RFC of issue 830.
43. **A sample with more than 255 bytes of values.** Resolved on 2026-12-23: `writeMediaSegment` throws for that sample in the first release. The `saiz` box of version 0 has 8 bits for each size. With an initialization vector of 8 bytes, a sample then has at most 40 subsamples. The LOCMAF draft requires the same error. Clause 8.7.8.2 of ISO/IEC 14496-12:2026 has versions 1 and 2 with more bits. The 2015 edition, which CMAF names, has version 0 only. A later release can write the two versions with no breaking change. No target test has those versions. The rejected alternative writes version 1 for a size above 255.
44. **The trial of a protected segment.** Resolved on 2026-12-23: a prototype of this part and a run on the five targets come before the Final Decision. The run was the third run of the trial, on 2026-12-23, with the Clear Key system of Encrypted Media Extensions. Each of the five targets accepts that key system. Four targets play each protected case, and Safari decodes no protected video sample. The section [What a playback target requires](#what-a-playback-target-requires) has the results and the limits. The rejected alternative runs the trial with the implementation.
45. **Box types for `senc`, `saiz`, and `saio`.** Resolved on 2026-12-23: not in this RFC. `writeMediaSegment` needs no box type to write the three boxes. The RFC of issue 830 has the types, the readers, and the writers. [Pull request 831](https://github.com/streaming-video-technology-alliance/common-media-library/pull/831) has that RFC, and [pull request 832](https://github.com/streaming-video-technology-alliance/common-media-library/pull/832) has the code. Both are merged. A reader of `senc` needs the size of the initialization vector, which is in the `tenc` box and not in `senc`. That RFC has the decision for the size. The fields `initializationVector` and `subsamples` of a sample have the names of that RFC. The rejected alternative adds the types to this RFC.
46. **The names of two inputs.** Resolved on 2026-12-23: `trunVersion` on the track of a media segment, and `boxes` on the initialization segment. The rejected names for the first input are `trackRunVersion` and `version`. The rejected names for the second input are `pssh` and `moovBoxes`. An earlier text of this pull request had `pssh` on the track, a list for `pssh` boxes only.
47. **A list in `data` from a caller with no compiler check.** Resolved on 2026-12-23: `writeMediaSegment` throws for a `data` value that is not a `Uint8Array`. The type of a sample permits one `Uint8Array` in `data`. An earlier prototype accepted a list of NAL units in `data`, and a JavaScript caller can still pass one. The prototype of the third run gave no error for that call. The sample then had one byte of 0 for each item of the list. The check adds 65 minified bytes and 32 gzip bytes to `writeMediaSegment`. The rejected alternative is no check.

## Future possibilities

- The additions of the section [How a later release adds a part](#how-a-later-release-adds-a-part).
- Types for `hvcC`, `dac3`, `dec3`, `dOps`, `av1C`, and `btrt`. The corpus has 95, 1, 2, 0, 4, and 143 of them.
- Fields for the brands, the duration, the handler name, and the compressor name of the initialization segment.
- An edit of a segment that returns the size of the `moof` box in one pass, for use case 5.
- A `sample_description_index` in `tfhd`. The LOCMAF caller writes it for a value other than the `trex` default. The reference set has 0 such chunks.
- A raw sample entry, for a caller with an ISO BMFF source.
- An input for a NAL unit length of 1 or 2 bytes.
- Three more inputs for a CMAF track. The first is an offset edit list. The second is a matrix in `tkhd` for a rotated video. The third is an `stss` box in an audio track. CMAF requires each one under a condition, and each input can be an optional field.

## Final Decision

Accepted on 2026-12-23. [Unresolved questions](#unresolved-questions) has the decision on each question.

A player that converts a stream to fragmented MP4 writes the two segments with its own code today. The package gets one function for each segment, and the caller passes its own samples. The default configurations change for the `avcC`, `esds`, and `pasp` boxes, so the change is part of version 3.0.0.

The trial of a protected stream has limits. No target ran the `cbcs` scheme, and Safari decoded no protected video sample. The section [What a playback target requires](#what-a-playback-target-requires) has each limit.

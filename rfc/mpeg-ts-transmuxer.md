---
status: draft
---

# RFC: MPEG-2 TS transmuxer (`@svta/cml-transmux`)

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-11 |
| **Package** | `@svta/cml-transmux` (new) |
| **Breaking change** | No |
| **Issue** | None yet |

## Summary

A new package converts HLS segments in MPEG-2 Transport Stream (TS) format into fragmented MP4. A player appends the output to a `SourceBuffer`. The package also converts HLS packed audio segments.

```ts
import { aacCodec, avcCodec, createTsTransmuxer } from '@svta/cml-transmux'

const transmuxer = createTsTransmuxer({ codecs: [avcCodec, aacCodec] })

export function transmuxSegment(segment: Uint8Array): Uint8Array<ArrayBuffer>[] {
	const buffers: Uint8Array<ArrayBuffer>[] = []

	for (const track of transmuxer.flush(segment).tracks) {
		if (track.init) {
			buffers.push(track.init)
		}
		buffers.push(track.data)
	}

	return buffers
}
```

The package differs from the existing transmuxers in four ways.

- Each codec is one import. A bundle for H.264 and AAC contains no HEVC code.
- The signatures contain no player type.
- The default repairs nothing. The result reports each defect of the stream.
- `@svta/cml-iso-bmff` writes the boxes. `@svta/cml-id3` and `@svta/cml-608` decode metadata and captions.

## Motivation

A player needs a transmuxer where MSE does not accept TS. The table shows the results of two probes on 2026-12-11.

| `MediaSource.isTypeSupported` | Chrome 159 | Firefox 162 | LG TV with webOS 22 (Chrome 87) |
|---|---|---|---|
| `video/mp2t` with H.264 and AAC | true | false | false |
| `video/mp2t` with HEVC or AC-3 | false | false | false |
| `audio/aac` | true | false | true |

On the TV, `addSourceBuffer` threw for every `video/mp2t` type. One packed AAC segment in an `audio/aac` buffer produced a buffered range and played.

Safari, Tizen, Chromecast, and a TV with Chrome 53 were not tested. Shaka Player does not use the TS parser of any browser. Video.js 10 reports that an append of TS in Chromium produces no buffered range.

A player has three options today, and each has a cost.

1. **Use the transmuxer of hls.js or Shaka Player.** Each has about 7,000 lines inside the player. The signatures take player types, such as `Fragment` and `shaka.extern.Stream`. An adopter cannot import either transmuxer alone.
2. **Use mux.js.** The package reads H.264 and AAC only. It has no types and no `exports` field. Its transmuxer includes caption and ID3 code that the adopter cannot remove.
3. **Write a transmuxer.** Video.js 10 has none, and its engine removes every TS rendition before selection.

No surveyed library offers one import for each codec, a typed API without player types, and defect reports in the result.

## Guide-level explanation

### Convert a segment

`createTsTransmuxer` returns an object with three functions. `flush(segment)` converts a whole segment and returns every track from one pass.

A track of the result has `init` only when the codec configuration is new. The first result has `init` for each track. A later result has `init` again after a change of the parameter sets, such as a change of rendition.

A parameter set can also change inside a segment. The changed set then stays in its sample, and the result reports a `PARAMETER_SET_CHANGE` defect. See [Why `avc1` and where the parameter sets are](#why-avc1-and-where-the-parameter-sets-are).

### Convert chunks

`push(chunk)` accepts a chunk of any size. A chunk can end inside a packet or inside a frame. The result contains the samples that are complete. `flush()` returns the remaining samples.

```ts
import { aacCodec, avcCodec, createTsTransmuxer, type TransmuxResult } from '@svta/cml-transmux'

const transmuxer = createTsTransmuxer({ codecs: [avcCodec, aacCodec] })

export async function transmuxStream(
	body: ReadableStream<Uint8Array>,
	onResult: (result: TransmuxResult) => void,
): Promise<void> {
	const reader = body.getReader()

	for (;;) {
		const { done, value } = await reader.read()
		if (done) {
			break
		}
		onResult(transmuxer.push(value))
	}

	onResult(transmuxer.flush())
}
```

### Set the timestamp offset

The `tfdt` box of the output holds the time of the stream. The package does not move the timeline to zero. Each track reports its start times and its end times in 90 kHz units. Every PTS and DTS of the API has that unit.

```ts
import type { TransmuxedTrack } from '@svta/cml-transmux'

export function getTimestampOffset(track: TransmuxedTrack, segmentStart: number): number {
	return segmentStart - track.startPts / 90000
}
```

### Report a discontinuity or a seek

Call `reset()` before a segment that does not follow the previous segment. Examples are a seek, an `EXT-X-DISCONTINUITY` tag, and the first segment after a gap. `reset()` removes the partial data, the parameter sets, and the reference time for the rollover. The next result has `init` again.

A stream with a separate audio rendition needs two transmuxers. Both must extend their timestamps to one timeline. Pass the time of one track to the other transmuxer: `audio.reset(videoTrack.startPts)`. The call in the other direction, `video.reset(audioTrack.startPts)`, is also correct. The same call corrects a seek that passes a rollover.

A change of rendition at the next segment needs no `reset()`.

### Read the defects

The package does not repair a stream. The result lists what it found.

```ts
import type { TransmuxResult } from '@svta/cml-transmux'

export function hasAudioGap(result: TransmuxResult): boolean {
	return result.defects.some(defect => defect.code === 'AUDIO_GAP')
}
```

An adopter that needs a repair uses the two steps of the transmuxer separately. `createTsDemuxer` returns the samples. The adopter changes the samples and then calls the segment writers of `@svta/cml-iso-bmff`. See [The demuxer](#the-demuxer) for an example.

### Read metadata and captions

`result.metadata` has one entry for each ID3 PES packet, with its PTS. `getId3Frames` of `@svta/cml-id3` decodes the bytes.

The video samples keep their SEI NAL units, and the package has no caption code. `extractCta608DataFromSample` of `@svta/cml-608` reads the caption bytes of one sample. The function needs the position and the size of that sample. The `tfdt`, `tfhd`, and `trun` boxes of the output give those values and the PTS.

The `data` of a track starts with its `moof` box. So `dataOffset` of the `trun` box is the position of the first sample in `data`.

```ts
import { Cta608Parser, extractCta608DataFromSample, type CaptionScreen } from '@svta/cml-608'
import {
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
	readTfdt,
	readTfhd,
	readTrun,
	resolveTrunSamples,
} from '@svta/cml-iso-bmff'
import type { TransmuxedTrack } from '@svta/cml-transmux'

const readers = { tfdt: readTfdt, tfhd: readTfhd, trun: readTrun }

const parser = new Cta608Parser(
	1,
	{
		newCue(startTime: number, endTime: number, screen: CaptionScreen) {
			console.log(startTime, endTime, screen.getDisplayText())
		},
	},
	null,
)

export function readCaptions(track: TransmuxedTrack): void {
	const { data } = track
	const boxes = readIsoBoxes(data, { readers })
	const tfdt = findIsoBox(boxes, box => isIsoBoxType('tfdt', box))
	const tfhd = findIsoBox(boxes, box => isIsoBoxType('tfhd', box))
	const trun = findIsoBox(boxes, box => isIsoBoxType('trun', box))

	if (!tfdt || !trun) {
		return
	}

	const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
	const captions: { time: number; field1: number[] }[] = []
	let position = trun.dataOffset ?? 0
	let dts = tfdt.baseMediaDecodeTime

	for (const sample of resolveTrunSamples(trun, tfhd)) {
		const size = sample.sampleSize ?? 0
		const [field1] = extractCta608DataFromSample(view, position, size)

		if (field1.length) {
			const pts = dts + (sample.sampleCompositionTimeOffset ?? 0)
			captions.push({ time: pts / track.timescale, field1 })
		}

		position += size
		dts += sample.sampleDuration ?? 0
	}

	captions.sort((a, b) => a.time - b.time)

	for (const { time, field1 } of captions) {
		parser.addData(time, field1)
	}
}
```

The samples are in decode order, and a caption decoder needs presentation order. The example sorts the caption bytes by PTS. The sort covers one result, and that is correct for a whole segment. With `push`, sort the caption bytes of every result of the segment together.

The example reads field 1 of CEA-608 only, for the channel CC1.

### Convert packed audio

`createPackedAudioTransmuxer` has the same three functions and the same result. It reads the first timestamp from the ID3 PRIV frame of the segment.

```ts
import { aacCodec, createPackedAudioTransmuxer } from '@svta/cml-transmux'

const transmuxer = createPackedAudioTransmuxer({ codec: aacCodec })
```

The `codec` must be an audio codec. A video codec is a compile error.

### Read MP3

The transmuxers write no MP3 track. `mpegAudioCodec` is a codec for `createTsDemuxer` only. A player appends the frames of the demuxer to an `audio/mpeg` buffer. The `codec` string of the track is `mp3` for layers 1, 2, and 3, as in hls.js and Shaka Player.

```ts
import { createTsDemuxer, mpegAudioCodec } from '@svta/cml-transmux'

const demuxer = createTsDemuxer({ codecs: [mpegAudioCodec] })

export function readMp3Frames(segment: Uint8Array): Uint8Array[] {
	const frames: Uint8Array[] = []

	for (const track of demuxer.flush(segment).tracks) {
		for (const sample of track.samples) {
			frames.push(...sample.units)
		}
	}

	return frames
}
```

Each frame is a view over the input. `mpegAudioCodec` in the config of a transmuxer is a compile error.

A packed audio segment with MP3 needs no conversion. The player appends the segment to an `audio/mpeg` buffer. `getId3Timestamp` of `@svta/cml-id3` returns the first timestamp for `timestampOffset`.

## Reference-level explanation

### Exports of the first release

| Export | Kind | Purpose |
|---|---|---|
| `createTsTransmuxer` | function | TS to fragmented MP4 |
| `createPackedAudioTransmuxer` | function | Packed audio to fragmented MP4 |
| `createTsDemuxer` | function | TS to samples |
| `avcCodec`, `aacCodec` | constant | One codec each, for the demuxer and the transmuxers. `avcCodec` is a video codec. `aacCodec` is an audio codec. |
| `mpegAudioCodec` | constant | The audio codec for MP3. For the demuxer only. |
| `TransmuxError` | class | The error of the package, with a `code` |
| `StreamDefectCode`, `TransmuxErrorCode` | constant and type | An object with one member for each code, and the type of its values |
| `STREAM_DEFECT_CODE_AUDIO_GAP` and 21 more | constant | One constant for each code. See [Constants for the codes](#constants-for-the-codes). |

The segment writers are not in this package. See [Use of other packages](#use-of-other-packages). HEVC, AC-3, and E-AC-3 are later additions. See [Future possibilities](#future-possibilities).

### Types

```ts
export type TsTransmuxerConfig = {
	/** The codecs that the transmuxer reads. A stream of another type produces an `UNSUPPORTED_STREAM` defect. */
	codecs: readonly TransmuxCodec[]
}

export type PackedAudioTransmuxerConfig = {
	/** The codec of the segments. */
	codec: TransmuxCodec<'audio'>
}

export type DemuxCodec<T extends 'video' | 'audio' = 'video' | 'audio'> = {
	/** The media type of the codec. */
	readonly type: T
}

export type TransmuxCodec<T extends 'video' | 'audio' = 'video' | 'audio'> = DemuxCodec<T> & {
	/** The container of the output. A codec with no MP4 output is a `DemuxCodec` only. */
	readonly container: 'mp4'
}

export type TsTransmuxer = {
	/** Convert the samples that are complete after `data`. */
	push(data: Uint8Array): TransmuxResult
	/** Convert `data`, if present, and every remaining sample. */
	flush(data?: Uint8Array): TransmuxResult
	/**
	 * Remove all state. Call before a segment that does not follow the previous one.
	 * `expectedTime` is the expected time of the next sample in 90 kHz units, after the rollover extension.
	 */
	reset(expectedTime?: number): void
}

export type TransmuxResult = {
	tracks: TransmuxedTrack[]
	metadata: TimedMetadataSample[]
	defects: StreamDefect[]
}

export type TransmuxedTrack = {
	/** The `track_ID` of the track in the output. */
	id: number
	type: 'video' | 'audio'
	/** The codec string of RFC 6381, such as `avc1.64001f`. */
	codec: string
	/** The unit of the `tfdt` box and of the sample durations. 90000 for video. The sample rate for audio. */
	timescale: number
	/** `ftyp` and `moov`. Present when the codec configuration is new. */
	init?: Uint8Array<ArrayBuffer>
	/** `moof` and `mdat`. */
	data: Uint8Array<ArrayBuffer>
	sampleCount: number
	/** The DTS of the first sample. Each of the four times is in 90 kHz units, after the rollover extension. */
	startDts: number
	/** The lowest PTS of the samples. */
	startPts: number
	/** The DTS of the last sample plus the duration of that sample. */
	endDts: number
	/** The highest PTS of the samples plus the duration of that sample. */
	endPts: number
	/** `true` when the first sample is a sync sample. */
	startsWithSync: boolean
}

export type TimedMetadataSample = {
	/** The PTS in 90 kHz units, after the rollover extension. */
	pts: number
	/** The payload of the PES packet. A view over the PES buffer. */
	data: Uint8Array
}

export type StreamDefect = {
	code: StreamDefectCode
	/** The PID of the stream, when the defect belongs to one stream. */
	pid?: number
	/** The time of the defect in 90 kHz units, when the defect has a time. */
	time?: number
	/** The size of a gap or an overlap in 90 kHz units. */
	duration?: number
}
```

An end time includes the duration of a sample. So `endPts` is the end of the time range that the track adds to a buffer. An end time of an audio track can have a fraction of a unit. So can the `duration` of an audio defect. The package does not round these values.

A `DemuxCodec` has one public member, `type`. A `TransmuxCodec` has a second public member, `container`. An adopter passes the object in `codecs` or in `codec` and does not call its other members. Those members are not part of the public contract, so a later release can change them.

`avcCodec` and `aacCodec` are `TransmuxCodec` objects. `mpegAudioCodec` is a `DemuxCodec<'audio'>`. A `TransmuxCodec` is also a `DemuxCodec`, so the demuxer accepts all three.

### The demuxer

```ts
export type TsDemuxerConfig = {
	/** The codecs that the demuxer reads. A stream of another type produces an `UNSUPPORTED_STREAM` defect. */
	codecs: readonly DemuxCodec[]
}

export function createTsDemuxer(config: TsDemuxerConfig): TsDemuxer

export type TsDemuxer = {
	push(data: Uint8Array): DemuxResult
	flush(data?: Uint8Array): DemuxResult
	reset(expectedTime?: number): void
}

export type DemuxResult = {
	tracks: DemuxedTrack[]
	metadata: TimedMetadataSample[]
	defects: StreamDefect[]
}

export type DemuxedTrack = {
	pid: number
	type: 'video' | 'audio'
	codec: string
	timescale: number
	/**
	 * The codec configuration box of the sample entry, such as `avcC` or `esds`. `IsoRawBox` is a type of `@svta/cml-iso-bmff`.
	 * Absent for a track of `mpegAudioCodec`.
	 */
	config?: IsoRawBox
	width?: number
	height?: number
	/** The pixel aspect ratio of the SPS, as the two fields of the `pasp` box. Absent if the SPS states no ratio. */
	hSpacing?: number
	vSpacing?: number
	channelCount?: number
	sampleRate?: number
	samples: MediaSample[]
}

export type MediaSample = {
	/** In 90 kHz units, after the rollover extension. */
	pts: number
	dts: number
	/** In `timescale` units of the track. */
	duration: number
	sync: boolean
	/**
	 * The NAL units of a video sample, or the one frame of an audio sample. Views over the PES buffer.
	 * The demuxer removes no parameter set.
	 */
	units: Uint8Array[]
}
```

`createTsTransmuxer` calls the demuxer and the segment writers of `@svta/cml-iso-bmff`. It adds the sequence number and the comparison that decides when `init` is present. It also removes a parameter set by rule 16.

`config` is a raw box. `writeInitSegment` copies a raw box, so the caller needs no writer for it. A track of `mpegAudioCodec` has no `config`, because the transmuxers write no MP3 track. `readAvcC` and `readEsds` return its fields.

This example writes a track of the demuxer with the segment writers. An adopter changes `track.samples` before the call of `writeMedia`.

```ts
import { encodeSampleFlags, writeAvc1, writeInitSegment, writeMediaSegment } from '@svta/cml-iso-bmff'
import type { DemuxedTrack } from '@svta/cml-transmux'

const SYNC = encodeSampleFlags({ sampleDependsOn: 2 })
const NON_SYNC = encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 })

export function writeVideoInit(track: DemuxedTrack): Uint8Array<ArrayBuffer> {
	return writeInitSegment(
		{
			trackId: 1,
			timescale: track.timescale,
			handlerType: 'vide',
			sampleEntry: {
				type: 'avc1',
				dataReferenceIndex: 1,
				width: track.width ?? 0,
				height: track.height ?? 0,
				horizResolution: 72,
				vertResolution: 72,
				frameCount: 1,
				compressorName: '',
				depth: 24,
				boxes: track.config ? [track.config] : [],
			},
		},
		{ writers: { avc1: writeAvc1 } },
	)
}

export function writeMedia(track: DemuxedTrack, sequenceNumber: number): Uint8Array<ArrayBuffer> {
	const toTimescale = (time: number): number => Math.round((time * track.timescale) / 90000)

	return writeMediaSegment({
		trackId: 1,
		sequenceNumber,
		baseMediaDecodeTime: toTimescale(track.samples[0].dts),
		nalUnitLengthSize: track.type === 'video' ? 4 : undefined,
		samples: track.samples.map(sample => ({
			sampleDuration: sample.duration,
			sampleFlags: sample.sync ? SYNC : NON_SYNC,
			sampleCompositionTimeOffset: toTimescale(sample.pts - sample.dts),
			data: sample.units,
		})),
	})
}
```

The times of a sample are in 90 kHz units, and `baseMediaDecodeTime` is in `timescale` units. `writeMediaSegment` throws a `RangeError` for a value that is not an integer, so the example rounds. `writeMedia` needs a track with one sample or more.

The output of this example keeps every parameter set in its samples, as in hls.js and Shaka Player. See [Why `avc1` and where the parameter sets are](#why-avc1-and-where-the-parameter-sets-are) for the risk.

The example writes no `pasp` box. An adopter adds that box to `boxes` as a raw box, from `hSpacing` and `vSpacing`.

### Contract

Input:

1. A TS segment has 188-byte packets and one program. The demuxer reads the first program of the PAT (rule 34).
2. The demuxer reads the first video stream and the first audio stream of the PMT that have a codec in `codecs`. The ID3 stream is the first stream of the PMT with `stream_type` 0x15. The demuxer reads no descriptor of that stream.
3. A PMT can arrive after the first media packet. The demuxer keeps the packets until it has the PMT. The first release does not support a TS playlist with an `EXT-X-MAP` tag. RFC 8216 permits a segment of such a playlist to have no PAT and no PMT. That segment gives the error `PROGRAM_TABLE_MISSING`.
4. The caller decrypts an encrypted segment before the call.

State:

5. The demuxer keeps a partial packet, a partial PES packet, and a partial audio frame between calls. It also keeps the last parameter sets and the reference time for the rollover. `flush` ends the input. `flush` removes the PAT, the PMT, the continuity counters, and the previous video DTS, so the next input needs its own PAT and PMT. `flush` also removes a partial packet and reports `PARTIAL_PACKET`. The end of the previous audio frame stays after `flush`. `flush` with no byte since the last `flush` or `reset` returns a result with no track. That result has no defect, except a `PARTIAL_FRAME_DROPPED` defect of `reset` (rule 6).
6. `flush` leaves a partial audio frame in the state. `flush` copies that frame, so the state has no view over an input buffer after `flush` returns. The next `push` or `flush` completes the frame. `reset` removes the frame and reports `PARTIAL_FRAME_DROPPED` in the next result.

Timestamps:

7. The demuxer extends each 33-bit PTS and DTS. It adds or subtracts 2^33 while the difference from the previous timestamp of the same stream is more than 2^32. After `reset(expectedTime)`, the first timestamp uses `expectedTime` in place of the previous timestamp. After `reset()` with no argument, the first timestamp stays as it is.
8. The `tfdt` box has version 1 and holds the first DTS of the fragment in `timescale` units.
9. The duration of an audio sample is the frame size of the codec, such as 1024 for AAC-LC. The time of an audio sample is the `tfdt` time plus the durations of the earlier samples. The PTS of a later PES packet does not change that time.
10. The duration of a video sample is the DTS of the next sample minus its own DTS. `push` therefore keeps the last video sample until the next sample arrives. A sample that is absent with `SAMPLE_WITHOUT_PARAMETER_SET` counts as the next sample. The track then has no sample for the time of that absent sample.
11. At `flush`, the last video sample takes the duration of the sample before it. This value is the one estimate in the output. A single video sample with no sample before it has the duration 0.
12. The `trun` box has version 1. A sample with a PTS before its DTS has a negative composition time offset.

Output:

13. Each track has its own initialization segment with one `trak` box. Video has `track_ID` 1 and audio has `track_ID` 2.
14. One result has at most one `moof` and one `mdat` for each track. A track with no complete sample is absent from `tracks`.
15. The first result of a track has `init`, and so does the first result after `reset()`. A later result has `init` when the codec configuration at its first sample differs from the last `init`. For a video track, that first sample must also be a sync sample.
16. The H.264 sample entry is `avc1`. The `avcC` box of each `init` has the parameter sets. The transmuxer removes a parameter set from a sample if the set equals a set of the last `init`. The last `init` can be the `init` of the same result. A parameter set that differs stays in its sample, and the result reports `PARAMETER_SET_CHANGE`. Every other NAL unit stays in the sample, with a 4-byte length.
17. Every allocated result is a `Uint8Array<ArrayBuffer>` that owns its buffer. A caller in a Worker can transfer it.

Runtime:

18. The package uses no API that Chrome 53 lacks and a polyfill cannot add. It uses no `BigInt`, and it passes each 64-bit value to the box writers as a `number`.
19. Every function is synchronous and runs on the main thread or in a Worker. A caller that must limit the length of one task calls `push` with chunks.

Video samples:

20. A video sample starts at each access unit delimiter NAL unit. If the demuxer found no access unit delimiter since the last `flush` or `reset`, a video sample starts at each PES packet. If a PES packet has a delimiter, each sample of that PES packet starts at a delimiter. With no open sample, an SPS or a PPS before the first delimiter goes to the kept parameter sets and to no sample. Every other NAL unit there is absent, with no report.
21. A video sample has the PTS and the DTS of the PES packet in which the sample starts. If that PES packet has no PTS, the sample is absent, and the result reports `PES_WITHOUT_PTS`. NAL units before the start of that sample join the open sample. Bytes before the first start code of a PES packet continue the NAL unit in progress. With no NAL unit in progress, the demuxer removes those bytes with no report.
22. The demuxer reads the pixel aspect ratio of the SPS. If the ratio is present and is not 1:1, the `avc1` sample entry has a `pasp` box with that ratio.

Input buffers:

23. The demuxer can keep views over a buffer of `push`. The caller must not change that buffer before the next `flush` or `reset` returns. A result of `createTsDemuxer` can hold views over a buffer of `push`. The caller must not change that buffer while it uses such a result. A result of a transmuxer holds no view over an input buffer.

Packets:

24. The expected continuity counter of a packet with a payload is the previous counter of the same PID plus 1, modulo 16. For a packet with no payload, the expected counter is the previous counter. The first packet of a PID has no expected counter. Neither has a packet with the discontinuity indicator. The demuxer checks the PIDs that it reads: the PAT, the PMT, the selected streams, and the ID3 stream. A packet with `INVALID_ADAPTATION_FIELD` sets the previous counter and has no expected counter.
25. A packet with a payload is a duplicate packet under three conditions. It repeats the counter of the previous packet of the same PID. That previous packet also has a payload. Each byte equals the byte of that previous packet, except the PCR fields. The demuxer removes one duplicate packet after each original packet, with no report. A packet with the discontinuity indicator needs the first two conditions only. See [Duplicate packets](#duplicate-packets).
26. The demuxer checks the `CRC_32` field of a PAT section and of a PMT section. The check is the CRC decoder model of Annex A of ISO/IEC 13818-1. A section is not a PAT or a PMT in four cases. The CRC decoder gives a result other than zero. The `section_syntax_indicator` is 0. The `section_length` is above 1021, or the first two bits of a length field are not '00'. The `program_info_length` or a stream entry of a PMT passes the end of the section. The demuxer then waits for the next section, with no report.

Sync samples:

27. A video sample is a sync sample if it has an IDR slice. A sample is also a sync sample under two conditions. An SPS is in the same sample. Every slice after that SPS has the type I or SI. The players hls.js and Shaka Player have a similar rule, in which the last slice decides.

Track configuration:

28. The `config` of a video track has every SPS and every PPS that the demuxer keeps. The demuxer keeps one set for each id, and a new set replaces the set with the same id. The demuxer also keeps a set of a sample that is absent. The first slice of each sample names a PPS, and that PPS names an SPS. If the demuxer keeps no set with one of those ids, the sample is absent, and the result reports `SAMPLE_WITHOUT_PARAMETER_SET`. The SPS of the first sample of the result gives `width`, `height`, and `codec`. If that sample has no slice, the last SPS gives those fields. A set can be only in an absent sample after the first sample of the result. The `config` of that result then does not have the set, and the `config` of the next result has it.

Changes inside one result:

29. A PMT can change inside one input. The PES packet in progress of a PID that leaves the PMT then ends as at `flush`. A track continues on a new PID if the codec is the same. Another codec ends the track and starts a new track of the same type.
30. An audio format change inside one result also ends the track and starts a new track of the same type. The audio format is the `codec` string, the sample rate, the channel count, and the `config` of the track. A demuxer result can therefore have two tracks of one type.

Fields of a packet:

31. The `stream_id` decides the header form of a PES packet, as Table 2-21 of ISO/IEC 13818-1 states. A PES packet with a `stream_id` that has no optional header is absent, with no report. Those values are 0xBC, 0xBE, 0xBF, 0xF0, 0xF1, 0xF2, 0xF8, and 0xFF.
32. The demuxer does not read the `transport_error_indicator`. The semantics of that field in ISO/IEC 13818-1 have no rule for a decoder. The demuxer also does not check the limits of clause 2.4.3.5 for the discontinuity indicator. It does not count the stuffing bytes of a PES header. Clause 2.4.3.7 states that a decoder discards those bytes.
33. A packet with `SCRAMBLED_PACKET` and the `payload_unit_start_indicator` ends the PES packet in progress of its PID, as the start of the next PES packet does. A packet with `INVALID_ADAPTATION_FIELD` ends no PES packet.

Program tables:

34. A PAT can have more than one section. The demuxer reads the `section_number` of each section. The first program of the PAT is the first program of the section with the lowest `section_number` that has a program. A version of the PAT applies when the demuxer has every section of that version, from 0 to the `last_section_number`. Until then, the earlier version applies.
35. A section on the PMT PID is the PMT only if its `program_number` equals the `program_number` of that PAT entry.
36. A packet can have more than one section. The demuxer reads each section that starts in a packet. The read ends at the end of the payload or at a stuffing byte 0xFF.
37. A PMT section with no stream entry gives no error. At a discontinuity of the PSI version number, clause 2.4.3.5 of ISO/IEC 13818-1 requires such a section and then a complete PMT. The PES packets in progress end as in rule 29. The demuxer then waits for the next PMT, as in rule 3. If no PMT with a stream entry follows, `flush` throws `PROGRAM_TABLE_MISSING`.
38. If the first program of the PAT gets another `program_number`, the PES packets in progress end as in rule 29. The demuxer then waits for a PMT of that program, as in rule 37. A new PMT PID for the same `program_number` changes no stream until a PMT arrives on that PID.

The package writes no log output.

### Defects and errors

A defect has a defined output. The package writes the output and reports the defect.

| `StreamDefectCode` | Meaning | Output |
|---|---|---|
| `UNSUPPORTED_STREAM` | A `stream_type` with no codec in `codecs` | The stream is absent |
| `CONTINUITY_ERROR` | A continuity counter that is not the expected counter of rule 24, on a packet that is not a duplicate packet | Unchanged |
| `AUDIO_GAP` | The PTS of a PES packet is later than the end of the previous frame, by one frame or more | The later samples of the fragment are earlier than their PTS, by `duration` |
| `AUDIO_OVERLAP` | The PTS of a PES packet is earlier than the end of the previous frame, by one frame or more | The later samples of the fragment are later than their PTS, by `duration` |
| `NO_SYNC_AT_START` | The first video sample after `reset` is not a sync sample | Unchanged |
| `SAMPLE_WITHOUT_PARAMETER_SET` | A video sample arrived before any SPS and PPS, or its first slice names a PPS or an SPS that the demuxer does not keep (rule 28) | The sample is absent |
| `PARAMETER_SET_CHANGE` | A parameter set differs from the sets of the last `init` | The set stays in its sample |
| `PARTIAL_FRAME_DROPPED` | `reset` removed a partial frame | The frame is absent |
| `PES_WITHOUT_PTS` | An audio PES packet or an ID3 PES packet has no PTS, or a video sample starts in a PES packet with no PTS | The packet or the sample is absent |
| `PTS_BEFORE_DTS` | A PTS is less than its DTS | Unchanged. The offset in the `trun` box is negative. |
| `INVALID_ADAPTATION_FIELD` | The adaptation field of a packet is longer than the packet, `adaptation_field_control` is 0, or the `adaptation_field_length` is not a value that ISO/IEC 13818-1 permits. The permitted values are 0 to 182 with a payload, and 183 with no payload. | The packet is absent |
| `INVALID_PES_PACKET` | A PES packet does not start with the start code prefix, its header does not fit in the PES packet, or it lacks the bits '10' that its `stream_id` requires. Three more cases give the same code: `PTS_DTS_flags` '01', a wrong fixed bit in the PTS or the DTS field, and a `PES_packet_length` of 0 on a PID that is not video. | The PES packet is absent |
| `PARTIAL_PES_PACKET` | A PES packet has no start in the input since the last `reset`, is not complete at `flush`, or is not complete when the next PES packet of the PID starts. Payload bytes after the `PES_packet_length` of a complete PES packet give the same code. | The bytes are absent. A complete PES packet stays. |
| `PARTIAL_PACKET` | The input has a partial TS packet at `flush` | The bytes of the partial packet are absent |
| `SCRAMBLED_PACKET` | A packet with a payload has a `transport_scrambling_control` other than 0 | The packet is absent |

Five codes have a `time`: `PTS_BEFORE_DTS`, `AUDIO_GAP`, `AUDIO_OVERLAP`, `SAMPLE_WITHOUT_PARAMETER_SET`, and `NO_SYNC_AT_START`. The `time` is the PTS of the PES packet or of the sample, after rule 7. A defect of a TS packet, of a PES header, or of a call has no `time`.

A PES packet is not complete if it has fewer bytes than its `PES_packet_length` field states. A video PES packet with a length of 0 is complete. The header of a PES packet does not fit in two cases. In the first case, the stated header length ends after the last byte of the PES packet. In the second case, the PTS and DTS fields end after the stated header length.

An SPS that the demuxer cannot read counts as no SPS for `SAMPLE_WITHOUT_PARAMETER_SET`.

The two audio defects follow these rules:

- The end of a frame is the PTS of its PES packet plus the frame sizes to that end.
- A difference of less than one frame has no report, as in hls.js. At 44.1 kHz, a frame is not a whole number of 90 kHz units. Most PES packets then have a small difference.
- A difference does not pass to the next result. Each result takes the time of its `tfdt` box from its own first PTS. After an `AUDIO_GAP`, the buffer has the gap at the join of the two results.

An error is an input that the demuxer cannot read or that the output cannot hold. The package throws a `TransmuxError`. An error of `@svta/cml-iso-bmff` for a value of the input does not reach the caller.

| `TransmuxError.code` | Meaning |
|---|---|
| `SYNC_BYTE_MISSING` | A packet does not start with 0x47 |
| `PROGRAM_TABLE_MISSING` | The input ended, has at least one byte, and has no PAT or no PMT. A PMT with no stream entry counts as no PMT (rule 37). |
| `NO_SUPPORTED_STREAM` | The PMT has a stream entry and has no stream with a codec in `codecs` |
| `INVALID_AUDIO_HEADER` | An audio frame header has a reserved or invalid value |
| `UNSUPPORTED_AUDIO_FORMAT` | An audio frame is valid, and the package cannot convert it |
| `DTS_NOT_INCREASING` | A video DTS is not greater than the previous DTS of the stream. See [Why few conditions throw](#why-few-conditions-throw). |
| `VALUE_OUT_OF_RANGE` | A value of the stream does not fit its field of the output |

`UNSUPPORTED_AUDIO_FORMAT` has three cases:

- An MP3 frame in the free format. The header of such a frame has no frame length.
- An ADTS frame with more than one raw data block.
- An ADTS header with a `channel_configuration` of 0. The frame then has the channel layout, not the header.

`VALUE_OUT_OF_RANGE` has four cases:

- A time below 0. `reset(expectedTime)` can extend the first timestamp below 0.
- A composition time offset outside a signed 32-bit value.
- A sample duration above 32 bits.
- A width or a height above 16 bits.

After an error, the state of the transmuxer is not defined. The caller calls `reset()`.

### Constants for the codes

Each code is a string. The package exports one constant for each code, an object that collects the constants, and the type of the values. The other CML packages have the same pattern for a list of codes.

```ts
import type { ValueOf } from '@svta/cml-utils'

export const STREAM_DEFECT_CODE_AUDIO_GAP = 'AUDIO_GAP' as const

export const StreamDefectCode = {
	AUDIO_GAP: STREAM_DEFECT_CODE_AUDIO_GAP,
} as const

export type StreamDefectCode = ValueOf<typeof StreamDefectCode>
```

The block shows one of the 15 codes of `StreamDefectCode`. `TransmuxErrorCode` has the same form for its 7 codes, with the prefix `TRANSMUX_ERROR_CODE_`. A comparison with the string also compiles, as in `defect.code === 'AUDIO_GAP'`.

### Use of other packages

| Package | Use |
|---|---|
| `@svta/cml-iso-bmff` | The segment writers and the box writers. The write cursor has the capacity of the complete fragment, so each fragment is one allocation. |
| `@svta/cml-id3` | `getId3Timestamp` for packed audio |
| `@svta/cml-utils` | Shared helpers |

This RFC depends on the [RFC for the segment writers](https://github.com/streaming-video-technology-alliance/common-media-library/pull/827) of `@svta/cml-iso-bmff`. That package has no segment writer and no codec configuration box today. That RFC adds these exports in release 3.1.0:

- `writeInitSegment` for an initialization segment and `writeMediaSegment` for a media segment.
- Readers and writers for `avcC` and `esds`. The second release of this package needs `hvcC`, `dac3`, and `dec3`.

Other callers can use these exports without TS code, such as a packager that converts LOC objects to CMAF. The first release of this package waits for that release of `@svta/cml-iso-bmff`.

### Trial build

The Final Decision needs these measurements. The RFC has no numbers yet.

| Measurement | Method |
|---|---|
| Time for one segment | The same segments through the trial build, hls.js, and mux.js. Node, Chrome 53, and an LG webOS TV. |
| Longest main thread task | One segment on the TV, as a whole segment and in chunks |
| Allocated bytes for one segment | One process for each variant |
| Bundle size | H.264 and AAC only, then each added codec. Rollup and tsdown. |
| Output | The output plays in Chrome, Firefox, and Safari. `ffprobe` reads the same timestamps from the input and the output. |
| Parameter set change | A stream with a changed set inside a segment, with and without a key frame. Chrome, Firefox, Safari, Chrome 53, and the TV. |
| Range errors | A check of each value, and a `catch` around the call of the segment writer. Bundle size and time for one segment. |
| Pixel aspect ratio | An anamorphic stream with and without the `pasp` box. Chrome, Firefox, Safari, and the TV. |
| One video sample | A fragment with a single video sample of duration 0 (rule 11). Chrome, Firefox, Safari, Chrome 53, and the TV. |
| Captions | A stream with CEA-608 captions through the caption example of the guide. The text of the cues equals the text from hls.js for the same segments. |

## Drawbacks

- **The need is smaller than it was.** Chromium now accepts TS with H.264 and AAC in MSE. The package then matters for Firefox, for the tested TV, for other codecs, and for browsers where the TS parser fails.
- **No repair in the first release.** hls.js contains 19 corrective behaviours. A stream that plays in hls.js can show a gap with this package. Shaka Player contains no repair between segments, which suggests that the cost may be acceptable. This RFC did not test that claim.
- **Defective streams are the main maintenance cost.** The remuxer of hls.js has about 1,300 lines, and most of them handle defects. Reports for a stream that does not play will arrive at CML.
- **hls.js and Shaka Player may not adopt the package.** Each has a working transmuxer with years of fixes.
- **A fragment with a changed parameter set may not conform.** See [Why `avc1` and where the parameter sets are](#why-avc1-and-where-the-parameter-sets-are).
- **An equal DTS is an error.** hls.js and Shaka Player write a duration of 0 for that sample. A stream with an equal DTS plays in those players and fails in this package.
- **Codec parsers are new in CML.** The package needs readers for SPS, ADTS, and MPEG audio headers. No CML package has them today.
- **The package needs a new release of `@svta/cml-iso-bmff`.** The segment writers need their own RFC first. An adopter on version 1 or 2 must migrate.

## Rationale and alternatives

### Why no repair by default

A repair hides a defect from the party that can correct it. A repair also depends on the player: hls.js uses its limit for a buffer hole, and it checks the user agent in five places. The result of this package gives the caller the facts, and the lower-level functions give the caller the samples. A later RFC can add a repair as a separate export when an adopter reports the need.

### Why few conditions throw

The package throws only when the demuxer cannot read the input or the output cannot hold it. A lower DTS needs a negative sample duration, and the `trun` box has none. An equal DTS gives two samples with the same decoding timestamp. Clause 8.6.1.1 of ISO/IEC 14496-12:2026 forbids that case. A PTS before its DTS fits in a `trun` box of version 1, so that condition is a defect.

A video sample before the first SPS and PPS is absent, with a defect. Section 3 of RFC 8216 says that a segment SHOULD contain an IDR. It also says that a client can discard the frames before the first IDR. An error loses the whole segment. With the defect, the output starts at the first sample that has its parameter sets.

### Where a video sample starts

hls.js and Shaka Player start a video sample at each access unit delimiter. For a stream with no access unit delimiter, both start a sample at each PES packet. hls.js has that second rule since 2017. Two streams of the first adopter have an access unit delimiter and one frame in each PES packet.

The rule changes no timestamp and removes no sample, so the rule is not a repair. Nobody read ISO/IEC 13818-1 for this rule.

### Duplicate packets

ISO/IEC 13818-1, clause 2.4.3.3, permits duplicate packets. They are two consecutive packets of one PID, and only two, with the same continuity counter. Both have a payload. Each byte of the duplicate packet equals the original packet, except a PCR value. Rule 25 has the same three conditions. For the discontinuity state, clause 2.4.3.5 states that a decoder may discard the second packet. The same clause requires that a stream loses no data by that. The clauses are from the 08/23 edition of ITU-T H.222.0, which has the same text as ISO/IEC 13818-1:2023. The player hls.js has no duplicate rule, and its optional continuity check reports a repeated counter. Shaka Player has no continuity check.

### Why `avc1` and where the parameter sets are

hls.js and Shaka Player write `avc1`. Both put the parameter sets in `avcC` and also leave them in the samples. ISO/IEC 14496-15 may permit parameter sets in the samples of `avc3` only. Nobody read the clause again for this RFC.

The transmuxer removes each parameter set that is equal to a set of the last `init`. A stream can change its parameter sets only at the first sample of a result. The samples of such a stream then contain no parameter set. That output is valid under both readings, and it is smaller.

A parameter set can also change inside a call, or at a sample that is not a sync sample. A new initialization segment cannot carry that change. After each initialization segment, MSE drops every frame until the next random access point. Sections 5.5.7 and 5.5.8 of the Working Draft of 2026-11-09 have that rule. The changed set therefore stays in its sample, as in both players, and the result reports the defect.

That choice has two costs:

- A fragment with a changed set in a sample may not conform to ISO/IEC 14496-15, by the reading above.
- No test for this RFC appended such a fragment to a browser or a TV. hls.js depends on the behaviour for every change other than width, height, and pixel ratio. Shaka Player depends on it for every change inside one stream and one discontinuity sequence.

`avc1` needs a new initialization segment for each change at the first sample of a result. `avc3` avoids that cost. The tested TV reports support for `avc3`. Tizen and a TV with Chrome 53 were not tested, and neither player writes it.

### Why codecs are imports

hls.js removes HEVC and AC-3 with a build flag. An adopter of a published package has no build flag. An import that the bundler can remove gives the same result. The HEVC parser has 772 lines in hls.js and 916 lines in Shaka Player.

### Why two levels

The demuxer alone serves a caller that does not need MP4, such as a WebCodecs pipeline or a stream inspector. The segment writers are in `@svta/cml-iso-bmff`, so a caller with its own samples needs no TS code. `createTsTransmuxer` is the function that a player calls.

### Why functions and not classes

A factory function returns a plain object. A minifier can shorten its internals, and a bundler can remove an unused helper. This rule is the same as in the cursor API of `@svta/cml-iso-bmff`.

### Rejected alternatives

| Alternative | Reason |
|---|---|
| Contribute a standalone build to hls.js | The transmuxer takes `HlsConfig`, events, and `Fragment`. The repairs depend on the player. |
| Wrap mux.js | H.264 and AAC only, no types, 118 kB minified |
| WebAssembly (vinyl-transmux, libav.js) | One binary for all codecs. Old TV browsers need a JavaScript path. |
| Use the TS parser of the browser | Firefox and the tested TV have none. Two players report failures in Chromium. The README shows the probe results, so an adopter can decide. |
| Put the code in `@svta/cml-mse` | The package works without MSE, in a Worker and in Node |
| Put all the code in `@svta/cml-iso-bmff` | TS is ISO/IEC 13818-1. That package gains a peer dependency on `@svta/cml-id3`. A breaking change of the new API is a major version of a stable package. |
| The name `@svta/cml-mpeg-ts` | Packed audio is not TS |
| An error for a parameter set that changes inside a call | Both players play such a stream |
| More than one fragment for a track in one result | Every caller must handle a list. A change without a key frame still loses frames, by the MSE rule. |
| Every parameter set stays in the samples, as in both players | Every fragment then has the conformance risk, not only a fragment with a change |
| `push(data)` and `flush()` with no argument | A whole segment needs two calls and produces two fragments for each track. The second fragment has one video frame. |
| One object that owns the video transmuxer and the audio transmuxer | A player loads the two renditions independently. `reset(expectedTime)` gives both the same timeline. |
| A time below 0 set to 0, as in hls.js | That change is a repair, and the default repairs nothing |
| A `RangeError` of `@svta/cml-iso-bmff` for a value of the stream | The adopter then catches two error classes |
| A check of the codec at the call of `createPackedAudioTransmuxer` | The mistake then shows only at run time. A type shows it at compile time. |
| An MP3 track with the `.mp3` sample entry, as in hls.js and Shaka Player | No tested target accepts MP3 in MP4. `AudioSampleEntryType` of `@svta/cml-iso-bmff` has no `.mp3`. |
| An MP3 track with the `mp4a` sample entry and an `esds` box | Neither player writes that layout. The tested Chromium build reports no support for `mp4a.6b` and `mp4a.69`. |
| An `UNSUPPORTED_STREAM` defect, or an error, for `mpegAudioCodec` in a transmuxer | The mistake then shows only at run time. A type shows it at compile time. |
| One config type for `createTsDemuxer` and `createTsTransmuxer` | A later option of the transmuxer only then also appears on the demuxer |
| A video sample only at an access unit delimiter | A stream with no access unit delimiter plays in both players and gives no video in this package |
| A video sample at each PES packet, with no test for an access unit delimiter | A PES packet with two frames becomes one sample with no report |
| The codes as unions of string literals only | The other CML packages export an object for a list of codes |
| An object for the codes with no constant for each code | A bundler keeps the whole object when the adopter reads one member |
| A copy of each input buffer | The design keeps views over the input until the one allocation for each fragment |
| An error for an invalid adaptation field or for a PES packet with no start code prefix | An error loses the whole segment. The defect loses one packet or one PES packet. |
| No report for a PES packet with no start code prefix, as in hls.js and Shaka Player | The result reports each defect of the stream |
| A `CONTINUITY_ERROR` for a duplicate packet, with the output unchanged | The payload of the duplicate packet is then in the PES packet two times |
| A defect for each duplicate packet that the demuxer removes | A stream with duplicate packets may conform to ISO/IEC 13818-1 |
| `INVALID_AUDIO_HEADER` for valid audio that the package cannot convert | The caller cannot separate a broken stream from a stream that the package does not support |
| The ADTS rules of hls.js and Shaka Player: 1,024 samples for every frame, and a channel count of 0 | The durations are wrong for a frame with more than one raw data block, with no report |
| No `pasp` box in the first release | A browser can then show anamorphic video with the wrong width. hls.js and Shaka Player write the box. |
| `endPts` as the PTS of the last sample | With B-frames, the last sample does not have the highest PTS. The caller must also add a duration that the result does not have. |
| The PTS difference as the duration of an audio sample | A small PTS error then changes a duration by one sample. hls.js uses that design for MP3 and AC-3 only. Shaka Player writes the frame size. |
| `reset(expectedTime, timescale)`, with the track times in `timescale` units | Two units for time stay on the API. A call with the wrong pair compiles. |
| Two reset functions, as in hls.js | hls.js separates a segment that is not contiguous from a discontinuity. No state of this design survives either event. |

## Prior art

| Library | Codecs from TS | API | Repairs | Use in parts |
|---|---|---|---|---|
| hls.js | H.264, HEVC, AAC, MP3, AC-3 | Inside the player | 19, five by user agent | No |
| Shaka Player | H.264, HEVC, AAC, MP3, AC-3, E-AC-3, Opus | Plugin interface of the player | 7, none between segments | No |
| mux.js 7.1.1 | H.264, AAC | Stream classes with events | Silence for audio gaps, GOP alignment | Deep imports |
| mpegts.js 1.8.2 | H.264, H.265, AV1, AAC, MP3, AC-3, E-AC-3, Opus | Player only | Silent AAC for gaps | No |
| vinyl-transmux 5.0.0 | H.264, AAC | `transmux(bytes)`, WebAssembly | Not stated | One binary |
| mediabunny 1.66.7 | H.264, HEVC, AAC, MP3, AC-3, E-AC-3, DTS | File conversion | None documented | By format |

Designs that this RFC takes from the two players:

- Views over the input until one allocation for each fragment.
- An initialization segment that the result contains only after a change (Shaka Player).
- The sample rate as the audio timescale.
- State for a partial PES packet and a split frame (hls.js).

## Unresolved questions

1. **Do Tizen and a TV with Chrome 53 accept TS in MSE?** The tested TV does not. No test ran on the other targets of the first adopter.
2. **Is the packed audio transmuxer necessary in the first release?** Chrome reports support for `audio/aac`. The tested TV played a packed AAC segment from an `audio/aac` buffer. The player then sets `timestampOffset` from the ID3 timestamp. Firefox does not accept `audio/aac`. Recommendation: keep the export, because one output format for all platforms is simpler for a player.
3. **Which output does MP3 need?** The tested TV reports no support for MP3 in MP4. It reports support for `audio/mpeg`. A player on that TV can pass the frames of `createTsDemuxer` to an `audio/mpeg` buffer. The alternative is an output option of the transmuxer. **Decision of 2026-12-16:** the first release writes no MP3 track in MP4. `mpegAudioCodec` is a codec for the demuxer only. A Chromium 156 build of a desktop application also reports no support for MP3 in MP4. That build reports support for `audio/mpeg`. hls.js appends the frames to an `audio/mpeg` buffer when the browser accepts that type.
4. **Does each target read a changed parameter set from a sample of an `avc1` track?** hls.js and Shaka Player depend on that behaviour. The trial build must test a stream with such a change on each target. A second point is open. A caller that uses only `push` can get many results that do not start with a sync sample. The next `init` is then late.
5. **What does the transmuxer write for two tracks of one type in one result?** A PMT change or an audio format change inside one input gives the demuxer result two tracks of one type (rules 29 and 30). Rule 14 permits one `moof` for each track. The implementation must define the output before the Final Decision. None of the 109 TS test files of Shaka Player has such a change.
6. **What does the transmuxer write for a video track with a time that has no sample?** A sample that is absent with `SAMPLE_WITHOUT_PARAMETER_SET` leaves such a time in the track (rule 10). With the durations of rule 10, the later samples of that fragment start earlier than their DTS. The implementation must define the output before the Final Decision. No TS test file of Shaka Player has the case.

## Future possibilities

- HEVC (`stream_type` 0x24), AC-3 (0x81), and E-AC-3 (0x87) as new codec exports. The first adopter requires them, so they are the second release.
- Repairs as separate exports: silent AAC frames for a gap, and removal of the frames before the first sync sample.
- SAMPLE-AES, as decryption or as conversion to a protected track. The first adopter requires it. The design needs a sample stream and its key format.
- One initialization segment with two tracks, for one `SourceBuffer`.
- A probe that reads the first timestamp of a segment from the PES headers.
- The map section of a TS playlist with an `EXT-X-MAP` tag, as an input before the first segment.
- An MP3 track in MP4, when a target accepts that output.

## Final Decision

Pending review.

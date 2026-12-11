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
- The default changes no timestamp. The result reports each defect of the stream.
- `@svta/cml-iso-bmff` writes the boxes. `@svta/cml-id3` and `@svta/cml-608` decode metadata and captions.

## Motivation

A player needs a transmuxer where MSE does not accept TS. The table shows the result of a probe on 2026-12-11.

| `MediaSource.isTypeSupported` | Chrome 159 | Firefox 162 |
|---|---|---|
| `video/mp2t` with H.264 and AAC | true | false |
| `video/mp2t` with HEVC or AC-3 | false | false |

Safari, Tizen, webOS, and Chromecast were not tested. Shaka Player does not use the TS parser of any browser. Video.js 10 reports that an append of TS in Chromium produces no buffered range.

A player has three options today, and each has a cost.

1. **Use the transmuxer of hls.js or Shaka Player.** Each has about 7,000 lines inside the player. The signatures take player types, such as `Fragment` and `shaka.extern.Stream`. An adopter cannot import either transmuxer alone.
2. **Use mux.js.** The package reads H.264 and AAC only. It has no types and no `exports` field. Its transmuxer includes caption and ID3 code that the adopter cannot remove.
3. **Write a transmuxer.** Video.js 10 has none, and its engine removes every TS rendition before selection.

No surveyed library offers one import for each codec, a typed API without player types, and defect reports in the result.

## Guide-level explanation

### Convert a segment

`createTsTransmuxer` returns an object with three functions. `flush(segment)` converts a whole segment and returns every track from one pass.

A track of the result has `init` only when the codec configuration is new. The first result has `init` for each track. A later result has `init` again after a change of the parameter sets, such as a change of rendition.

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

The `tfdt` box of the output holds the time of the stream. The package does not move the timeline to zero. Each track reports its first timestamps in the units of its timescale.

```ts
import type { TransmuxedTrack } from '@svta/cml-transmux'

export function getTimestampOffset(track: TransmuxedTrack, segmentStart: number): number {
	return segmentStart - track.startPts / track.timescale
}
```

### Report a discontinuity or a seek

Call `reset()` before a segment that does not follow the previous segment. Examples are a seek, an `EXT-X-DISCONTINUITY` tag, and the first segment after a gap. `reset()` removes the partial data, the parameter sets, and the reference time for the rollover. The next result has `init` again.

A stream with a separate audio rendition needs two transmuxers. Both must extend their timestamps to one timeline. Pass the time of one track to the other transmuxer: `audio.reset(videoTrack.startPts)`. The value is in 90 kHz units. The same call corrects a seek that passes a rollover.

A change of rendition at the next segment needs no `reset()`.

### Read the defects

The package does not repair a stream. The result lists what it found.

```ts
import type { TransmuxResult } from '@svta/cml-transmux'

export function hasAudioGap(result: TransmuxResult): boolean {
	return result.defects.some(defect => defect.code === 'AUDIO_GAP')
}
```

An adopter that needs a repair uses the two steps of the transmuxer separately. `createTsDemuxer` returns the samples. The adopter changes the samples and then calls `writeInitSegment` and `writeMediaSegment`.

### Read metadata and captions

`result.metadata` has one entry for each ID3 PES packet, with its PTS. `getId3Frames` of `@svta/cml-id3` decodes the bytes.

The video samples keep their SEI NAL units. `extractCta608DataFromSample` of `@svta/cml-608` reads the captions from the `mdat` box of the output.

### Convert packed audio

`createPackedAudioTransmuxer` has the same three functions and the same result. It reads the first timestamp from the ID3 PRIV frame of the segment.

```ts
import { aacCodec, createPackedAudioTransmuxer } from '@svta/cml-transmux'

const transmuxer = createPackedAudioTransmuxer({ codec: aacCodec })
```

## Reference-level explanation

### Exports of the first release

| Export | Kind | Purpose |
|---|---|---|
| `createTsTransmuxer` | function | TS to fragmented MP4 |
| `createPackedAudioTransmuxer` | function | Packed audio to fragmented MP4 |
| `createTsDemuxer` | function | TS to samples |
| `writeInitSegment` | function | A demuxed track to `ftyp` and `moov` |
| `writeMediaSegment` | function | The samples of a demuxed track to `moof` and `mdat` |
| `avcCodec`, `aacCodec`, `mpegAudioCodec` | constant | One codec each |
| `TransmuxError` | class | The error of the package, with a `code` |

HEVC, AC-3, and E-AC-3 are later additions. See [Future possibilities](#future-possibilities).

### Types

```ts
export type TsTransmuxerConfig = {
	/** The codecs that the transmuxer reads. A stream of another type produces an `UNSUPPORTED_STREAM` defect. */
	codecs: readonly TransmuxCodec[]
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
	/** 90000 for video. The sample rate for audio. */
	timescale: number
	/** `ftyp` and `moov`. Present when the codec configuration is new. */
	init?: Uint8Array<ArrayBuffer>
	/** `moof` and `mdat`. */
	data: Uint8Array<ArrayBuffer>
	sampleCount: number
	/** The timestamps of the first and last samples, in `timescale` units, after the rollover extension. */
	startDts: number
	startPts: number
	endDts: number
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

A `TransmuxCodec` is an opaque object. An adopter passes it in `codecs` and does not call its members. Its members are not part of the public contract, so a later release can change them.

### Lower-level functions

```ts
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
	/** The codec configuration box of the sample entry, such as `avcC` or `esds`, as a raw box. */
	config: { type: string, bytes: Uint8Array<ArrayBuffer> }
	width?: number
	height?: number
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
	/** The NAL units of a video sample, or the one frame of an audio sample. Views over the PES buffer. */
	units: Uint8Array[]
}

export function writeInitSegment(track: DemuxedTrack): Uint8Array<ArrayBuffer>

export function writeMediaSegment(track: DemuxedTrack, sequenceNumber: number): Uint8Array<ArrayBuffer>
```

`createTsTransmuxer` calls these functions and adds two things: the sequence number, and the comparison that decides when `init` is present.

### Contract

Input:

1. A TS segment has 188-byte packets and one program. The demuxer reads the first program of the PAT.
2. The demuxer reads the first video stream and the first audio stream of the PMT that have a codec in `codecs`.
3. A PMT can arrive after the first media packet. The demuxer keeps the packets until it has the PMT.
4. The caller decrypts an encrypted segment before the call.

State:

5. The demuxer keeps a partial packet, a partial PES packet, and a partial audio frame between calls. It also keeps the last parameter sets and the reference time for the rollover.
6. `flush` leaves a partial audio frame in the state. The next `push` or `flush` completes the frame. `reset` removes the frame and reports `PARTIAL_FRAME_DROPPED` in the next result.

Timestamps:

7. The demuxer extends each 33-bit PTS and DTS. It adds or subtracts 2^33 until the value is within 2^32 of the previous timestamp of the same stream. After `reset(expectedTime)`, the first timestamp uses `expectedTime` in place of the previous timestamp. After `reset()` with no argument, the first timestamp stays as it is.
8. The `tfdt` box has version 1 and holds the first DTS of the fragment in `timescale` units.
9. The duration of an audio sample is the frame size of the codec, such as 1024 for AAC-LC.
10. The duration of a video sample is the DTS of the next sample minus its own DTS. `push` therefore keeps the last video sample until the next sample arrives.
11. At `flush`, the last video sample takes the duration of the sample before it. This value is the one estimate in the output.

Output:

12. Each track has its own initialization segment with one `trak` box. Video has `track_ID` 1 and audio has `track_ID` 2.
13. One result has at most one `moof` and one `mdat` for each track. A track with no complete sample is absent from `tracks`.
14. `init` is present when the bytes of the codec configuration differ from the bytes of the last `init` of that track.
15. The H.264 sample entry is `avc1`. The parameter sets are in the `avcC` box, and the writer removes them from the samples. Every other NAL unit stays in the sample, with a 4-byte length.
16. Every allocated result is a `Uint8Array<ArrayBuffer>` that owns its buffer. A caller in a Worker can transfer it.

Runtime:

17. The package uses no API that Chrome 53 lacks and a polyfill cannot add. It uses no `BigInt`, and it passes each 64-bit value to the box writers as a `number`.
18. Every function is synchronous and runs on the main thread or in a Worker. A caller that must limit the length of one task calls `push` with chunks.

The package writes no log output.

### Defects and errors

A defect has a defined output. The package writes the output and reports the defect.

| `StreamDefectCode` | Meaning | Output |
|---|---|---|
| `UNSUPPORTED_STREAM` | A `stream_type` with no codec in `codecs` | The stream is absent |
| `CONTINUITY_ERROR` | A continuity counter that is not the expected value | Unchanged |
| `AUDIO_GAP` | The first PTS of a frame is later than the end of the previous frame | Unchanged. The caller sees `duration`. |
| `AUDIO_OVERLAP` | The first PTS of a frame is earlier than the end of the previous frame | Unchanged |
| `NO_SYNC_AT_START` | The first video sample after `reset` is not a sync sample | Unchanged |
| `PARTIAL_FRAME_DROPPED` | `reset` removed a partial frame | The frame is absent |
| `PES_WITHOUT_PTS` | An audio PES packet has no PTS | The packet is absent |

An error has no defined output. The package throws a `TransmuxError`.

| `TransmuxError.code` | Meaning |
|---|---|
| `SYNC_BYTE_MISSING` | A packet does not start with 0x47 |
| `PROGRAM_TABLE_MISSING` | The input ended and has no PAT or no PMT |
| `NO_SUPPORTED_STREAM` | The PMT has no stream with a codec in `codecs` |
| `PARAMETER_SET_MISSING` | A video sample arrived before any SPS and PPS |
| `INVALID_AUDIO_HEADER` | An audio frame header has a reserved or invalid value |
| `DTS_NOT_INCREASING` | A DTS is not greater than the previous DTS of the stream |
| `PTS_BEFORE_DTS` | A PTS is less than its DTS |

After an error, the state of the transmuxer is not defined. The caller calls `reset()`.

### Use of other packages

| Package | Use |
|---|---|
| `@svta/cml-iso-bmff` | `createIsoBoxWriteCursor`, the box writers, `encodeSampleFlags`. The cursor has the capacity of the complete fragment, so each fragment is one allocation. |
| `@svta/cml-id3` | `getId3Timestamp` for packed audio |
| `@svta/cml-utils` | Shared helpers |

`@svta/cml-iso-bmff` has no writer for `avcC`, `esds`, or the other codec configuration boxes. The new package builds the bytes of each box and passes it as a raw box. See [Unresolved questions](#unresolved-questions).

### Trial build

The Final Decision needs these measurements. The RFC has no numbers yet.

| Measurement | Method |
|---|---|
| Time for one segment | The same segments through the trial build, hls.js, and mux.js. Node, Chrome 53, and an LG webOS TV. |
| Longest main thread task | One segment on the TV, as a whole segment and in chunks |
| Allocated bytes for one segment | One process for each variant |
| Bundle size | H.264 and AAC only, then each added codec. Rollup and tsdown. |
| Output | The output plays in Chrome, Firefox, and Safari. `ffprobe` reads the same timestamps from the input and the output. |

## Drawbacks

- **The need is smaller than it was.** Chromium now accepts TS with H.264 and AAC in MSE. The package then matters for Firefox, for other codecs, and for browsers where the TS parser fails.
- **No repair in the first release.** hls.js contains 19 corrective behaviours. A stream that plays in hls.js can show a gap with this package. Shaka Player contains no repair between segments, which suggests that the cost may be acceptable. This RFC did not test that claim.
- **Defective streams are the main maintenance cost.** The remuxer of hls.js has about 1,300 lines, and most of them handle defects. Reports for a stream that does not play will arrive at CML.
- **hls.js and Shaka Player may not adopt the package.** Each has a working transmuxer with years of fixes.
- **Codec parsers are new in CML.** The package needs readers for SPS, ADTS, and MPEG audio headers. No CML package has them today.
- **The package needs `@svta/cml-iso-bmff` 3.** An adopter on version 1 or 2 must migrate first.

## Rationale and alternatives

### Why no repair by default

A repair hides a defect from the party that can correct it. A repair also depends on the player: hls.js uses its limit for a buffer hole, and it checks the user agent in five places. The result of this package gives the caller the facts, and the lower-level functions give the caller the samples. A later RFC can add a repair as a separate export when an adopter reports the need.

### Why codecs are imports

hls.js removes HEVC and AC-3 with a build flag. An adopter of a published package has no build flag. An import that the bundler can remove gives the same result. The HEVC parser has 772 lines in hls.js and 916 lines in Shaka Player.

### Why two levels

The demuxer alone serves a caller that does not need MP4, such as a WebCodecs pipeline or a stream inspector. The two write functions alone serve a caller with its own samples. `createTsTransmuxer` is the function that a player calls.

### Why functions and not classes

A factory function returns a plain object. A minifier can shorten its internals, and a bundler can remove an unused helper. This rule is the same as in the cursor API of `@svta/cml-iso-bmff`.

### Rejected alternatives

| Alternative | Reason |
|---|---|
| Contribute a standalone build to hls.js | The transmuxer takes `HlsConfig`, events, and `Fragment`. The repairs depend on the player. |
| Wrap mux.js | H.264 and AAC only, no types, 118 kB minified |
| WebAssembly (vinyl-transmux, libav.js) | One binary for all codecs. Old TV browsers need a JavaScript path. |
| Use the TS parser of the browser | Firefox has none. Two players report failures in Chromium. |
| Put the code in `@svta/cml-mse` | The package works without MSE, in a Worker and in Node |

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

1. **Do the target TVs accept TS in MSE?** The first adopter is a player engine for smart TVs with a minimum of Chrome 53. Nobody tested `video/mp2t` on webOS or Tizen for this draft. Recommendation: test it before the trial build, because the result sets the platforms that need the package.
2. **Is a first release with no repair acceptable?** Recommendation: yes. Add a repair by RFC when an adopter shows a stream that needs it.
3. **Which defects throw?** `DTS_NOT_INCREASING` and `PTS_BEFORE_DTS` throw in this draft, because a `trun` box cannot hold a negative duration. hls.js sorts and rewrites these samples.
4. **Where do the writers of `avcC`, `esds`, `dac3`, and `dec3` live?** Recommendation: in the new package for the first release. A later RFC can move them to `@svta/cml-iso-bmff`, where a reader of the same boxes also has a use.
5. **Is `flush(data?)` the right form?** The alternative is `push(data)` and `flush()` only. A whole segment then produces two fragments for each track, and the second has one video frame.
6. **Is `reset(expectedTime)` the right form?** A live channel passes a rollover every 26.5 hours. A stream with TS video and packed audio has two transmuxers, and each extends its timestamps alone. The alternative is one object that owns both transmuxers.
7. **Is one reset enough?** hls.js has two: one for a segment that is not contiguous, and one for a discontinuity. This draft has one, because no state of this design survives either event.
8. **`avc1` with parameter sets removed, or `avc3`?** ISO/IEC 14496-15 may permit parameter sets in the samples of `avc3` only. Nobody read the clause again for this draft. `avc1` has the wider device support.
9. **Package name.** `@svta/cml-transmux` names the task. `@svta/cml-mpeg-ts` names the specification, as `@svta/cml-iso-bmff` does, but packed audio is not TS.
10. **Should the README describe the TS parser of Chromium as an alternative?**

## Future possibilities

- HEVC (`stream_type` 0x24), AC-3 (0x81), and E-AC-3 (0x87) as new codec exports. The first adopter requires them, so they are the second release.
- Repairs as separate exports: silent AAC frames for a gap, and removal of the frames before the first sync sample.
- SAMPLE-AES, as decryption or as conversion to a protected track. The first adopter requires it. The design needs a sample stream and its key format.
- One initialization segment with two tracks, for one `SourceBuffer`.
- A probe that reads the first timestamp of a segment from the PES headers.
- Readers and writers for the codec configuration boxes in `@svta/cml-iso-bmff`.

## Final Decision

Pending review.

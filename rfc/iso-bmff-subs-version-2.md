---
status: draft
---

# RFC: Version 2 of the `subs` box and the `ssrt` box

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, at compile time. `SubSampleInformationBox` becomes a union of two forms. The release is a major version, 3.0.0. See [Compatibility](#compatibility). |

## Summary

The 2026 edition of ISO/IEC 14496-12 adds version 2 of the `subs` box and a new `ssrt` box. `readSubs` and `writeSubs` get the version 2 layout. The package gets `readSsrt` and `writeSsrt`.

```ts
import { createDefaultReaderConfig, findIsoBox, isIsoBoxType, readIsoBoxes } from '@svta/cml-iso-bmff'

declare const segment: Uint8Array

const boxes = readIsoBoxes(segment, createDefaultReaderConfig())
const subs = findIsoBox(boxes, box => isIsoBoxType('subs', box))

if (subs && subs.isShortRef === undefined) {
	// Version 0 or 1: every sub-sample has every field.
	console.log(subs.entries[0]?.subsamples[0]?.subsamplePriority)
} else if (subs) {
	// Version 2: a sub-sample has its own properties or an index into the `ssrt` box.
	for (const subsample of subs.entries[0]?.subsamples ?? []) {
		console.log(subsample.subsampleSize, subsample.referenceIdx ?? subsample.discardable)
	}
}
```

This RFC depends on the [unknown box version RFC](https://github.com/streaming-video-technology-alliance/common-media-library/pull/800). With that RFC, `readSubs` returns `undefined` for version 3 and above.

## Motivation

Clause 8.7.7 of the 2026 edition defines three versions of the `subs` box. Versions 0 and 1 store four fields for each sub-sample. Version 2 stores a size, and then one of two forms:

- An index into the table of a `ssrt` box (clause 8.7.10). The table has the properties of sub-samples that occur many times.
- The properties of the sub-sample, where the priority and the codec parameters are optional.

Version 2.1.0 reads a version 2 box with the layout of version 0. A probe with three boxes shows the result:

| Version 2 box | Result in 2.1.0 |
|---|---|
| One entry with three sub-samples | `RangeError` from `readIsoBoxes` |
| One entry with one sub-sample | `RangeError` from `readIsoBoxes` |
| No entry | A box with an empty `entries` |

With the unknown box version RFC alone, a version 2 box is a raw box. A caller then keeps the bytes and gets no fields.

The types of version 2.1.0 cannot describe a version 2 sub-sample, because three of its four fields are required. The type change is a breaking change. Version 3.0.0 is the release for that change.

## Guide-level explanation

### Read

`readSubs` returns one of two forms. The form with `isSize16Bits` and `isShortRef` is a version 2 box. A test of `isShortRef` narrows the type, as the example of the [Summary](#summary) shows.

A version 2 sub-sample has `referenceIdx`, or it has `discardable` and `cspLengthMinus1`. An optional field of the box is `undefined` in the object. The specification gives the value 0 to an absent priority and to absent codec parameters, so a caller reads them with `?? 0`.

`readSsrt` returns the table. An index of a `subs` box refers to the `ssrt` box with the same `flags` value in the same container.

### Write

```ts
import {
	writeIsoBoxes,
	writeSsrt,
	writeSubs,
	type SubSampleInformationBox,
	type SubSampleReferenceTableBox,
} from '@svta/cml-iso-bmff'

const ssrt: SubSampleReferenceTableBox = {
	type: 'ssrt',
	version: 0,
	flags: 0,
	isShortRef: 1,
	entries: [{ discardable: 0, cspLengthMinus1: 3, codecSpecificParameters: 0x01000000 }],
}

const subs: SubSampleInformationBox = {
	type: 'subs',
	version: 2,
	flags: 0,
	isSize16Bits: 1,
	isShortRef: 1,
	entries: [
		{
			sampleDelta: 1,
			subsamples: [
				{ subsampleSize: 100, referenceIdx: 0 },
				{ subsampleSize: 20, discardable: 1, cspLengthMinus1: 0 },
			],
		},
	],
}

const bytes = writeIsoBoxes([ssrt, subs], { writers: { ssrt: writeSsrt, subs: writeSubs } })
```

## Reference-level explanation

### Types

```ts
import type { FullBox, SubSampleInformationSubsample } from '@svta/cml-iso-bmff'

export type SubSampleReferenceTableEntry = {
	discardable: number
	cspLengthMinus1: number
	subsamplePriority?: number
	codecSpecificParameters?: number
}

export type SubSampleReferenceTableBox = FullBox & {
	type: 'ssrt'
	isShortRef: number
	entries: SubSampleReferenceTableEntry[]
}

export type SubSampleInformationSubsampleV2 =
	| {
			subsampleSize: number
			referenceIdx: number
			discardable?: undefined
			cspLengthMinus1?: undefined
			subsamplePriority?: undefined
			codecSpecificParameters?: undefined
	  }
	| ({ subsampleSize: number; referenceIdx?: undefined } & SubSampleReferenceTableEntry)

export type SubSampleInformationEntry<S = SubSampleInformationSubsample> = {
	sampleDelta: number
	subsamples: S[]
}

export type SubSampleInformationBox = FullBox & { type: 'subs' } & (
		| {
				isSize16Bits?: undefined
				isShortRef?: undefined
				entries: SubSampleInformationEntry[]
		  }
		| {
				isSize16Bits: number
				isShortRef: number
				entries: SubSampleInformationEntry<SubSampleInformationSubsampleV2>[]
		  }
	)
```

`SubSampleInformationSubsample` does not change. `IsoBoxMap` gets the key `ssrt`. `createDefaultReaderConfig` and `createDefaultWriterConfig` get the `ssrt` functions.

The union follows the pattern of `TrackRunBox` and `SampleSizeBox`: a field that is `undefined` in one form selects the form.

### Fields and flag bits

A field name is the specification name in lower camel case, as the [box types RFC](iso-bmff-v2-box-types.md) requires. The table shows the bits of the specification that are not fields:

| Bit | In the box object |
|---|---|
| `has_reference` | `referenceIdx` is a number |
| `has_subsample_priority` | `subsamplePriority` is a number |
| `is_csp_present` | `codecSpecificParameters` is a number |
| `reserved` | Not a field. The writers write 0. |

`cspLengthMinus1` is a field, also when the box has no codec parameters. The reader then returns the two bits of the box, and the writer writes them again.

`codecSpecificParameters` is a number. The field has 1 to 4 bytes.

### Readers

- `readSubs` reads versions 0, 1, and 2. Versions 0 and 1 give the same result as in 2.1.0.
- `readSsrt` reads version 0. The specification defines only that version.
- A reader does not check `referenceIdx` against the `ssrt` table. The two boxes are sibling boxes, and a reader has only its own box.

### Writers

`writeSubs` selects the layout from `version`. `writeSsrt` selects the size of its count field from `isShortRef`. The prototype throws a `RangeError` with the field name and the limit in these cases:

| Input | Message of the prototype |
|---|---|
| Version 2 with no `isSize16Bits` | `isSize16Bits must be an integer from 0 to 1, received undefined` |
| `referenceIdx` 128 with `isShortRef` 1 | `referenceIdx must be an integer from 0 to 127, received 128` |
| Codec parameters 256 with `cspLengthMinus1` 0 | `codecSpecificParameters must be an integer from 0 to 255, received 256` |
| Version 0 with a version 2 sub-sample | `writeUint8: value must be an integer from 0 to 255, received undefined` |

A read and a write of a version 2 box give the same bytes, if the reserved bits of the box are 0. The prototype confirmed this result for two `subs` boxes of version 2 and two `ssrt` boxes.

### Compatibility

- **Compile time.** `subsamplePriority`, `discardable`, and `codecSpecificParameters` of a sub-sample have the type `number | undefined` before a test of `isShortRef`. After the test `box.isShortRef === undefined`, the three fields are numbers again. `subsampleSize` and `sampleDelta` are numbers in both forms and need no test.
- **Compile time.** `SubSampleInformationEntry` gets a type parameter with a default. A use of the type with no argument does not change.
- **Run time.** Versions 0 and 1 do not change. A version 2 box gives a box object where 2.1.0 throws a `RangeError`.
- **Run time.** An `ssrt` box gives a box object where 2.1.0 gives a raw box. The reading guide allows this change in a minor release.

A prototype checked each compile-time statement with the TypeScript compiler.

### Cost

The measurement packs the source of `main` and a prototype of this RFC. The numbers are bytes of a minified bundle after gzip.

| Bundle | `main` | Prototype | Change |
|---|---|---|---|
| `readSubs` | 433 | 624 | +191 |
| `writeSubs` | 966 | 1,212 | +246 |
| `readIsoBoxes` and `createDefaultReaderConfig` | 4,646 | 4,865 | +219 |
| `writeIsoBoxes` and `createDefaultWriterConfig` | 5,046 | 5,319 | +273 |
| Every export | 11,968 | 12,474 | +506 |
| `readSsrt` | no function | 464 | |
| `writeSsrt` | no function | 1,072 | |
| `readSubs` and `readSsrt` | no function | 688 | |

The read of a version 1 box with 300 entries of 4 sub-samples took 12.4 µs on `main` and 11.8 µs in the prototype. Each number is the median of 5 processes.

A first form of the prototype had one loop for version 2 and one loop for the other versions. That form was 12 to 24 bytes larger in each bundle, and it took 12.5 µs.

## Drawbacks

- **Bytes for every adopter of `subs`.** An adopter that reads only versions 0 and 1 gets 191 more bytes with `readSubs`. An adopter of the default reader configuration gets 219 more bytes.
- **No file and no player.** Two scans found no `subs` box of version 2 and no `ssrt` box. No surveyed player reads version 2. See [Prior art](#prior-art) and question 1.
- **A test before three fields.** Code that reads the priority of a version 1 box needs the test of `isShortRef` first, or a `?? 0`.
- **A new name pattern.** `SubSampleInformationSubsampleV2` has a version in its name. The specification has no class name for a sub-sample.

## Rationale and alternatives

### A raw box for version 2

With the unknown box version RFC, the package can read a version 2 box as a raw box and change no type. This alternative costs no bytes. A later release with version 2 fields then needs a major version, because of the type change. See question 1.

### The types in 3.0.0 and the functions in a minor release

Version 3.0.0 could change only the types, at no cost in bytes. `readSubs` would return `undefined` for version 2 until a minor release adds the layout. The package would then have a type form that no reader returns. See question 1.

### One sub-sample type with optional fields

`SubSampleInformationSubsample` could have every field except `subsampleSize` as an optional field, as `TrackRunSample` has. The box type then needs no union. A version 1 box with a missing `discardable` then compiles, and the writer throws at run time. This RFC prefers the compile error.

### The value 0 for an absent field

The reader could return 0 for an absent priority and absent codec parameters, as the specification defines. The types get simpler, and `cspLengthMinus1` is not needed as a field. The writer then cannot write the same bytes again, because it has no record of the absent fields. See question 2.

### Properties of the table in the `subs` result

A reader has no access to a sibling box, so `readSubs` cannot replace an index with the properties of the table. A function for that step is a future possibility.

## Prior art

- shaka-player reads the `subs` box for TTML images. It reads the layout of versions 0 and 1 for every version, and it uses only the sizes.
- dash.js reads the `subs` boxes of a `traf` box through codem-isoboxer.
- hls.js and moq-playa have no reference to the `subs` box.
- No source file of the four players has a reference to the `ssrt` box.

The search used the local copies of the four projects.

Two scans counted the boxes of this RFC with version 2.1.0 of the package.

| Files | `subs` boxes | `ssrt` boxes |
|---|---|---|
| 169 media files from the local copies of shaka-player, moq-playa, dash.js, video.js, and this repository | 2, both of version 1 | 0 |
| 222 media files of the [MPEG File Format Conformance Framework](https://github.com/MPEGGroup/FileFormatConformance), release `r20250529` | 3, all of version 0 | 0 |

The box list of the MPEG suite (`boxes.json`) has versions 0 and 1 of the `subs` box and no `ssrt` box. Neither scan found a file with the version 2 layout.

## Unresolved questions

1. **Release.** Should 3.0.0 have the readers and the writers of this RFC, at the cost of the [Cost](#cost) table? The alternatives are a raw box for version 2, or only the type change in 3.0.0.
2. **Absent fields.** Should an absent priority and absent codec parameters be `undefined`, as this RFC proposes? The alternative returns 0 and does not write the same bytes again.
3. **Type form.** Should the box type be a union of two forms, as this RFC proposes? The alternative is one sub-sample type with optional fields.

## Future possibilities

- A function that takes a `subs` box and an `ssrt` box and returns the properties of every sub-sample.
- Literal `version` types, which the unknown box version RFC lists. A test of `version` could then narrow the union.

## Final Decision

Pending.

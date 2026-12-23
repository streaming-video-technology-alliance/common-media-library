---
status: accepted
---

# RFC: A union on `version` for the `subs` and `emsg` box types

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, at compile time. `SubSampleInformationBox` and `EventMessageBox` become unions on `version`. The release is a major version, 3.0.0. See [Compatibility](#compatibility). |

## Summary

This RFC has one rule. A box type is a union on `version` when the set of fields differs between versions. Every other box type keeps `version: number`.

Version 3.0.0 applies the rule to two box types:

- **`SubSampleInformationBox` (`subs`).** The 2026 edition of ISO/IEC 14496-12 adds version 2, which has other fields than versions 0 and 1.
- **`EventMessageBox` (`emsg`).** Version 0 has `presentationTimeDelta`, and version 1 has `presentationTime`.

Version 3.0.0 also has the version 2 layout of the `subs` box. `readSubs` reads versions 0, 1, and 2, and `writeSubs` writes them. Version 3.0.0 also has `readSsrt` and `writeSsrt` for the new `ssrt` box. Two amendments moved the layout and the `ssrt` functions into 3.0.0. See [Final Decision](#final-decision).

```ts
import { createDefaultReaderConfig, findIsoBox, isIsoBoxType, readIsoBoxes } from '@svta/cml-iso-bmff'

declare const segment: Uint8Array

const boxes = readIsoBoxes(segment, createDefaultReaderConfig())

const emsg = findIsoBox(boxes, box => isIsoBoxType('emsg', box))
if (emsg) {
	// A test of `version` selects the time field. Both results are numbers.
	console.log(emsg.version === 1 ? emsg.presentationTime : emsg.presentationTimeDelta)
}

const subs = findIsoBox(boxes, box => isIsoBoxType('subs', box))
if (subs && subs.version !== 2) {
	// Version 0 or 1: every sub-sample has every field.
	console.log(subs.entries[0]?.subsamples[0]?.subsamplePriority)
}
```

This RFC depends on the [unknown box version RFC](iso-bmff-unknown-box-version.md). With that RFC, a reader returns `undefined` for a version with no layout. So a box object from `readSubs` or `readEmsg` always has a `version` of its type.

## Motivation

### The `subs` box

Clause 8.7.7 of the 2026 edition defines three versions of the `subs` box. Versions 0 and 1 store four fields for each sub-sample. Version 2 stores a size, and then one of two forms:

- An index into the table of a `ssrt` box (clause 8.7.10). The table has the properties of sub-samples that occur many times.
- The properties of the sub-sample, where the priority and the codec parameters are optional.

The types of version 2.1.0 cannot describe a version 2 sub-sample, because three of its four fields are required. The type change is a breaking change. If 3.0.0 does not change the type, the release with the version 2 layout needs another major version.

Version 2.1.0 reads a version 2 box with the layout of version 0. A probe with three boxes shows the result:

| Version 2 box | Result in 2.1.0 |
|---|---|
| One entry with three sub-samples | `RangeError` from `readIsoBoxes` |
| One entry with one sub-sample | `RangeError` from `readIsoBoxes` |
| No entry | A box with an empty `entries` |

### The `emsg` box

In 2.1.0, `EventMessageBox` is one object type with two optional time fields. A caller that knows the version still tests the field or uses a cast. `writeEmsg` has two casts for the same reason. A box object of version 0 with no `presentationTimeDelta` compiles.

### One rule

15 readers of the package test `version`. They are in three groups:

| Group | Readers | Gain of a union |
|---|---|---|
| The field width differs | `elst`, `mdhd`, `mehd`, `mvhd`, `prft`, `sidx`, `tfra`, `tfdt`, `tkhd` | None. Every version has the same field names and types. |
| The sign of a field differs | `ctts`, `trun` | None |
| The set of fields differs | `emsg`, `pssh`, `tenc`, `subs` | A test of `version` selects the fields |

`pssh` and `tenc` do not change. See [A union for `pssh` and `tenc`](#a-union-for-pssh-and-tenc).

## Guide-level explanation

### Read

Test `version` before a field that only one version has. The example of the [Summary](#summary) shows both box types.

The `subs` type has a form for version 2. `readSubs` returns that form for a version 2 box. [Types](#types) shows its fields, and [Readers](#readers) has the rules.

### Write

An inline box object compiles as before. A box object in a variable needs a type, because TypeScript gives `version: 1` the type `number` in a variable with no type.

```ts
import { createDefaultWriterConfig, writeIsoBoxes, type EventMessageBox } from '@svta/cml-iso-bmff'

const emsg = {
	type: 'emsg',
	version: 1,
	flags: 0,
	schemeIdUri: 'urn:example:event',
	value: '',
	timescale: 1000,
	presentationTime: 5000,
	eventDuration: 0,
	id: 1,
	messageData: new Uint8Array(0),
} satisfies EventMessageBox

const bytes = writeIsoBoxes([emsg], createDefaultWriterConfig())
```

`writeSubs` writes a box object of version 2 with the version 2 layout. See [Writers](#writers).

## Reference-level explanation

### Types

```ts
import type { IsoInt64, SubSampleInformationSubsample } from '@svta/cml-iso-bmff'

export type FullBox<Ver extends number = number> = {
	version: Ver
	flags: number
}

type EventMessageBoxFields = {
	type: 'emsg'
	schemeIdUri: string
	value: string
	timescale: number
	eventDuration: number
	id: number
	messageData: Uint8Array
}

export type EventMessageBox<V extends IsoInt64 = number> = EventMessageBoxFields &
	(
		| (FullBox<0> & { presentationTimeDelta: number; presentationTime?: undefined })
		| (FullBox<1> & { presentationTimeDelta?: undefined; presentationTime: V })
	)

export type SubSampleReferenceTableEntry = {
	discardable: number
	cspLengthMinus1: number
	subsamplePriority?: number
	codecSpecificParameters?: number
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

export type SubSampleInformationBox =
	| (FullBox<0 | 1> & { type: 'subs'; entries: SubSampleInformationEntry[] })
	| (FullBox<2> & {
			type: 'subs'
			isSize16Bits: number
			isShortRef: number
			entries: SubSampleInformationEntry<SubSampleInformationSubsampleV2>[]
	  })
```

- `FullBox` gets a type parameter for the version. The default is `number`, so every other box type does not change.
- Each form of `EventMessageBox` declares the time field of the other form as `undefined`. Code that tests the field then still compiles.
- The package has the fields of `EventMessageBoxFields` inline in `EventMessageBox`. The package has no type with the name `EventMessageBoxFields`.
- `SubSampleInformationSubsample` does not change.
- `SubSampleReferenceTableEntry` has the properties of a version 2 sub-sample. An entry of the `ssrt` table has the same properties.

### Fields and flag bits of version 2

A field name is the specification name in lower camel case, as the [box types RFC](iso-bmff-v2-box-types.md) requires. The table shows the bits of the specification that are not fields:

| Bit | In the box object |
|---|---|
| `has_reference` | `referenceIdx` is a number |
| `has_subsample_priority` | `subsamplePriority` is a number |
| `is_csp_present` | `codecSpecificParameters` is a number |
| `reserved` | Not a field |

`cspLengthMinus1` is a field, also when the box has no codec parameters. A writer can then write the two bits of the box again. `codecSpecificParameters` is a number. The field has 1 to 4 bytes.

### Readers

No result of `readEmsg` changes with this RFC. With the unknown box version RFC, `readEmsg` returns `undefined` for version 2 and above.

`readSubs` reads versions 0, 1, and 2, and returns `undefined` for a version above 2. The result type is `SubSampleInformationBox | undefined`. The result for a box of version 0 or 1 does not change. For a version 2 box:

- A sub-sample has every key of `SubSampleInformationSubsampleV2`. A field that the box does not have is `undefined`.
- The reader does not return the reserved bits.

### Writers

- `writeEmsg` writes the same bytes as in 2.1.0. The writer no longer needs its two casts.
- `writeSubs` writes versions 0, 1, and 2. The bytes for a box object of version 0 or 1 do not change.

For a box object of version 2, `writeSubs` has these rules:

- A sub-sample with `referenceIdx` writes only the size and the index.
- Each other sub-sample writes `subsamplePriority` and `codecSpecificParameters` only if the field is not `undefined`.
- The writer writes 0 in the reserved bits.
- The writer throws a `RangeError` for a value that does not fit its field. An example is `referenceIdx must be an integer from 0 to 127, received 128`.

A read and then a write of a version 2 box return the source bytes, if the reserved bits of the box are 0. The tests of the package confirm this result for two boxes.

`writeSubs` has no error for version 2. The first decision of question 5 was the error `RangeError: writeSubs: no layout for version 2`. A probe shows the result with no version 2 layout and no error. In 2.1.0, the writer uses the layout of version 0 for a box object of version 2:

| Box object of version 2 | Result in 2.1.0 |
|---|---|
| A sub-sample with `referenceIdx` | `RangeError` from `writeUint8`, with the value `undefined` |
| A sub-sample with `discardable` and `cspLengthMinus1` | The same `RangeError` |
| A sub-sample with every optional field | A box with version 2 and the layout of version 0 |
| No sub-sample | A box with version 2 and the layout of version 0 |

See question 5.

### Compatibility

At compile time:

- **`subs` fields.** `subsamplePriority`, `discardable`, and `codecSpecificParameters` of a sub-sample have the type `number | undefined` before a test of `version`. After the test `box.version !== 2`, the three fields are numbers again. `subsampleSize` and `sampleDelta` need no test. The result of a direct call of `readSubs` needs the same test.
- **`emsg` fields.** A read of a time field does not change: the type is `number | undefined` before a test, as in 2.1.0. A box object of version 0 now needs `presentationTimeDelta`, and a box object of version 1 needs `presentationTime`.
- **A box object in a variable.** A `subs` or `emsg` box object in a variable with no type is an error at the write call. Add the type, or use `satisfies`.
- **A custom reader.** A custom reader for `subs` or `emsg` that returns the result of `readUint8` as `version` is an error. Test the value with `!==`, or use a cast. A test with `>` does not narrow a `number`.
- **Type parameters.** `FullBox` and `SubSampleInformationEntry` each get a type parameter with a default. A use with no argument does not change.
- **A declaration of `ssrt`.** `IsoBoxMap` now has the key `ssrt`. For a program that declares `ssrt` in `IsoCustomBoxMap`, the compiler reports the reader under that key and a box object of that type. Delete the declaration.

At run time, `readSubs` and `writeSubs` change for version 2 only. [Readers](#readers) and [Writers](#writers) have the rules. In 2.1.0, both functions use the layout of version 0 for version 2. With the default readers, an `ssrt` box is now a box object, where version 2 of the package returns a raw box. See [The `ssrt` box](#the-ssrt-box).

For a box object with a version above 2, `writeSubs` writes the layout of version 0, as in 2.1.0. The type of `version` rejects that box object at compile time.

A prototype with no version 2 layout checked each statement with the TypeScript compiler. The type check of the repository then reports 12 errors, all in the tests of the package:

| Cause | Errors |
|---|---|
| A test of an `emsg` box of version 2. The unknown box version RFC changes these tests. | 10 |
| A write of an `emsg` box object with no time field | 2 |

The example blocks of the guides and the packages `drm`, `c2pa`, and `608` have no error.

### Cost

The measurement packs the source before and after the implementation in [pull request 810](https://github.com/streaming-video-technology-alliance/common-media-library/pull/810). The source before is commit `ed0764f1a` of the branch `feat/iso-bmff-v3`, and the source after is commit `2e162fb73`.

Each bundle has the package index as its entry, and `@svta/cml-utils` is an external module. The numbers are bytes of a minified bundle after `gzip -9`.

| Bundle | Before the change | After the change | Change |
|---|---|---|---|
| `readSubs` | 441 | 636 | +195 |
| `writeSubs` | 963 | 1,213 | +250 |
| `readIsoBoxes` and `createDefaultReaderConfig` | 4,781 | 4,965 | +184 |
| `writeIsoBoxes` and `createDefaultWriterConfig` | 5,040 | 5,261 | +221 |
| Every export | 12,174 | 12,563 | +389 |

The bytes are the version 2 layout of `readSubs` and `writeSubs`. The bundles of `readEmsg` and `writeEmsg` have the same size before and after the change.

Pull request 810 also measured the read time of a version 1 box. The time shows no change.

### The `ssrt` box

Version 3.0.0 has these items. The first decision put them in a later minor release. Pull request [#816](https://github.com/streaming-video-technology-alliance/common-media-library/pull/816) has the implementation.

- `readSsrt`, `writeSsrt`, and the type `SubSampleReferenceTableBox`, which is `FullBox & { type: 'ssrt'; isShortRef: number; entries: SubSampleReferenceTableEntry[] }`.
- The key `ssrt` in `IsoBoxMap` and the `ssrt` functions in the default configurations.

`readSsrt` reads version 0, the only version of clause 8.7.10. For another version, the reader returns `undefined`, as the [unknown box version RFC](iso-bmff-unknown-box-version.md) requires. With the default readers, an `ssrt` box is a box object. In version 2 of the package, that box is a raw box.

The table shows the cost of pull request 816, in bytes of a minified bundle after `gzip -9`. The base is commit `735e250a8` of the branch `feat/iso-bmff-v3`. The method is the method of [Cost](#cost).

| Bundle | Base | Pull request 816 | Change |
|---|---|---|---|
| `readSsrt` | no function | 471 | |
| `writeSsrt` | no function | 1,058 | |
| `readSubs` | 636 | 636 | 0 |
| `writeSubs` | 1,213 | 1,217 | +4 |
| `readIsoBoxes` and `createDefaultReaderConfig` | 4,965 | 5,054 | +89 |
| `writeIsoBoxes` and `createDefaultWriterConfig` | 5,261 | 5,372 | +111 |
| Every export | 12,563 | 12,791 | +228 |

An earlier prototype has these functions and the version 2 layout. A read and a write of a version 2 box gave the same bytes, if the reserved bits of the box were 0. The prototype confirmed this result for two `subs` boxes of version 2 and two `ssrt` boxes. The table shows its cost against `main`, in bytes of a minified bundle after gzip. The first five rows include the version 2 layout, so compare them with [Cost](#cost).

| Bundle | `main` | Earlier prototype | Change |
|---|---|---|---|
| `readSubs` | 433 | 624 | +191 |
| `writeSubs` | 966 | 1,212 | +246 |
| `readIsoBoxes` and `createDefaultReaderConfig` | 4,646 | 4,865 | +219 |
| `writeIsoBoxes` and `createDefaultWriterConfig` | 5,046 | 5,319 | +273 |
| Every export | 11,968 | 12,474 | +506 |
| `readSsrt` | no function | 464 | |
| `writeSsrt` | no function | 1,072 | |

The read of a version 1 box with 300 entries of 4 sub-samples needed 12.4 µs on `main` and 11.8 µs in that prototype. Each number is the median of 5 processes.

## Drawbacks

- **Bytes for a layout that no known file has.** The version 2 layout adds bytes to every bundle with `readSubs` or `writeSubs`. See [Cost](#cost).
- **A reference that the caller resolves.** A version 2 sub-sample can have a `referenceIdx`. The table is in the `ssrt` box, and `readSubs` has no access to that box. So the caller reads both boxes and finds the entry of the index.
- **No file and no player.** Two scans found no `subs` box of version 2 and no `ssrt` box. No surveyed player reads version 2. See [Prior art](#prior-art). So the tests build each version 2 box from the syntax of clause 8.7.7, and no second reader checked the bytes.
- **A test before three fields.** Code that reads the priority of a version 1 box needs the test of `version` first, or a `?? 0`.
- **Two forms of `version`.** `version` is a literal type in two box types and a `number` in every other box type.
- **A new name pattern.** `SubSampleInformationSubsampleV2` has a version in its name. The specification has no class name for a sub-sample.

## Rationale and alternatives

### A literal `version` type for every box type

The unknown box version RFC lists 41 box types with a known set of versions. A prototype gave each of them a literal type, such as `0 | 1`, and kept the two unions of this RFC. A wrong version in a box object is then a compile error. The type check of the repository then reports 39 errors in the tests of the package, and 4 example blocks of the guides fail:

| Cause | Errors |
|---|---|
| A test of an unknown version | 16 |
| A custom reader for a built-in type that returns the result of `readUint8` as `version` | 16 |
| A box object in a variable with no type | 5 |
| A write of an `emsg` box object with no time field | 2 |

The 4 example blocks are custom readers. The guides teach the custom reader and the box object in a variable. Rejected: the gain for a box type with one set of fields does not justify these errors. See question 4.

### A field as the test of the form

An earlier form of this RFC selected the `subs` form with `isShortRef === undefined`, as `TrackRunBox` and `SampleSizeBox` do with a field. The form of those two box types does not depend on the version. For `subs` and `emsg`, the version defines the form, and a caller tests the version first. Rejected.

### A union for `pssh` and `tenc`

The fields of `pssh` and `tenc` also differ by version. The unknown box version RFC treats every version of the two boxes as known, because the syntax of each box states a layout for every version. So the version has no closed list of values, and a literal type does not fit. The two box types keep their optional fields.

### The readers and the writers in 3.0.0

Version 3.0.0 could have the version 2 layout and the `ssrt` functions. An adopter of the default reader configuration then gets 219 more bytes for a layout that no known file has. The first decision rejected this alternative.

On 2026-12-09, the maintainer moved the version 2 layout of `readSubs` and `writeSubs` into 3.0.0. After the merge of that change, the maintainer also moved the `ssrt` functions into 3.0.0. See [The `ssrt` box](#the-ssrt-box) and question 1.

### A raw box for version 2 and no type change

This alternative costs no bytes. A later release with version 2 fields then needs a major version, because of the type change. Rejected. See question 1.

### One sub-sample type with optional fields

`SubSampleInformationSubsample` could have every field except `subsampleSize` as an optional field, as `TrackRunSample` has. The box type then needs no union. A version 1 box with a missing `discardable` then compiles, and the writer throws at run time. Rejected. See question 3.

### The value 0 for an absent field

The reader could return 0 for an absent priority and absent codec parameters, as the specification defines. The types get simpler, and `cspLengthMinus1` is not needed as a field. A writer then cannot write the same bytes again, because it has no record of the absent fields. Rejected. See question 2.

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

The maintainer decided each question on 2026-12-07 and 2026-12-08. On 2026-12-09, the maintainer changed the decisions of questions 1 and 5. With pull request 816, the maintainer changed the decision of question 1 a second time.

1. **Release.** Should 3.0.0 have the readers and the writers for version 2? **Decision:** no. Version 3.0.0 changes the types only. A minor release adds the functions. **Changed on 2026-12-09:** yes for `readSubs` and `writeSubs`. Version 3.0.0 has the version 2 layout in both functions. A minor release adds the `ssrt` functions. **Changed again with [#816](https://github.com/streaming-video-technology-alliance/common-media-library/pull/816):** version 3.0.0 also has the `ssrt` functions.
2. **Absent fields.** Should an absent priority and absent codec parameters be `undefined`? The alternative is the value 0. **Decision:** `undefined`.
3. **Type form.** Should the box type be a union of two forms? The alternative is one sub-sample type with optional fields. **Decision:** a union of two forms.
4. **Other box types.** Should every box type with a known set of versions get a literal `version` type? **Decision:** no. Only a box type with a different set of fields in each version is a union on `version`.
5. **`writeSubs` and version 2.** Should `writeSubs` throw a `RangeError` for a box object of version 2 in 3.0.0, as this RFC proposes? The test costs 30 bytes. With no test, the writer keeps the results of the table in [Writers](#writers). **Decision:** yes, `writeSubs` throws. **Changed on 2026-12-09:** no. `writeSubs` writes the version 2 layout, so the writer has no error for version 2.

## Future possibilities

- A function that takes a `subs` box and an `ssrt` box and returns the properties of every sub-sample. A reader has no access to a sibling box, so `readSubs` cannot do that step.

## Final Decision

Accepted on 2026-12-09. The maintainer decided the five [unresolved questions](#unresolved-questions) on 2026-12-07 and 2026-12-08.

The union shows at compile time which fields a `subs` box or an `emsg` box has for its version. The first decision was that version 3.0.0 changes the types only. In that decision, a later minor release adds the version 2 layout of the `subs` box and the functions for the `ssrt` box.

Amended on 2026-12-09, with the implementation in [#810](https://github.com/streaming-video-technology-alliance/common-media-library/pull/810). The maintainer changed the decisions of questions 1 and 5 on that date. Version 3.0.0 now has the version 2 layout in `readSubs` and `writeSubs`, and `writeSubs` has no error for version 2. At that date, the functions for the `ssrt` box stayed in a later minor release. [Cost](#cost) now has the measured size of the implementation. The types and the decisions of questions 2, 3, and 4 have no change.

Amended on 2026-12-10, with the implementation in [#816](https://github.com/streaming-video-technology-alliance/common-media-library/pull/816). The maintainer moved `readSsrt`, `writeSsrt`, and `SubSampleReferenceTableBox` into 3.0.0. So this RFC has no item for a later minor release. [The `ssrt` box](#the-ssrt-box) now has the measured size of that implementation.

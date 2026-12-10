---
status: accepted
---

# RFC: The names of ISO/IEC 14496-12:2026

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes. Three fields and two types get new names, and the `meco` functions leave the package. The release is a major version, 3.0.0. See [Compatibility](#compatibility). |

## Summary

Version 3.0.0 uses the names of the 2026 edition of ISO/IEC 14496-12. Version 2 uses the names of the 2015 edition.

| Box | Version 2 | Version 3.0.0 |
|---|---|---|
| `elst` | `segmentDuration` of each entry | `editDuration` |
| `tfra` | `sampleNumber` of each entry | `sampleDelta` |
| `mfro` | `mfraSize` | `parentSize` |
| `strk` | The type `SubTrack` | `SubTrackBox` |
| `strd` | The type `SubTrackDefinition` | `SubTrackDefinitionBox` |
| `meco` | `readMeco`, `writeMeco`, `AdditionalMetadataContainerBox`, and a key in three lists | Removed. A `meco` box is a raw box. |

```ts
import { createDefaultReaderConfig, findIsoBox, isIsoBoxType, readIsoBoxes } from '@svta/cml-iso-bmff'

declare const init: Uint8Array

const boxes = readIsoBoxes(init, createDefaultReaderConfig())
const elst = findIsoBox(boxes, box => isIsoBoxType('elst', box))

// Version 2: elst?.entries[0]?.segmentDuration
const duration = elst?.entries[0]?.editDuration
```

## Motivation

The [box types RFC](iso-bmff-v2-box-types.md) of version 2 has two rules for names. A box type name is the class name of the specification syntax. A field name is the specification name in lower camel case. That RFC read the 2015 edition.

The 2026 edition is the current edition. It renames three fields and two classes of the boxes that the package reads. It also removes the definition of the `meco` box. The package then has names that an adopter does not find in the current text.

Version 3.0.0 also adds types that only the 2026 edition defines, such as the type of a `subs` box of version 2. With no rename, the package has names of two editions.

A major version is the release for a rename. Adopters change their code for the other breaking changes of 3.0.0 in the same step.

## Reference-level explanation

### Method

A script compared every field of every box type with the syntax of the 2026 edition. The table of the [Summary](#summary) has every name that differs. The names of the next list also differ from the specification. Earlier RFCs decided them, and this RFC keeps them:

- `ntpTimestampSec` and `ntpTimestampFrac` of `prft`.
- `sampleDependencyTable` of `sdtp`.
- `preDefined1`, `preDefined2`, and `preDefined3` of the visual sample entry.

### Fields

| Box | Type | 2015 name | 2026 name | Version 3.0.0 |
|---|---|---|---|---|
| `elst` | `EditListEntry` | `segment_duration` | `edit_duration` | `editDuration` |
| `tfra` | `TrackFragmentRandomAccessEntry` | `sample_number` | `sample_delta` | `sampleDelta` |
| `mfro` | `MovieFragmentRandomAccessOffsetBox` | `size` | `parent_size` | `parentSize` |

The value of each field does not change. The 2026 edition states the coding of `sample_delta` in more words: one plus the sample number, minus the number of the first sample in the `trun` box. The 2015 edition states that the number starts at 1 in each `trun` box. Both sentences describe the same value.

The box types RFC kept `mfraSize` as an exception, because the 2015 name `size` is also the name of the box header field. The 2026 name has no such conflict, so the exception ends.

`sampleNumber` of the `stss` box does not change. The 2026 edition keeps `sample_number` in that box.

### Types

| Box | 2015 class | 2026 class | Version 3.0.0 |
|---|---|---|---|
| `strk` | `SubTrack` | `SubTrackBox` | `SubTrackBox` |
| `strd` | `SubTrackDefinition` | `SubTrackDefinitionBox` | `SubTrackDefinitionBox` |

`readStrk`, `writeStrk`, `readStrd`, and `writeStrd` keep their names. Their parameter types and return types use the new type names.

### The `meco` box

Clause 8.11.7 of the 2026 edition has one sentence for the `meco` box: the box is deprecated, and the document no longer defines it. The 2026 edition therefore has no class name and no syntax for the box. The name rules have no input.

Version 3.0.0 removes these parts:

- The functions `readMeco` and `writeMeco`.
- The type `AdditionalMetadataContainerBox`.
- The `meco` key of `IsoBoxMap` and `IsoBoxContainerMap`.
- The `meco` item of `CONTAINERS`.

The table shows the result for a `meco` box with one child box:

| Call | Version 2 | Version 3.0.0 |
|---|---|---|
| `readIsoBoxes` | A box with the child box in `boxes` | A raw box with `bytes` |
| `writeIsoBoxes` with that result | The same bytes | The same bytes |
| `isContainer` with that result | `true` | `false` |
| `findIsoBox`, `filterIsoBoxes`, or `traverseIsoBoxes` for a box inside the `meco` box | Finds the box | Does not find the box |
| `seekIsoBox` or `seekIsoBoxes` with a path through `meco` | Finds the box | Finds the box |

An adopter that needs the child boxes declares the box type and adds a reader to the configuration:

```ts
import {
	createDefaultReaderConfig,
	readChildBoxes,
	readIsoBoxes,
	type IsoBoxReadCursor,
	type ParsedIsoBox,
} from '@svta/cml-iso-bmff'

declare const bytes: Uint8Array

type MecoBox = { type: 'meco'; boxes: ParsedIsoBox[] }

declare module '@svta/cml-iso-bmff' {
	interface IsoCustomBoxMap {
		meco: MecoBox
	}
}

const readMeco = (cursor: IsoBoxReadCursor): MecoBox => ({ type: 'meco', boxes: readChildBoxes(cursor) })

const config = createDefaultReaderConfig()
const boxes = readIsoBoxes(bytes, { ...config, readers: { ...config.readers, meco: readMeco } })
```

A write of that box object also needs a writer for `meco` in the write configuration. With no writer, `writeIsoBoxes` throws the error "No writer found for box type: meco".

The package has no reader for the `mere` box, which clause 8.11.8 removes in the same way. The other boxes that the 2026 edition no longer defines have no reader in the package either.

### Compatibility

- **Compile time.** The compiler reports each old type name, each import of `readMeco` or `writeMeco`, and each old field name on a typed box.
- **Run time.** A read of an old field name returns `undefined`. The compiler does not report an old field name on a value of the type `any`. `writeElst` and `writeTfra` throw a `RangeError` for an entry that has only the old field name. `writeMfro` throws a `RangeError` for a box that has only `mfraSize`.
- **The `meco` box.** The table of [The `meco` box](#the-meco-box) shows the changes.

The migration guide of version 3.0.0 gets one row for each line of the [Summary](#summary) table.

### Cost

The measurement packs the source before and after the implementation in [pull request 808](https://github.com/streaming-video-technology-alliance/common-media-library/pull/808). The numbers are bytes of a minified bundle after gzip.

| Bundle | Before the change | After the change |
|---|---|---|
| `readIsoBoxes` | 1,126 | 1,122 |
| `readIsoBoxes` and `createDefaultReaderConfig` | 4,784 | 4,784 |
| `writeIsoBoxes` and `createDefaultWriterConfig` | 5,046 | 5,043 |
| The readers and writers of `elst`, `mfro`, and `tfra` | 1,922 | 1,923 |
| Every export | 12,195 | 12,178 |

No reader gets a new statement, so the read time does not change.

## Drawbacks

- **A second rename of one type.** Version 1 has `SubTrackBox`. Version 2 has `SubTrack`, the class name of the 2015 edition. Version 3.0.0 has `SubTrackBox` again. An adopter of `strk` changes the name two times.
- **A rename in each edition.** A later edition can rename more fields. Each such rename needs a major version of the package.
- **Files with a `meco` box.** A file that follows an earlier edition can have a `meco` box. Version 3.0.0 reads that box as a raw box. See question 1.
- **No gain at run time.** No rename fixes a defect.

## Rationale and alternatives

### Keep the 2015 names

The package then has names of two editions after version 3.0.0, and an adopter needs both documents. Rejected.

### Old type names as deprecated aliases

`SubTrack` and `SubTrackDefinition` could remain as deprecated aliases of the new types. A type alias costs no bytes. A field has no such alias: a second field on each entry costs bytes and time. The types would then have a rule that the fields do not have. See question 2.

### Keep the `meco` functions

The table of [Cost](#cost) shows the size of the removal and the renames together: 17 bytes in a bundle with every export. For an adopter that imports only `readIsoBoxes`, the item of `CONTAINERS` costs 4 bytes. The reason for the removal is the rule, not the size: the current edition has no definition that the package can follow. See question 1.

## Prior art

Two scans counted the boxes of this RFC with version 2.1.0 of the package.

- **Local files.** 169 media files from the local copies of shaka-player, moq-playa, dash.js, video.js, and this repository.
- **MPEG suite.** 222 media files of the [MPEG File Format Conformance Framework](https://github.com/MPEGGroup/FileFormatConformance), release `r20250529`. The scan did not read two more entries, which are archives of large files.

| Box | Local boxes | Local files | MPEG boxes | MPEG files |
|---|---|---|---|---|
| `elst` | 29 | 23 | 110 | 57 |
| `tfra` | 6 | 5 | 8 | 4 |
| `mfro` | 5 | 5 | 4 | 4 |
| `strk` | 0 | 0 | 2 | 1 |
| `strd` | 0 | 0 | 0 | 0 |
| `meco` | 0 | 0 | 0 | 0 |

A search for the bytes `meco` in both sets also found no match. The box list of the MPEG suite (`boxes.json`) marks `meco` and `mere` as deprecated. The one MPEG file with `strk` boxes has no `strd` box.

The package read every MPEG file with no error. The suite has a GPAC dump of the boxes of each file. The counts of box types, versions, and flags of the package are equal to the GPAC dump in 220 files. In the other two files, the package finds two boxes of one type where the GPAC dump has one. The scan did not compare field values.

The source of hls.js, dash.js, shaka-player, and moq-playa has no reference to these six box types. The search used the local copies of the four projects.

## Unresolved questions

The maintainer decided each question on 2026-12-07.

1. **The `meco` box.** Should version 3.0.0 remove the `meco` functions, as this RFC proposes? The alternative keeps them with a `@deprecated` tag, for files that follow an earlier edition. **Decision:** remove them.
2. **Type aliases.** Should `SubTrack` and `SubTrackDefinition` remain as deprecated aliases for one major version? This RFC proposes no alias. **Decision:** no alias.
3. **Later editions.** Should each major version use the names of the newest edition? This RFC proposes that rule. The alternative keeps a name after its first release and accepts names of several editions. **Decision:** each major version uses the names of the newest edition.

## Final Decision

Accepted on 2026-12-09. The maintainer decided the three [unresolved questions](#unresolved-questions) on 2026-12-07.

The 2026 edition is the current edition. With its names, an adopter finds each name of the package in the current text. A major version is the release for a rename, so the change is part of version 3.0.0.

Amended on 2026-12-09, with the implementation in [#808](https://github.com/streaming-video-technology-alliance/common-media-library/pull/808). [Cost](#cost) now has the measured size of the implementation. [Compatibility](#compatibility) now lists each writer that throws, and the one case with no compile error. The table of [The `meco` box](#the-meco-box) now has a row for `seekIsoBox` and `seekIsoBoxes`. The names and the decisions have no change.

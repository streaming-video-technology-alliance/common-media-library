---
status: implemented
implemented-in: @svta/cml-iso-bmff@2.1.0
implementation-pr: https://github.com/streaming-video-technology-alliance/common-media-library/pull/783
---

# RFC: Read option to throw on a truncated box

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-11-29 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | No |
| **Issue** | None |

## Summary

A new `truncated` option on `IsoBoxReadConfig` sets what the read functions do before a truncated box. The read functions are the six functions that read a list of boxes: `readIsoBoxes`, `readChildBoxes`, `nextIsoBox`, `iterateChildBoxes`, `seekIsoBox` and `seekIsoBoxes`. The default, `'stop'`, keeps the behavior of 2.0.0: the function stops and reports nothing. With `'throw'`, the function throws a `RangeError`. A cursor keeps the option of its input, so every cursor that a read function creates has the option too.

```ts
import { createIsoBoxReadCursor, seekIsoBoxes } from '@svta/cml-iso-bmff'

const cursor = createIsoBoxReadCursor(segment, { truncated: 'throw' })

// Throws if a list that the search reads has a truncated box.
const truns = seekIsoBoxes(cursor, ['moof', 'traf', 'trun'])
```

## Motivation

In 2.0.0, a read function stops before a truncated box. The [cursor API RFC](iso-bmff-cursor-api.md#contract) chose that rule for partial data: "For partial data, a `null` result means that the caller can try again with more bytes." The rule is right for a player that parses a segment while the segment downloads.

A validator has complete data and needs the opposite rule. For a validator, a truncated box means that the data is malformed. The functions of 2.0.0 do not show a truncated box to the validator:

- `seekIsoBox` returns `null` for a missing box and for a truncated box.
- `seekIsoBoxes` returns a shorter array and no error. The amendment of [#771](https://github.com/streaming-video-technology-alliance/common-media-library/pull/771) states this rule.
- `iterateChildBoxes` and `readChildBoxes` stop early. A caller can compare the `end` of the last box with the `end` of the parent. After `readChildBoxes`, the caller can also compare `cursor.pos` with `cursor.end`.
- `readIsoBoxes` stops early and gives the caller no position.

### The caller

moq-playa replaced its box code with this package in [littlespex/moq-playa#5](https://github.com/littlespex/moq-playa/pull/5). Two of its functions need the `'throw'` rule. A review of that pull request found a defect in `readSegmentTimeRanges`, which does not check the rule.

`readSegmentTimeRanges` decides whether a CMAF fragment can go to Media Source Extensions. Before the change, its own loop reported a moof or traf child with a size below 8 as `malformed-moof`. The player then dropped the fragment. After the change, the function reads its trun boxes with `seekIsoBoxes`. A child with a bad size now stops the search with no error. The function checks the trun boxes before that child and ignores the rest. So unchecked bytes can reach `appendBuffer`.

`readFirstSamplePresentationTime` already checks the rule itself. Its helper iterates every child and keeps the `end` of the last child:

```ts
function onlyChild(parent: BoxCursor, type: string): BoxCursor | null {
  let found: BoxCursor | null = null;
  let end = parent.pos;
  for (const [childType, child] of iterateChildBoxes(parent)) {
    if (!hasSize32(child)) return null;
    end = child.end;
    if (childType !== type) continue;
    if (found) return null;
    found = child;
  }
  return end === parent.end ? found : null;
}
```

Without this RFC, the fix for `readSegmentTimeRanges` is a second read of each list with `nextIsoBox`. After that read, the function tests `pos === end`. That fix works, but each validator must write the same check. A validator that does not write the check accepts malformed data, as `readSegmentTimeRanges` did.

The [#770](https://github.com/streaming-video-technology-alliance/common-media-library/pull/770) rule excludes a function with no caller from the public API. This option has a caller: the two functions above.

## Guide-level explanation

### Enable the option

Pass `truncated: 'throw'` in the configuration of `createIsoBoxReadCursor`, `seekIsoBox`, `seekIsoBoxes` or `readIsoBoxes`. Each read function with that cursor then throws before a truncated box. The same rule applies to each cursor that a read function returns.

```ts
import { createIsoBoxReadCursor, iterateChildBoxes } from '@svta/cml-iso-bmff'

const cursor = createIsoBoxReadCursor(init, { truncated: 'throw' })

try {
  for (const [type, box] of iterateChildBoxes(cursor)) {
    // Each box is complete, and the list ends at cursor.end.
  }
} catch (error) {
  if (!(error instanceof RangeError)) throw error
  // The data is malformed.
}
```

With the option, `onlyChild` above loses its `end` variable and its last test:

```ts
function onlyChild(parent: BoxCursor, type: string): BoxCursor | null {
  let found: BoxCursor | null = null;
  for (const [childType, child] of iterateChildBoxes(parent)) {
    if (!hasSize32(child)) return null;
    if (childType !== type) continue;
    if (found) return null;
    found = child;
  }
  return found;
}
```

### Partial data

Do not use the option for partial data. A box that the download has not finished is a truncated box, so the read function throws for that box. The default `'stop'` is the rule for partial data.

## Reference-level explanation

### Types

```ts
export type IsoBoxReadConfig<V extends IsoInt64 = number> = {
  readers?: NoInfer<IsoBoxReaderMap<V>>
  /**
   * What a function that reads a list of boxes does before a truncated box. The default is `'stop'`.
   * With `'stop'`, the function stops before the truncated box and throws no error. With `'throw'`, the function throws a `RangeError`.
   */
  truncated?: 'stop' | 'throw'
} & /* int64, unchanged */
```

`IsoBoxReadCursor` gets the same optional field, like `readers` and `int64`. The TSDoc of each read function gets a `@throws` line for the option.

### Truncated box

The rule of `readIsoBoxSize` defines a truncated box, with no change. A box is truncated if the data ends inside the box, or if its size is below its header size. So 1 to 7 bytes after the last box of a list are a truncated box, because the data ends inside the header. A `uuid` box with a size below its header plus 16 bytes is truncated. A box with `size` 0 extends to the end of its list and is not truncated.

ISO/IEC 14496-12 has no terminator in a list of boxes. QuickTime files can end a `udta` box with 4 zero bytes. With `'throw'`, such a `udta` box throws. This RFC keeps the rule of the specification.

### Functions

With `truncated: 'throw'`, these functions throw a `RangeError` where 2.0.0 stops:

| Function | 2.0.0, or `'stop'` | `'throw'` |
|---|---|---|
| `readIsoBoxes`, `readChildBoxes` | Stop before the box | Throw |
| `nextIsoBox` | Returns `null`, `pos` does not move | Throws, `pos` does not move |
| `iterateChildBoxes` | Ends | Throws from `next()` |
| `seekIsoBoxes` | Returns a shorter array | Throws |
| `seekIsoBox` | Returns `null` | Throws |

`seekIsoBox` stops at the first box at the path. The function does not read a truncated box after that box, so it does not throw for that box. To check every box of a list, use `seekIsoBoxes` or `iterateChildBoxes`. So with `'throw'`, `seekIsoBox` can return a box for data where `seekIsoBoxes` throws.

`readChildBoxes` with a count stops after that number of boxes. `stsd` and `dref` read their entries with a count. The function does not read the bytes after the last box of the count. So it does not throw for a truncated box there. A truncated box before the end of the count gives the error of this RFC, not the `entry_count` error of `stsd` and `dref`.

`readIsoBoxSize` does not change. It takes no cursor and no configuration.

A read function stops at the end of its list with no error, for both values of the option. A list that ends exactly at `end` has no truncated box.

### Error

The error is a `RangeError`, like the error of a field function that reads past `cursor.end`. The message has the position of the truncated box and one of two causes. For a box with a size below its header size, the message has the size:

```
Truncated box at 112: size 4 is below the header size
```

For a box where the data ends inside the box, the message has the end of the list:

```
Truncated box at 112: data ends at 140
```

A box with `size` 0 has the size of the rest of its list. So a `uuid` box with `size` 0 and fewer than 24 bytes left has the first message.

### Inheritance

A cursor from `iterateChildBoxes`, `seekIsoBox` or `seekIsoBoxes` has the `truncated` value of its input. `createIsoBoxReadCursor` sets the field from the configuration, like `readers` and `int64`. The internal function `createCursorAt` creates each other cursor and copies the field. Both functions write the field in the object literal, also when its value is `undefined`. So every cursor has the same fields, with or without the option. Each cursor has one more field than in 2.0.0.

### Implementation

The implementation is [#783](https://github.com/streaming-video-technology-alliance/common-media-library/pull/783), based on commit `a736f9f83` of `main` (release 2.0.0). One internal function, `checkTruncated`, has the comparison, the choice of the message, and the `throw`. Five functions call it where their loop stops: `readChildBoxes`, `nextIsoBox`, `iterateChildBoxes`, `seekIsoBox` and `seekIsoBoxes`. `readIsoBoxes` reaches the check through `readChildBoxes`. A new test file, `truncated.test.ts`, has 20 tests for the rules of this section. The 1590 tests of the package pass, and the lint and the type check pass.

With `'throw'`, `readIsoBoxes` reads 14 of the 15 test fixtures with no error, with and without the default readers. The other fixture, `spliced_10000.m4v`, throws at position 9663 of its 10000 bytes.

## Drawbacks

- The package gets one more public option and one more field on each cursor.
- A validator still needs its own rules for anything else. The option does not reject `size` 0 or `largesize`. `readFirstSamplePresentationTime` rejects both as moq-playa policy.
- With `'throw'`, a QuickTime `udta` box that ends with 4 zero bytes throws. [Truncated box](#truncated-box) has the rule.
- **Size.** The check adds bytes to every bundle with a read function, also for an adopter who never sets the option. The table shows the change of each bundle. The last column has the gzipped change with one message, `Truncated box at position ${at}: the list ends at ${end}`.

  | Bundle                                                                                                   | Minified before | Minified change | Gzipped before | Gzipped change | Gzipped change, one message |
  | -------------------------------------------------------------------------------------------------------- | --------------- | --------------- | -------------- | -------------- | --------------------------- |
  | `readIsoBoxes`                                                                                           | 1597 B          | +312 B          | 927 B          | +127 B         | +65 B                       |
  | `readIsoBoxes` with `readTrun`, `readTfhd`, `readTfdt`, `readMfhd`                                       | 3259 B          | +312 B          | 1566 B         | +125 B         | +57 B                       |
  | `nextIsoBox` and `createIsoBoxReadCursor`                                                                | 767 B           | +317 B          | 484 B          | +143 B         | +83 B                       |
  | `iterateChildBoxes` and `createIsoBoxReadCursor`                                                         | 991 B           | +334 B          | 574 B          | +144 B         | +87 B                       |
  | `seekIsoBox`                                                                                             | 1149 B          | +334 B          | 629 B          | +140 B         | +80 B                       |
  | `seekIsoBoxes`                                                                                           | 1142 B          | +332 B          | 633 B          | +137 B         | +74 B                       |
  | `readIsoBoxes`, `nextIsoBox`, `iterateChildBoxes`, `seekIsoBox`, `seekIsoBoxes`, `createIsoBoxReadCursor` | 3077 B          | +377 B          | 1463 B         | +139 B         | +81 B                       |

  The bundler is `vp pack` with `--minify`, ESM output, and the browser platform. Each bundle imports the `src` folder of the package. `@svta/cml-utils` is external. `gzip -9` counted the bytes from standard input, with no source map comment. Each "before" value is the same bundle at commit `a736f9f83`. Each "after" value is the implementation. Two builds of the implementation gave the same bytes.

- **Time.** The check runs once for each call of a read function, where its loop stops. `createCursorAt` writes one more field for each cursor. No benchmark measured the time.

## Rationale and alternatives

### A check in each caller

The caller reads the list with `nextIsoBox` and tests `pos === end` after the loop. That check needs no change to the package. The drawback is the defect in the motivation. A caller that uses `seekIsoBoxes` has no position to test, so the caller must read the list a second time. A caller that forgets the second read accepts malformed data. No type or test of the package can detect that error.

### `throw` as the default

That rule breaks the partial-data contract of the cursor API RFC, so it needs version 3.0.0. A player that parses a segment while the segment downloads would then need an option for the default case. Rejected.

### A separate error class

An error class for a read past the end of a box could separate malformed data from a wrong argument. [#770](https://github.com/streaming-video-technology-alliance/common-media-library/pull/770) removed such a class, `IsoBoxReadError`. Consider a caller that passes a literal path and literal box types. That caller gets a `RangeError` from the package only for malformed data, so `instanceof RangeError` is enough. No caller needs the class. Not proposed.

### A stop position on the result of `seekIsoBoxes`

A property on the array, or a second return value, could give the position where the search stopped. A search has one stop position for each list, so one number cannot describe a search over several levels. Rejected.

## Unresolved questions

The maintainer decided each question on 2026-11-30. The rules of this RFC state the decisions.

1. **Name and values.** `truncated: 'stop' | 'throw'` names the case and the action. A boolean such as `strict: true` is shorter. But a boolean suggests rules that the option does not have, such as a rejection of `size` 0. **Decision:** keep `truncated: 'stop' | 'throw'`. A union can also take another value later, and a boolean cannot.
2. **Two messages.** The data can end inside the box, or the size can be below the header size. Should the message separate the two cases? Two messages cost more bytes. One message with the position is enough for a validator that reports a byte offset. **Decision:** two messages, with the short texts of [Error](#error). The table in [Drawbacks](#drawbacks) shows the cost against one message. Longer texts, such as `the box has 4 bytes, below its header size`, measured 13 to 26 more bytes after gzip.
3. **The `uuid` rule.** By the rule of `readIsoBoxSize`, a `uuid` box with a size below its header plus 16 bytes is truncated. `@svta/cml-c2pa` and `@svta/cml-drm` call `readIsoBoxSize` with `ignoreUserType`. Should the option have a value that ignores `usertype` too? **Decision:** no new value. ISO/IEC 14496-12, clause 4.2, puts `usertype` in the header of a `uuid` box. The c2pa and drm loops keep their own rules from before [#768](https://github.com/streaming-video-technology-alliance/common-media-library/pull/768), and neither calls a read function. So no caller needs the value.

## Future possibilities

- [#770](https://github.com/streaming-video-technology-alliance/common-media-library/pull/770) removed `readIsoBoxDeclaredSize`. With that function, a caller with partial data could separate an unfinished box from a box with a bad size. This RFC does not need the function.

## Final Decision

Accepted on 2026-11-30. The maintainer decided the three [unresolved questions](#unresolved-questions) on the same date.

The option gives a validator a check that each validator now writes itself, and that a validator can forget. The default `'stop'` keeps the partial-data rule of the [cursor API RFC](iso-bmff-cursor-api.md#contract), so the option is not a breaking change. The implementation follows in [#783](https://github.com/streaming-video-technology-alliance/common-media-library/pull/783), with the changelog entry and a section of the reading guide.

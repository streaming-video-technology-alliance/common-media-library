---
status: draft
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

A new `truncated` option on `IsoBoxReadConfig` sets what a walk over a list of boxes does before a truncated box. The default, `'stop'`, keeps the behavior of 2.0.0: the walk ends and reports nothing. With `'throw'`, the walk throws a `RangeError`. A cursor keeps the option of its input, so every cursor that a walk creates has it too.

```ts
import { createIsoBoxReadCursor, seekIsoBoxes } from '@svta/cml-iso-bmff'

const cursor = createIsoBoxReadCursor(segment, { truncated: 'throw' })

// Throws if a box in a list that the search reads has a size below its
// header size, or declares more bytes than its parent holds.
const truns = seekIsoBoxes(cursor, ['moof', 'traf', 'trun'])
```

## Motivation

In 2.0.0, a walk stops before a truncated box. The [cursor API RFC](iso-bmff-cursor-api.md#contract) chose that rule for partial data: "For partial data, a `null` result means that the caller can try again with more bytes." The rule is right for a player that parses a segment while it downloads.

A validator has complete data, and needs the opposite rule. For a validator, a truncated box means that the data is malformed. The functions of 2.0.0 give the validator no way to see it:

- `seekIsoBox` returns `null` for a missing box and for a truncated box.
- `seekIsoBoxes` returns a shorter array and no error. The amendment of [#771](https://github.com/streaming-video-technology-alliance/common-media-library/pull/771) states this rule.
- `iterateChildBoxes`, `readChildBoxes` and `readIsoBoxes` end early. The caller can compare the `end` of the last box with the `end` of the parent, but only if the caller iterates the list itself.

### The caller

moq-playa replaced its box code with this package in [littlespex/moq-playa#5](https://github.com/littlespex/moq-playa/pull/5). Two of its functions need the strict rule, and a review of that pull request found a defect in the one that does not have it.

`readSegmentTimeRanges` decides whether a CMAF fragment can go to Media Source Extensions. Before the change, its own walk reported a moof or traf child with a size below 8 as `malformed-moof`, and the player dropped the fragment. After the change, the function reads its trun boxes with `seekIsoBoxes`. A child with a bad size now ends the walk with no error. The function scores the trun boxes before that child and ignores the rest, so bytes with no score can reach `appendBuffer`.

`readFirstSamplePresentationTime` already checks the rule itself. Its helper iterates every child and keeps the `end` of the last one:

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

The fix for `readSegmentTimeRanges` without this RFC is a second walk of each list with `nextIsoBox`, and a test of `pos === end` after the walk. That works, but each validator writes the same check, and a validator that forgets it fails open, as this one did.

The [#770](https://github.com/streaming-video-technology-alliance/common-media-library/pull/770) rule keeps a function with no caller out of the public API. This option has a caller: the two functions above.

## Guide-level explanation

### Turn the option on

Pass `truncated: 'throw'` in the configuration of `createIsoBoxReadCursor`, `seekIsoBox`, `seekIsoBoxes` or `readIsoBoxes`. Every walk with that cursor, and with every cursor that a walk returns, then throws before a truncated box.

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

Do not use the option for partial data. A box that the download has not finished is a truncated box, and the walk throws for it. The default `'stop'` is the rule for partial data.

## Reference-level explanation

### Types

```ts
export type IsoBoxReadConfig<V extends IsoInt64 = number> = {
  readers?: NoInfer<IsoBoxReaderMap<V>>
  /**
   * What a walk over a list of boxes does before a truncated box.
   * With `'stop'`, the walk ends. With `'throw'`, the walk throws a `RangeError`.
   * The default is `'stop'`.
   */
  truncated?: 'stop' | 'throw'
} & /* int64, unchanged */
```

`IsoBoxReadCursor` gets the same optional field, as it has `readers` and `int64`.

### Truncated box

The rule of `readIsoBoxSize` defines a truncated box, with no change. A box is truncated if the data ends inside the box, or if its size is below its header size. A `uuid` box with a size below its header plus 16 bytes is truncated. A box with `size` 0 extends to the end of its list and is not truncated.

### Functions

With `truncated: 'throw'`, these functions throw a `RangeError` where 2.0.0 stops:

| Function | 2.0.0, or `'stop'` | `'throw'` |
|---|---|---|
| `readIsoBoxes`, `readChildBoxes` | Stop before the box | Throw |
| `nextIsoBox` | Returns `null`, `pos` does not move | Throws, `pos` does not move |
| `iterateChildBoxes` | Ends | Throws from `next()` |
| `seekIsoBoxes` | Returns a shorter array | Throws |
| `seekIsoBox` | Returns `null` | Throws |

`seekIsoBox` stops at the first box at the path. A truncated box after that box is not read, so the function does not throw for it. To check a complete list, use `seekIsoBoxes` or `iterateChildBoxes`.

`readIsoBoxSize` does not change. It takes no cursor and no configuration.

A walk stops at the end of its list with no error, in both modes. A list that ends exactly at `end` has no truncated box.

### Error

The error is a `RangeError`, as for a field function that reads past `cursor.end`. The message has the position of the truncated box and the end of its list:

```
Truncated box at position 112: the list ends at 140
```

### Inheritance

A cursor from `iterateChildBoxes`, `seekIsoBox` or `seekIsoBoxes` has the `truncated` value of its input. The three functions create each cursor with the internal function `createCursorAt`. That function copies the field only when it is set, as it does for `depth`, so a walk in the default mode creates the same objects as in 2.0.0. `createIsoBoxReadCursor` sets the field from the configuration, as it sets `readers` and `int64`.

### Prototype

The branch of this RFC has a prototype on `main` at commit `a736f9f83` (release 2.0.0). One internal function, `checkTruncated`, has the comparison and the `throw`. Each of the six walks calls it in the branch that ends the walk. A new test file, `truncated.test.ts`, has 9 tests for the rules of this section. The 1579 tests of the package pass, and the lint and the type check pass.

## Drawbacks

- The package gets one more public option and one more field on the cursor.
- A validator still needs its own rules for anything else. The option does not reject `size` 0 or `largesize`, which `readFirstSamplePresentationTime` rejects as moq-playa policy.
- **Size.** The check adds bytes to every bundle with a walk, also for an adopter who never sets the option. The table shows the change of each bundle.

  | Bundle                                                                                                   | Minified before | Minified change | Gzipped before | Gzipped change |
  | -------------------------------------------------------------------------------------------------------- | --------------- | --------------- | -------------- | -------------- |
  | `readIsoBoxes`                                                                                           | 1597 B          | +131 B          | 944 B          | +47 B          |
  | `readIsoBoxes` with `readTrun`, `readTfhd`, `readTfdt`, `readMfhd`                                       | 3259 B          | +131 B          | 1588 B         | +38 B          |
  | `nextIsoBox` and `createIsoBoxReadCursor`                                                                | 767 B           | +136 B          | 499 B          | +64 B          |
  | `iterateChildBoxes` and `createIsoBoxReadCursor`                                                         | 991 B           | +170 B          | 596 B          | +76 B          |
  | `seekIsoBox`                                                                                             | 1149 B          | +170 B          | 644 B          | +67 B          |
  | `seekIsoBoxes`                                                                                           | 1142 B          | +168 B          | 650 B          | +63 B          |
  | `readIsoBoxes`, `nextIsoBox`, `iterateChildBoxes`, `seekIsoBox`, `seekIsoBoxes`, `createIsoBoxReadCursor` | 3077 B          | +213 B          | 1477 B         | +70 B          |

  The bundler is `vp pack` with `--minify` and ESM output. `@svta/cml-utils` is external. `gzip -9` counted the bytes, with no source map comment. Each "before" value is the same bundle on `main` at commit `a736f9f83`. Each "after" value is the prototype. Two builds of the prototype gave the same bytes.

  The message template is about 19 of those bytes after gzip. With the message `Truncated box at ${at}`, each bundle is 19 or 20 bytes smaller after gzip, and the bundle with the four readers is 8 bytes smaller.

- **Time.** The check runs once for each walk, in the branch that ends the walk. `createCursorAt` tests one more field for each cursor. No benchmark measured the time.

## Rationale and alternatives

### A check in each caller

The caller walks the list with `nextIsoBox` and tests `pos === end` after the walk. That needs no change to the package. The drawback is the defect in the motivation: a caller that uses `seekIsoBoxes` has no position to test and must walk the list a second time. A caller that forgets the second walk fails open, and no type or test of the package can catch it.

### `throw` as the default

That rule breaks the partial-data contract of the cursor API RFC, so it needs version 3.0.0. A player that parses a segment while it downloads would then need an option for the default case. Rejected.

### A separate error class

An error class for a read past the end of a box, such as the `IsoBoxReadError` that [#770](https://github.com/streaming-video-technology-alliance/common-media-library/pull/770) removed, would let a caller separate malformed data from a wrong argument. A caller that passes a literal path and literal types gets a `RangeError` from the package only for malformed data, so `instanceof RangeError` is enough. No caller needs the class. Not proposed.

### A stop position on the result of `seekIsoBoxes`

A property on the array, or a second return value, could give the position where the search stopped. A search has one stop position for each list, so one number cannot describe a search over several levels. Rejected.

## Unresolved questions

1. **Name and values.** `truncated: 'stop' | 'throw'` names the case and the action. A boolean such as `strict: true` is shorter, but it suggests rules that the option does not have, such as a rejection of `size` 0.
2. **Two messages.** The data can end inside the box, or the size can be below the header size. Should the message separate the two cases? Two messages cost more bytes. One message with the position is enough for a validator that reports a byte offset. A shorter message, `Truncated box at ${at}`, saves about 19 bytes after gzip in each bundle, as [Drawbacks](#drawbacks) shows.
3. **The `uuid` rule.** A `uuid` box below 24 bytes is truncated by the rule of `readIsoBoxSize`. `@svta/cml-c2pa` and `@svta/cml-drm` call `readIsoBoxSize` with `ignoreUserType`. Should the option have a value that ignores `usertype` too?

## Future possibilities

- A `readIsoBoxDeclaredSize` function, removed by #770, would let a caller with partial data separate a box that the download has not finished from a box with a bad size. This RFC does not need it.

## Final Decision

Pending review.

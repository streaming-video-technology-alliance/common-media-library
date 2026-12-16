# Workers: transmux integration

[steps.md](steps.md) defines each step. This file assigns each step to a session, a model, and an effort level.

## Sessions

Each session runs in its own worktree, on a branch from `feat/transmux`. A session ends each step with a pushed branch and a passing root `npm test`.

| Session | Steps | Model | Effort | Reason |
|---|---|---|---|---|
| Lead | R1 to R6, reviews, the ledger | `fable` | high | RFC text, rulings, and trial merges need the full history of both RFCs. |
| iso-bmff | A1, A2 | `opus` | high | RFC 827 numbers every rule. The package has many readers and writers to copy. |
| Readers | B1, B2 | `opus` | high | ISO/IEC 13818-1 and the codec headers are fixed layouts. The step has no public function. |
| Core | B3, B4, B5, B6 | `fable` | xhigh for B3 and B4, high for B5 and B6 | The state between calls, the rollover, the `init` comparison, and the removal of parameter sets interact. Most rulings of RFC 826 apply here. |
| Measurements | M1 to M9 | `opus` | medium | The work is harness code and device setup. The methods exist from earlier measurements. |

Start rules:

- Pass `source_branch: feat/transmux` at the start of each session. A session without that value starts at `main`.
- The iso-bmff session and the readers session start together, after step R1.
- The core session starts when A1 and B2 are merged.
- The measurements session starts when B4 is merged.

## Subagents inside a session

A subagent is correct for work that returns one result to its session. Each subagent below owns one directory of the same checkout and exports nothing.

| Session | Subagent work | Model | Effort |
|---|---|---|---|
| Readers | H.264: NAL units, SPS fields, limits of an access unit | `opus` | high |
| Readers | Reader of ADTS headers and frames | `sonnet` | medium |
| Readers | Reader of MPEG audio headers and frames | `sonnet` | medium |
| Core | Read how hls.js and Shaka Player handle one case, with file lines | `Explore` | default |
| Lead | F1: the survey of public test files, with the licence statement of each source | `sonnet` | medium |
| Measurements | M1 bundle probes | `sonnet` | medium |
| Measurements | M8 conformance comparison | `sonnet` | medium |

The session writes the reader of TS packets itself while the three subagents run. Do not use `isolation: worktree` for these subagents. That worktree starts at the default branch, so it does not have `libs/transmux`.

## Brief for each session

Each brief has these parts, in this order:

1. The step, its row of [steps.md](steps.md), and its done criteria.
2. The RFC file and the recorded commit from the ledger. The session implements that text.
3. The rulings that the RFC records. The session does not propose a rejected option again.
4. The rule for a gap: if the RFC does not state a behaviour, the session stops and reports the gap. It does not choose.
5. The repository rules that apply: `AGENTS.md`, `.claude/rules/code-quality.md`, a changelog entry, TSDoc examples from test regions.
6. The end state: commits with `git commit -s`, a pushed branch, and the last lines of root `npm test`.

## Review of each pull request

| Check | When | Tool | Model |
|---|---|---|---|
| Performance, tree-shaking, API | Before the pull request opens | `code-reviewer` agent of the repository | `sonnet` |
| New public types (A1, A2, B1) | Before the pull request opens | `pr-review-toolkit:type-design-analyzer` | default |
| Error paths (B3, B4, B5) | Before the pull request opens | `pr-review-toolkit:silent-failure-hunter` | default |
| Correctness against the RFC | After the pull request opens | `/code-review high` in the lead session | `fable` |
| Input from the network (B3) | After the pull request opens | `/security-review` | `fable` |
| The pull request to `main` (R5) | Before the merge | `/code-review ultra`, started by the maintainer | cloud |

The lead session did not write the code, so its review is independent. The lead presents the findings and the cost of each fix. The maintainer decides before any fix.

## `/goal`

`/goal` sets one end condition for a session. A small model checks the condition after each turn. That model reads only the conversation, and it runs no command.

Use `/goal` in the four sessions that write code. The maintainer types the command after the brief. Example for step A1:

```text
/goal Step A1 is committed on its branch, the branch is pushed, and the last root "npm test" run printed "exit=0" in this conversation. Stop after 40 turns.
```

Rules:

- The session prints the exit code of `npm test` as its own line. The check cannot read a file.
- One goal for each step. Clear the goal with `/goal clear` before the next step.
- Do not use `/goal` in the lead session or in the measurements session. Their steps wait for a person or a device.

One fact is not verified: a session brief that starts with `/goal` may or may not set the goal.

## Features that this plan does not use

| Feature | Reason |
|---|---|
| Agent teams | The feature is experimental. The documents describe no separate worktree for a teammate. The lead loses each teammate after a resume. The sessions of this plan exchange no findings. The RFC and the ledger connect them. |
| The Workflow tool | No step has many equal parts. The measurements cannot run in parallel, because each time measurement runs alone. |
| `/loop` | No step repeats on a schedule. |

## Steps that need a person

| Step | Action |
|---|---|
| Every pull request | The maintainer opens it with `/create-pr feat/transmux` and merges it. |
| R2, R3, R4 | Rulings and both Final Decisions |
| M4, M6 | The LG TV must be on and reachable. |
| M5, M6 | Playback in Firefox and Safari |
| RFC 826, question 1 | A Tizen TV and a TV with Chrome 53. No session has such a device. |
| R6 | The first publish of the new package and the trusted publisher on npmjs.com |

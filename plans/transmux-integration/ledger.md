# Ledger: transmux integration

The lead session is the only writer of this file. It updates a row after each merge and after each ruling. It commits a change of this file directly to `feat/transmux`. Every other change uses a pull request.

[steps.md](steps.md) defines each step.

## Recorded commits

| Item | Commit | Date |
|---|---|---|
| `feat/transmux` base on `main` | 319447003 | 2026-12-16 |
| RFC 826, `rfc/mpeg-ts-transmuxer` | 238f01cb6 | 2026-12-17 |
| RFC 827, `rfc/iso-bmff-segment-writers` | 697b1bfba | 2026-12-17 |

## Steps

States: `todo`, `in progress`, `in review`, `merged`, `done`, `blocked`. A step with no pull request ends as `done`.

| Step | State | Branch | Pull request | Merge commit | Note |
|---|---|---|---|---|---|
| R1 | done | `feat/transmux` | 826, 827 | | The branch is pushed. Both RFC pull requests have the new base (2026-12-16). |
| R2 | done | Both RFC branches | 826, 827 | | Rulings 1 to 3 and 13 to 20 are in RFC 826 at 96c870e6e. Rulings 9 to 12 and 21 to 30 are in RFC 827 at dc76369ca. |
| F1 | done | | | | The survey is in "Fixture sources". Ruling 8 has the decision. |
| A1 | in review | `worktree/iso-bmff-segment-writers-v3` | | | Head 1bf2a2822, pushed. The branch starts at `origin/main` and has no plan file. The branch has the code of steps A1 and A2 and of rulings 28 to 30. The lead read the source changes of the head commit and found no defect. No pull request yet. The older branch `worktree/iso-bmff-codec-config-boxes-d4b75b` at ec94456e5 is out of date. |
| A2 | in review | `worktree/iso-bmff-segment-writers-v3` | | | Same branch and head as step A1. The older branch `worktree/iso-bmff-segment-writers` at 79c601cef is out of date. That branch has the changes of rulings 21 to 26 and the test changes of the review. The lead read the source change and found no defect. The contract is RFC 827 at 919ca034a, with the `pssh` input of `writeInitSegment`. |
| A3 | done | `rfc/iso-bmff-segment-writers` | 827 | | RFC 827 is at dc76369ca with rulings 27 to 30. Pull request 827 has the base `main`. |
| A4 | done | | | | The session `writers-trial` tested playback of the code at 1bf2a2822 on 2026-12-16. Every case plays in desktop Chrome, in Chrome 53, and on the TV. "Result of step A4" has the details. The session committed nothing. |
| A5 | todo | | 827 | | Needs the result of step A4. |
| A6 | todo | `worktree/iso-bmff-segment-writers-v3` | | | Needs step A5. |
| A7 | todo | | | | Needs step A6. |
| A8 | todo | | | | Needs step A6. |
| B1 | in review | `worktree/transmux-package-types-526fdb` | | | Head 6b4921d81, pushed. The branch has the 13 defect codes, the 7 error codes, and the fields `hSpacing` and `vSpacing`. Each of the two fields has a TSDoc comment. No pull request yet. |
| B2 | in review | `worktree/transmux-internal-readers` | | | Head 8b684b899, pushed. The branch has a merge of step B1 at 6b4921d81 and the three throws of ruling 19. The TSDoc of the audio readers states the throws. No pull request yet. |
| B3 | in progress | | | | The session `transmux-core` started on 2026-12-17 (ruling 35). Its worktree starts at step B2, and its first commit is a merge of `worktree/iso-bmff-segment-writers-v3` at 1bf2a2822. Rulings 15 to 20, 33, and 34 and the table in "Points of step B2" apply. |
| B4 | todo | | | | Needs A2 |
| B5 | todo | | | | |
| B6 | todo | | | | |
| M1 | in progress | | | | The part for RFC 827 is done, with no size check in the repository. "Results of the other trial rows" has the numbers. The part for RFC 826 waits for step B4. |
| M2 | in progress | | | | The part for RFC 827 is done on Node, on Chrome 53, and on the TV. `writeMediaSegment` is the slowest writer on Chrome 53. The part for RFC 826 waits for step B4. |
| M3 | todo | | | | |
| M4 | todo | | | | Human step: TV |
| M5 | in progress | | | | The part for RFC 827 passed in Firefox 162. Safari has no result: the maintainer must open the page in a visible tab. Step A4 has the result for Chrome. |
| M6 | todo | | | | Human step: TV, Firefox, Safari |
| M7 | todo | | | | |
| M8 | in progress | | | | Done for 155 local files against `mp4dump`. The conformance files of MPEG are not on the computer of the maintainer. The download needs the word of the maintainer. |
| M9 | todo | | | | |
| R3 | todo | | | | |
| R4 | todo | | | | |
| R5 | todo | | | | Condition: iso-bmff 3.0.0 published with the exports of RFC 827 |
| R6 | todo | | | | |

## Rulings

The maintainer ruled on each row. The words in quotation marks are the selected answer.

| Number | Date | Ruling | Answer | Applies to |
|---|---|---|---|---|
| 1 | 2026-12-16 | `createTsDemuxer` takes its own type, `TsDemuxerConfig`, with the field `codecs`. | "Own type" | RFC 826, B1 |
| 2 | 2026-12-16 | The first release writes no MP3 track in MP4. `mpegAudioCodec` works with `createTsDemuxer` only. The caller appends the frames to an `audio/mpeg` buffer. | "Demuxer only" | RFC 826, B3, B4, B5 |
| 3 | 2026-12-16 | `mpegAudioCodec` in the config of a transmuxer is a compile error. A codec for a transmuxer has its own type. | "Compile error" | RFC 826, B1 |
| 4 | 2026-12-16 | Each RFC pull request merges into `feat/transmux` at its Final Decision. A ruling is a commit on the RFC branch. | "At Final Decision" | R2, R4 |
| 5 | 2026-12-16 | The first release of `@svta/cml-transmux` has the version 0.1.0. | "0.1.0" | R6 |
| 6 | 2026-12-16 | The fixtures are `ffmpeg` files, the test files of Shaka Player, and other test files of other projects and sites, such as the HLS examples of Apple. | "ffmpeg plus Shaka files, and any other test/demo assets we can find in other projects or site" | F1, B3 |
| 7 | 2026-12-16 | The lead session commits a change of this file directly to `feat/transmux`. | "Direct commit" | This file |
| 8 | 2026-12-16 | Third-party test files are committed, with an entry in `NOTICE.md` for each source. The files of the Apple examples are included. | "All, Apple included" | B3 |
| 9 | 2026-12-16 | `readEsds` returns `undefined` for another descriptor order, for a byte after the last descriptor, and for a length that does not match. | "undefined for all" | RFC 827, A1 |
| 10 | 2026-12-16 | `readAvcC` returns `undefined` for bytes after its last field. | "Return undefined" | RFC 827, A1 |
| 11 | 2026-12-16 | A field that passes the end of a box throws a `RangeError`. A length that does not match returns `undefined`. The code of `readEsds` does not change. | "Keep the code, state it" | RFC 827, A1 |
| 12 | 2026-12-16 | `writeAvcC` writes 1 in each reserved bit, and `readAvcC` accepts both values. | "Accept both, write 1" | RFC 827, A1 |
| 13 | 2026-12-16 | Each code has a constant. An object collects the constants, and the type is the type of its values. | "Full repo pattern" | RFC 826, B1 |
| 14 | 2026-12-16 | A video sample starts at each access unit delimiter. If the demuxer found no access unit delimiter since the last reset, a sample starts at each PES packet. The sample has the PTS and the DTS of that PES packet. | "AUD, else PES packet" | RFC 826, B3 |
| 15 | 2026-12-16 | The caller must not change a buffer of `push` before the next `flush` or `reset` returns. The code does not change. | "Caller must not change it" | RFC 826, B3 |
| 16 | 2026-12-16 | An invalid adaptation field gives the defect `INVALID_ADAPTATION_FIELD`, and the packet is absent. A PES packet with no start code prefix gives the defect `INVALID_PES_PACKET`, and the PES packet is absent. | "Defect, data absent" | RFC 826, B1, B3 |
| 17 | 2026-12-16 | A PES packet with no start in the input, or one that is not complete at `flush`, gives the defect `PARTIAL_PES_PACKET`. The bytes are absent. | "Defect, data absent" | RFC 826, B1, B3 |
| 18 | 2026-12-16 | The expected continuity counter is the rule of hls.js. The demuxer removes one duplicate packet after each original packet, with no report. Every other difference is a `CONTINUITY_ERROR`. | "Drop one duplicate" | RFC 826, B3 |
| 19 | 2026-12-16 | Valid audio that the package cannot convert throws the new error code `UNSUPPORTED_AUDIO_FORMAT`. The cases are the free format of MP3, an ADTS frame with more than one raw data block, and a `channel_configuration` of 0. | "Throw a new code" | RFC 826, B1, B3 |
| 20 | 2026-12-16 | The demuxer reads the pixel aspect ratio of the SPS. The transmuxer writes a `pasp` box if the ratio is present and is not 1:1. | "Read it, write pasp" | RFC 826, B3 |
| 21 | 2026-12-16 | `creation_time` and `modification_time` of the initialization segment are 0. The RFC table states the value. | "0, stated in the table" | RFC 827, A2 |
| 22 | 2026-12-16 | `writeInitSegment` throws a `RangeError` for a `handlerType` other than `vide` and `soun`. | "Throw, stated as a rule" | RFC 827, A2 |
| 23 | 2026-12-16 | `writeMediaSegment` throws a `RangeError` for a `nalUnitLengthSize` other than 1, 2, 4, and `undefined`. The value 0 throws. | "Throw, 0 included" | RFC 827, A2 |
| 24 | 2026-12-16 | `trackId` of a media segment is an integer from 1 to 2^32 - 1. | "1 to 2^32 - 1" | RFC 827, A2 |
| 25 | 2026-12-16 | `sequenceNumber` gets a check with its name before the allocation. A sample field keeps the message of its field function. The three other message texts stay. | "Segment fields only" | RFC 827, A2 |
| 26 | 2026-12-16 | `writeInitSegment` writes a `compatibleBrands` list of the caller as it is, also with no major brand. | "Write the list as it is" | RFC 827, A2 |
| 27 | 2026-12-16 | The new exports of RFC 827 are part of `@svta/cml-iso-bmff` 3.0.0, not 3.1.0. This ruling replaces the decision of question 6 of RFC 827. | "We would like these new API members to be release in version 3" | RFC 827, A1, A2, R6 |
| 28 | 2026-12-16 | `createDefaultReaderConfig` and `createDefaultWriterConfig` get `readAvcC`, `readEsds`, `writeAvcC`, and `writeEsds` in 3.0.0. This ruling answers question 13 of RFC 827 and replaces the decision of question 5. | "Yes, in 3.0.0" | RFC 827, A1 |
| 29 | 2026-12-16 | `writeAvcC` writes the last four fields only if `chromaFormat` is not `undefined`, for every profile. The throw for the profiles 100, 110, 122, and 144 is removed. This ruling replaces the writer part of question 2 of RFC 827. | "Writer writes it" | RFC 827, A1 |
| 30 | 2026-12-16 | `EsdBox` gets the optional field `descriptorLengthSize`, from 1 to 4. `readEsds` sets the field only if a length field has more bytes than its value needs and every length field has the same size. `readEsds` returns `undefined` if such length fields have different sizes. `writeEsds` writes every length field with that size. With no field, `writeEsds` writes the fewest bytes. `writeEsds` throws a `RangeError` for another value, and for an `ES_Descriptor` length that does not fit. | "Record the length size" | RFC 827, A1 |
| 31 | 2026-12-16 | Pull request 827 and the code of steps A1 and A2 go to `main` before release 3.0.0, not to `feat/transmux`. The work for `@svta/cml-transmux` and RFC 826 stays on `feat/transmux`. | "Yes, to main" | Plan, RFC 827, A1, A2 |
| 32 | 2026-12-17 | The three `% 1` integer checks of `libs/iso-bmff/src/cursor` stay as they are. No pull request replaces them with the `Math.floor` form. | "Leave the checks" | iso-bmff, A2 |
| 33 | 2026-12-17 | A result of `createTsDemuxer` can hold views over an input buffer of `push`. Rule 23 of RFC 826 gets a second sentence: the caller of the demuxer must not change a `push` buffer while it uses a result with data of that buffer. | "Views, state the rule" | RFC 826, B3 |
| 34 | 2026-12-17 | `flush` copies the partial audio frame of rule 6 into a buffer that the state owns. Rule 23 of RFC 826 keeps its end. The same rule applies to every other byte that the state keeps after `flush` returns. | "Copy at flush" | RFC 826, B3 |
| 35 | 2026-12-17 | Step B3 starts now, on top of step B2 and the iso-bmff code branch. Step B3 does not wait for step A7. | "Start B3" | B3 |
| 36 | 2026-12-17 | `flush` ends the input. `flush` removes the PAT, the PMT, the continuity counters, and the previous video DTS. The end of the previous audio frame stays. | "Flush removes them" | RFC 826, B3 |
| 37 | 2026-12-17 | `flush` with no byte since the last `flush` or `reset` returns an empty result. `PROGRAM_TABLE_MISSING` needs at least one byte of input. | "An empty result" | RFC 826, B3 |
| 38 | 2026-12-17 | A packet with the discontinuity indicator is never a duplicate packet. Rule 25 gets that condition. | "Never a duplicate" | RFC 826, B3 |
| 39 | 2026-12-17 | A PES packet with fewer bytes than its `PES_packet_length` when the next PES packet of the PID starts gives `PARTIAL_PES_PACKET`. The bytes are absent. | "PARTIAL_PES_PACKET" | RFC 826, B3 |
| 40 | 2026-12-17 | A video sample that starts in a PES packet with no PTS is absent, with `PES_WITHOUT_PTS`. NAL units before the start of the sample join the open sample. | "PES_WITHOUT_PTS" | RFC 826, B3 |
| 41 | 2026-12-17 | An ID3 PES packet with no PTS is absent, with `PES_WITHOUT_PTS`. | "PES_WITHOUT_PTS" | RFC 826, B3 |
| 42 | 2026-12-17 | A single video sample at `flush`, with no sample before it, has the duration 0. A browser test of such a fragment is owed before the Final Decision of RFC 826. | "Duration 0" | RFC 826, B3 |
| 43 | 2026-12-17 | A track of `mpegAudioCodec` has the `codec` string `mp3` for every layer. Layers 1 and 2 give samples. | "mp3, all layers" | RFC 826, B3 |
| 44 | 2026-12-17 | The ID3 stream is the first stream of the PMT with `stream_type` 0x15. The demuxer reads no descriptor. | "First stream of 0x15" | RFC 826, B3 |
| 45 | 2026-12-17 | `flush` removes a partial TS packet, and the result has the new defect code `PARTIAL_PACKET`. The package has 14 defect codes. | "Removed, new defect" | RFC 826, B3 |
| 46 | 2026-12-17 | A packet with `adaptation_field_control` 0 is absent, with `INVALID_ADAPTATION_FIELD`. | "INVALID_ADAPTATION_FIELD" | RFC 826, B3 |
| 47 | 2026-12-17 | A PES packet with a header that does not fit is absent, with `INVALID_PES_PACKET`. | "INVALID_PES_PACKET" | RFC 826, B3 |
| 48 | 2026-12-17 | A video sample is a sync sample if it has an IDR slice. A sample with an I or SI slice is also a sync sample if an SPS is in the same PES packet. | "IDR, or I slice after SPS" | RFC 826, B3 |
| 49 | 2026-12-17 | Ruling 38 is withdrawn. A packet with the discontinuity indicator can be a duplicate packet, and the demuxer removes it. Clause 2.4.3.5 of ITU-T H.222.0 permits that removal. | "Remove it" | RFC 826, B3 |
| 50 | 2026-12-17 | A duplicate packet needs a previous packet of the PID that also has a payload. Rule 25 gets those words. | "Payload original" | RFC 826 |
| 51 | 2026-12-17 | A packet with `INVALID_ADAPTATION_FIELD` sets the expected counter of rule 24. That packet gets no counter check. | "Packet sets the counter" | RFC 826, B3 |
| 52 | 2026-12-17 | Rule 24 covers the PIDs that the demuxer reads: the PAT, the PMT, the selected streams, and the ID3 stream. | "PIDs that are read" | RFC 826 |
| 53 | 2026-12-17 | The `time` of a defect is the PTS of the PES packet or of the sample, after rule 7. Five codes have a time. A defect of a TS packet, of a PES header, or of a call has none. | "PTS, five codes" | RFC 826 |
| 54 | 2026-12-17 | The track config has every kept SPS and PPS. The SPS that the first slice of the first sample names through its PPS gives `width`, `height`, and `codec`. | "SPS of the first slice" | RFC 826, B3 |
| 55 | 2026-12-17 | Bytes before the first start code, with no NAL unit in progress, are removed with no report. | "Removed, no report" | RFC 826 |
| 56 | 2026-12-17 | At a PMT change inside one input, the PES packet in progress of a PID that leaves ends as at `flush`. The same codec continues on the new PID. Another codec starts a second track of that type in the result. | "End the PES, new track" | RFC 826, B4 |
| 57 | 2026-12-17 | An audio format change inside one result ends the track and starts a new track of the same type. Both tracks are in the result. | "New track" | RFC 826, B3, B4 |
| 58 | 2026-12-17 | If a PES packet has a delimiter, a sample starts at the delimiter. With no sample in progress, an SPS or a PPS before it goes to the kept sets and to no sample. Other NAL units before it are absent with no report. | "Sets kept, rest absent" | RFC 826, B3 |
| 59 | 2026-12-17 | Payload bytes after the `PES_packet_length` in the same TS packet are absent, with `PARTIAL_PES_PACKET`. The PES packet stays in the result. | "PARTIAL_PES_PACKET" | RFC 826, B3 |
| 60 | 2026-12-17 | The `stream_id` decides the header form of a PES packet, as Table 2-21 of ITU-T H.222.0. A PES packet with one of the eight values is absent with no report. Another PES packet without the bits '10' gives `INVALID_PES_PACKET`. | "stream_id decides" | RFC 826, B3 |
| 61 | 2026-12-17 | A packet with a `transport_scrambling_control` other than '00' is absent, with a new defect code. The proposed name is `SCRAMBLED_PACKET`. A packet with the `transport_error_indicator` is read as any other packet. The package has 15 defect codes. | "Defect for scrambled" | RFC 826, B1, B3 |
| 62 | 2026-12-17 | A PMT section with an `ES_info_length` that passes the end of the section is not a PMT. The demuxer waits for the next PMT. | "Not a PMT" | RFC 826, B3 |
| 63 | 2026-12-17 | Rule 27 for I and SI slices needs every slice of the sample after the SPS to be I or SI. This rule differs from both players, where the last slice decides. | "Every slice" | RFC 826, B3 |
| 64 | 2026-12-17 | `adaptation_field_control` '11' with an `adaptation_field_length` of 183 gives `INVALID_ADAPTATION_FIELD`. Control '10' with another length than 183 gives the same defect. | "INVALID_ADAPTATION_FIELD" | RFC 826, B3 |
| 65 | 2026-12-17 | The demuxer checks the ids of rule 28 for every sample. A sample is absent, with `SAMPLE_WITHOUT_PARAMETER_SET`, if its first slice names a PPS or an SPS that the demuxer does not keep. A sample with no slice NAL unit takes the last SPS. | "Every sample, by id" | RFC 826, B3 |
| 66 | 2026-12-17 | Rule 27 uses the sample, not the PES packet. The SPS and the I or SI slices are in the same sample. | "SPS in the same sample" | RFC 826, B3 |
| 67 | 2026-12-17 | The demuxer keeps the fact that the stream has delimiters (rule 20) until `flush` or `reset`. | "Until flush or reset" | RFC 826, B3 |
| 68 | 2026-12-17 | A scrambled packet with no payload gives no report. `SCRAMBLED_PACKET` needs a payload. | "No report, no payload" | RFC 826, B3 |
| 69 | 2026-12-17 | A scrambled packet with the `payload_unit_start_indicator` ends the PES packet in progress of its PID, as the start of the next PES packet does. A packet with `INVALID_ADAPTATION_FIELD` ends no PES packet. | "Indicator ends the PES" | RFC 826, B3 |
| 70 | 2026-12-17 | The demuxer reads the `section_number` of a PAT section. The first program of the PAT is the first program of the section with the lowest `section_number` that has a program. | "Read section_number" | RFC 826, B3 |
| 71 | 2026-12-17 | A section on the PMT PID is the PMT only if its `program_number` equals the `program_number` of the PAT entry. | "Compare program_number" | RFC 826, B3 |
| 72 | 2026-12-17 | The demuxer reads each section that starts in a packet. The read ends at the end of the payload or at a stuffing byte 0xFF. | "Read every section" | RFC 826, B3 |
| 73 | 2026-12-17 | A `PES_packet_length` of 0 on a PID that is not video gives `INVALID_PES_PACKET`. The PES packet is absent. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 74 | 2026-12-17 | A PMT section with a `program_info_length` that passes the end of the section is not a PMT. The demuxer waits for the next PMT. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 75 | 2026-12-17 | A PMT section with no stream entry gives no error. The PES packets in progress end as in rule 29, and the demuxer waits for the next PMT. If no PMT with a stream entry follows, `flush` throws `PROGRAM_TABLE_MISSING`. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 76 | 2026-12-17 | A section with a `section_syntax_indicator` of 0 is not a PAT or a PMT. The same applies to a `section_length` above 1021 and to a length field whose first two bits are not '00'. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 77 | 2026-12-17 | `PTS_DTS_flags` '01' gives `INVALID_PES_PACKET`. So does a wrong prefix of the PTS or the DTS, and a marker bit of 0 in those fields. The demuxer does not count the stuffing bytes of a PES header. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 78 | 2026-12-17 | A duplicate packet has the bytes of the previous packet, except the PCR fields. A packet with the discontinuity indicator needs the counter only, by ruling 49. A packet that repeats the counter with other bytes stays, and rule 24 reports `CONTINUITY_ERROR`. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 79 | 2026-12-17 | The demuxer does not check the three limits of clause 2.4.3.5 for the discontinuity indicator. | "No check" | RFC 826 |
| 80 | 2026-12-17 | The demuxer keeps each SPS and each PPS that it reads, also from a sample that is absent. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 81 | 2026-12-17 | The sample before a sample that is absent with `SAMPLE_WITHOUT_PARAMETER_SET` ends at the DTS of the absent sample. The track then has no sample for that time. The code stays. | "Leave it" | RFC 826, B4 |
| 82 | 2026-12-17 | A set that is only in an absent sample is not in the `config` of the same result, if that sample comes after the first sample of the result. A later sample that names the set is present. The code stays. | "Leave it" | RFC 826 |
| 83 | 2026-12-17 | If the first program of the PAT gets another `program_number`, the demuxer ends the PES packets in progress and waits for a PMT of that program, as in rule 37. A new PMT PID for the same `program_number` changes no stream until a PMT arrives on that PID. | "End the streams" | RFC 826, B3 |
| 84 | 2026-12-17 | The demuxer checks the `CRC_32` field of a PAT section and of a PMT section. A section with an error is not a PAT or a PMT. This ruling replaces the first sentence of rule 26. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 85 | 2026-12-17 | A version of the PAT applies when the demuxer has every section of that version, from 0 to the `last_section_number`. Until then, the earlier version applies. | "If there is a spec compliant option, use that one" | RFC 826, B3 |
| 86 | 2026-12-18 | A complete version of the PAT with no program ends the PES packets in progress, as in ruling 83. The demuxer then waits for a PAT with a program. If none arrives, `flush` throws `PROGRAM_TABLE_MISSING`. | "Send both" | RFC 826, B3 |
| 87 | 2026-12-18 | A scrambled packet with a payload and the `payload_unit_start_indicator` starts a PES packet that is absent, as a PES packet with `INVALID_PES_PACKET` is. The demuxer calls `drop` of the track reader. The report stays `SCRAMBLED_PACKET`. | "End them" | RFC 826, B3 |

Additions of the lead that have no ruling:

- Ruling 2: a track of `mpegAudioCodec` has no `config` box, so `DemuxedTrack.config` is optional.
- Ruling 3: the type names are `DemuxCodec` and `TransmuxCodec`. A `TransmuxCodec` has the public member `container: 'mp4'`. The question dialog showed both.
- Ruling 6: step F1 lists the licence statement of each source, and the maintainer decides for each source.
- Ruling 13: the names of the constants are `STREAM_DEFECT_CODE_` and `TRANSMUX_ERROR_CODE_` plus the code, after the pattern of `libs/error-codes`.
- The largest `decoderSpecificInfo` of `writeEsds` has 2^28 - 30 bytes. That number follows from rules 4 and 7 of the `esds` box, so it had no question.
- Ruling 18: the condition was a read of the clause. The lead found the sentences only in patent texts that quote ISO/IEC 13818-1. Those sentences agree with the ruling. Nobody read the standard itself.
- Ruling 20: `DemuxedTrack` gets the fields `hSpacing` and `vSpacing`, after the field names of the `pasp` box. The trial build table gets a row for an anamorphic stream.
- Contract rule 26: the demuxer does not check the `CRC_32` field of a PAT or a PMT.
- An SPS that the demuxer cannot read counts as no SPS for `SAMPLE_WITHOUT_PARAMETER_SET`.
- A width or a height above 16 bits is a fourth case of `VALUE_OUT_OF_RANGE`.
- Contract rule 7 now says "more than 2^32". A difference of exactly 2^32 changes no timestamp.

## Evidence for ruling 2

| Probe | MP3 in MP4 | `audio/mpeg` |
|---|---|---|
| A Chromium 156 build of a desktop application, 2026-12-16 | Not supported: `mp3`, `mp4a.6b`, `mp4a.69`, `mp4a.40.34` | Supported |
| LG TV with webOS 22, 2026-12-11 | Not supported. The record of that probe does not list the tested codec strings. | Supported |

Both players write the `.mp3` sample entry: `mp4-generator.ts:781` of hls.js and `mp4_generator.js:385` of Shaka Player. hls.js selects an `audio/mpeg` buffer first (`mp4-remuxer.ts:402`). `AudioSampleEntryType` of `@svta/cml-iso-bmff` has no `.mp3`.

## Fixture sources

A subagent of the lead made this survey on 2026-12-16. It downloaded no media file.

| Source | Licence | Files of use | Checked by |
|---|---|---|---|
| Apple advanced example, `img_bipbop_adv_example_ts` | No licence found. The page says "This example is for testing only." | TS with H.264 video only, packed AAC, packed AC-3, packed E-AC-3 | The survey read the playlists. |
| Shaka Player, `test/test/assets` | Apache-2.0 for the repository. No origin for a file. | TS with H.264 and AAC, MP3, AC-3, E-AC-3, HEVC, ID3, B-frames, a rollover, a gap. Packed AAC, MP3, AC-3, E-AC-3. | The survey ran `ffprobe`. |
| mux.js, `test/segments` | Apache-2.0 for the repository. No origin for a file. | TS with captions (by the file name), packed AAC, a PAT and PMT in the middle of a file | The survey read the file list only. |
| videojs/http-streaming, `test/segments` | Apache-2.0 for the repository. No origin for a file. | Packed AAC and AC-3 with ID3, ID3 in TS, captions, PTS and DTS cases | The survey read the file list only. |

Facts that the lead checked:

- `captions-test.ts` of Shaka Player has 453 `GA94` marks, so the file has caption data.
- `hls-ts-h264/fileSequence0.ts` of Shaka Player has 282,376 bytes. The survey reports the same size for the first segment of the Apple example. That file has 180 `GA94` marks.
- The TS and packed audio files of Shaka Player have 44 MB in total. Step B3 selects a small set.

No source has four cases. The cases are a segment that does not start with a key frame, a changed SPS or PPS, an audio gap, and SAMPLE-AES in TS. The tests make the first three cases from `ffmpeg` files and byte edits. SAMPLE-AES is not part of the first release.

Before a download, step B3 reports each file with its URL and its size.

## Evidence for rulings 9 to 12

The lead read 267 local MP4 files with the build of step A1 on 2026-12-16.

| Count | Fact |
|---|---|
| 16 | Different `esds` boxes. Each one reads as an `EsdBox`. |
| 27 | Different `avcC` boxes. None has bytes after its last field, and none ends inside a field. |
| 8 | `avcC` boxes with a High profile and no last four fields |
| 1 | `avcC` box with a reserved bit of 0 |

## Check of step B2

The lead compared the two audio readers of commit 27a607c37 with `ffprobe` on 30 files. The frame count, the sample rate, the channel count, and the byte total are equal for each file.

| Files | Content |
|---|---|
| 9 | MP3 from `ffmpeg`: MPEG-1, MPEG-2, and MPEG-2.5 sample rates, 8 to 320 kbit/s |
| 4 | MPEG audio layer 2 from `ffmpeg` |
| 8 | ADTS AAC from `ffmpeg`: 8 sample rates, 1, 2, and 6 channels |
| 9 | Packed AAC and packed MP3 of Shaka Player |

No file has MPEG audio layer 1. The B2 session wrote the TS and PES readers from Wikipedia pages and the audio tables with no document. No reader names a clause of ISO/IEC 13818-1, 14496-3, or 11172-3.

## Open decisions

Ruling 29 removes the throw of `avcC` rule 5, so the point of the A1 review about its error message is closed.

Rulings 33 and 34 close the two points of rule 23 of RFC 826. The RFC edit of rules 6 and 23 is commit c149d7b0e, on top of 96c870e6e. The lead pushed the commit on 2026-12-17 after the word of the maintainer ("Push it"). The brief of step B3 has the two new texts, and the lead sent the new head to the session.

The questions of both RFCs are part of step R3.

Casey approved two TSDoc fixes for step B1 and step B2. Both fixes are done:

- Step B1 at 6b4921d81: `vSpacing` of `DemuxedTrack` has a TSDoc comment. RFC 826 still shows one comment above `hSpacing`. The two texts differ in the comments only.
- Step B2 at 8b684b899: the TSDoc of `AdtsHeader.rawDataBlocks` and `AdtsHeader.channelConfiguration` states the values after ruling 19. The `@throws` lines of `readAdtsFrames` and `readMpegAudioFrames` name `UNSUPPORTED_AUDIO_FORMAT`.

The lead read both diffs. The diffs change TSDoc only. The session reports that the root `npm test` passed on both branches.

The maintainer gave rulings 27 and 28 in the iso-bmff session, and that session reported them to the lead. The lead read the answer of ruling 28 in the transcript of that session. The lead did not read the message of ruling 27. Rulings 29 and 30 came the same way, and the lead did not read the messages of the maintainer for them.

Ruling 31 settles the route. `steps.md` has the new steps A3 to A8 in "Route of RFC 827 since ruling 31". Two points stay open:

- The lead changed the base of pull request 827 to `main` on 2026-12-16. The RFC edit for rulings 27 to 30 is commit dc76369ca, pushed on 2026-12-16 after the word of the maintainer. Step A3 is done.
- Step B3 needs step A1, and step A1 reaches `feat/transmux` in step A7. Step A7 waits for the trial build and the Final Decision of RFC 827. Ruling 35 closes this point: step B3 does not wait for step A7.

The iso-bmff session measured the default configurations with the four new functions, as minified and gzip bytes:

| Export | Before | After |
|---|---|---|
| `createDefaultReaderConfig` | 14,974 and 5,029 | 16,522 and 5,598 |
| `createDefaultWriterConfig` | 15,931 and 5,275 | 17,466 and 5,850 |
| `readEsds` | 1,193 and 674 | 1,477 and 788 |
| `writeEsds` | 2,579 and 1,269 | 2,862 and 1,384 |

The lead did not measure these sizes.

The iso-bmff session reports the cause of rulings 29 and 30. With ruling 28, three of the four `avcC` fixtures did not read and write back to the same bytes. Three of the four `esds` fixtures had the same result. The causes:

- Three files have a High profile `avcC` box with no last four fields: `240fps_go_pro_hero_4.mp4`, `test_frag.mp4`, and `time_to_sample.mp4`.
- One file has `esds` length fields of 3 bytes, and two files have length fields of 4 bytes.

The code of rulings 28 to 30 is the head commit 1bf2a2822 of the branch `worktree/iso-bmff-segment-writers-v3`. The lead read its source changes and found no defect. The session reports that the root `npm test` passed with 427 files and 7078 tests. The lead found two small points. The default configurations have the key `esds` before the key `encv`, which is not the order of the alphabet. The TSDoc of `writeAvcC` names hls.js, Shaka Player, and "many encoders" as a reason. RFC 827 needs an edit for rulings 29 and 30. The edit changes the rules of `writeAvcC` and `readEsds`, the type `EsdBox`, question 2, and one row of the alternatives.

## Result of step A4

The session `writers-trial` wrote segments with `writeInitSegment` and `writeMediaSegment` from the samples of three local files. A page appended the segments to Media Source Extensions and played them. The lead compared the report with the raw result files and found no difference.

| Target | Cases that play | Negative control |
|---|---|---|
| Desktop Chrome 159, headless | 5 of 5 | Rejected |
| Chrome 53, Electron 1.4.16 | 5 of 5 | Rejected |
| LG webOS 22 TV, Chrome 87 | 5 of 5, on an http page and on an https page | Rejected |

The five cases:

- Video and audio in two `SourceBuffer` objects
- Video with `nalUnitLengthSize` 4 and one byte array for each NAL unit
- Video with no `nalUnitLengthSize` and one byte array for each sample
- Audio
- A High profile `avcC` box with no last four fields

Facts of the output, from a read with the readers of the package:

- Each initialization segment has the brand `iso6` and the duration 0 in `mvhd`, `tkhd`, and `mdhd`.
- No file has an `sdtp` box. This result answers question 10 of RFC 827 for Chrome 53 and for the TV.
- Each video segment of the Main profile source has 46 to 49 samples with a negative composition offset.
- The two video outputs have equal bytes in each of the 8 segments.
- The negative control is a media segment with `data_offset` plus 1. Each target reports a decode error for it.

Limits of the test:

- The video with B-frames has the Main profile, 180 by 144 pixels, and segments of about 4 seconds.
- The High profile source has no B-frames and 0.5 seconds of video.
- No source has an `avcC` box with the last four fields.
- On the TV, the audio case and the High profile case reached the end of the buffer with no `ended` event.
- Firefox and Safari are not tested.

The Trial build table of RFC 827 has three rows with no result:

- The bundle sizes
- The time and the allocated bytes
- The comparison of `readAvcC` and `readEsds` with the conformance files

The harness and the raw results are in a local folder of the maintainer. No file of the harness is in the repository.

## Results of the other trial rows

The session `writers-trial` measured the code at 1bf2a2822 on 2026-12-17. The lead compared the report with the result files and found no difference. The lead ran no measurement.

Bundle sizes, as minified bytes and gzip bytes. Each number includes the existing functions that the export calls.

| Export | Minified | gzip |
|---|---|---|
| `writeInitSegment` | 8,178 | 3,055 |
| `writeMediaSegment` | 4,411 | 1,951 |
| `readAvcC` | 976 | 533 |
| `writeAvcC` | 2,470 | 1,147 |
| `readEsds` | 1,445 | 752 |
| `writeEsds` | 2,830 | 1,349 |
| `createDefaultReaderConfig`, `main` | 14,936 | 4,986 |
| `createDefaultReaderConfig`, trial | 16,485 | 5,557 |
| `createDefaultWriterConfig`, `main` | 15,893 | 5,206 |
| `createDefaultWriterConfig`, trial | 17,429 | 5,804 |

The growth of each default configuration agrees with the numbers of the iso-bmff session within 1 byte. Each absolute number is 37 or 38 minified bytes smaller. The session removes the source map comment before the count. RFC 827 at dc76369ca has the numbers of the iso-bmff session.

The readers against `mp4dump` of Bento4:

| Measure | Count |
|---|---|
| Files, unique | 155 |
| `avcC` boxes | 36 |
| `esds` boxes | 23 |
| Boxes that a reader returns as `undefined` | 0 |
| Fields that differ | 0 |
| Boxes with different bytes after a write | 1 |

The one box has 0 in the reserved bits of `avcC`, and `writeAvcC` writes 1. `mp4dump` does not print the last four fields of `avcC`. The 7 boxes with these fields have the same bytes after a write.

Time for one media segment, as the median in microseconds. The video input has 180 samples and 1,760,515 bytes. The audio input has 281 samples and 83,541 bytes.

| Input | Variant | Node | Chrome 53 | TV |
|---|---|---|---|---|
| Video | `writeMediaSegment`, one array for each NAL unit | 100.3 | 768 | 3,779 |
| Video | `writeMediaSegment`, one array for each sample | 95.9 | 711 | 3,928 |
| Video | `MP4.moof` of hls.js and its `mdat` loop | 104.0 | 688 | 4,404 |
| Video | `segmentData` of Shaka Player | 97.8 | 628 | 4,005 |
| Audio | `writeMediaSegment`, one array for each frame | 13.7 | 148 | 224 |
| Audio | `MP4.moof` of hls.js and its `mdat` loop | 23.6 | 95 | 304 |
| Audio | `segmentData` of Shaka Player | 19.3 | 59 | 258 |

- Node and the TV: no video difference is outside the range of the runs. For audio, `writeMediaSegment` is the fastest on Node.
- Chrome 53: no two ranges overlap, and `writeMediaSegment` is the slowest variant for both inputs.
- The session names a possible cause and did not test it. The write cursor writes each field with a `DataView` method. Both players write single bytes into a `Uint8Array`. The section "Cause of the Chrome 53 time gap" has the later test.
- On Node, `writeMediaSegment` allocates ArrayBuffer memory equal to its result. Both players allocate about 10 kB more for video and about 18 kB more for audio.
- The hls.js variant has a copy of the `mdat` loop of its remuxer in the harness, with no timestamp code.

Playback in Firefox 162, headless: the 5 cases play. Firefox accepts the append of the negative control and reports a decode error for its first sample.

Safari 27.2 gave no result in two tries of the session. Casey then opened the page. Every append succeeds, and every buffered range is as expected. `play()` fails with `NotAllowedError` in all cases of that run. The negative control fails with a decode error.

The session then changed the page for Safari, and Casey ran it two more times. In the second run, the tab was hidden, and the two cases with video only stopped early. In the third run, the tab stayed in front, and the 5 cases play. The first case needed one click on a button of the page. Safari rejects the append of the negative control. The video element is muted, so the case with audio only proves that playback time reaches the end. It does not prove that sound came out. The lead compared the third run with `results/safari.json` and found no difference.

## Cause of the Chrome 53 time gap

The session `writers-trial` tested the cause on 2026-12-17 with three builds of the code at 1bf2a2822. The builds are copies of the source in the trial folder. The lead read the patch of the nomod build and computed the Chrome 53 numbers again from the result files. The lead ran no measurement.

| Build | Change |
|---|---|
| unchanged | none |
| bytes | each `DataView` set call on the write path writes single bytes into a `Uint8Array` |
| nomod | the integer check of `writeBytes` and of `checkInteger` uses `Math.floor(x) !== x` in place of `x % 1` |

The three builds write equal bytes for the video input and for the audio input.

Chrome 53, 6 launches for each cell, as the median in microseconds with the range. The session reports the fourth of the 6 values as the median.

| Input | unchanged | bytes | nomod | hls.js | Shaka Player |
|---|---|---|---|---|---|
| Video, one array for each NAL unit | 770 (754 to 785) | 765 (752 to 798) | 690 (678 to 701) | 700 (662 to 706) | 632 (623 to 654) |
| Video, one array for each sample | 709 (700 to 714) | 696 (689 to 716) | 685 (666 to 695) | | |
| Audio, one array for each frame | 144 (138 to 149) | 144 (140 to 148) | 87 (85 to 88) | 87 (85 to 96) | 57 (56 to 60) |
| Audio, one array for each sample | 153 (149 to 155) | 141 (139 to 143) | 103 (98 to 105) | | |

The bytes column and the hls.js column are from one series. The other three columns are from a second series. The unchanged build ran in both series, and its two medians differ by at most 5 microseconds.

- The `DataView` methods are not the cause. The bytes build has the time of the unchanged build on Chrome 53, on Node, and on the TV. One row differs: audio with one array for each sample is 6 percent faster on Chrome 53.
- The `% 1` check causes most of the gap. A CPU profile of the unchanged build on Chrome 53 has 8.7 percent of its ticks in `ModulusStub` of V8. The profiles of the nomod build and of Shaka Player have no tick in that stub.
- The ranges of the nomod build and of the hls.js variant overlap on Chrome 53. Shaka Player stays faster, by about 30 microseconds for audio and about 55 for video. The profile has no call stacks, and the session did not find the cause of that difference.
- The nomod build did not run on Node or on the TV.
- `main` has the same three `% 1` checks in `libs/iso-bmff/src/cursor`: `checkInteger.ts`, `take.ts`, and `writeBytes.ts`. The nomod build changes two of them. `take.ts` is on the read path, and no build changes it.

The lead then measured the `% 1` test alone on 2026-12-17. The test machine has an Apple M1 Pro processor. Electron 1.4.16 is an x86-64 program, so macOS runs it through Rosetta 2.

| Measurement | Result |
|---|---|
| One call with `length % 1`, Chrome 53 | 221 ns |
| One call with `Math.floor(length) !== length`, Chrome 53 | 21 ns |
| One call with no integer check, Chrome 53 | 17 ns |
| Each of the three calls, Node 24 | 2 to 3 ns |
| The `fprem` loop of V8 5.3 in a C program, x86-64 under Rosetta 2 | 200 ns |
| `readUint32` with `take(cursor, 4)`, with and without `% 1`, Chrome 53 | 38 to 40 ns |

- V8 5.3 computes the remainder in the routine `ModulusStub`. The routine converts two small integers to float64. On x86-64, the remainder is the x87 instruction `fprem`. On ARM, the remainder is a call of a C function. The source is V8 5.3.332.47.
- The emulated `fprem` loop takes 200 ns. One `% 1` test takes 204 ns more than no test. The Chrome 53 gap of the trial is therefore the cost of one emulated instruction on this machine.
- 281 calls of 204 ns are 57 microseconds. The audio segment of the trial went from 144 to 87 microseconds.
- No measurement exists for a real x86-64 processor or for an ARM device with Chrome 53.
- A read with a literal size shows no cost of `% 1` in Chrome 53.
- The scripts are in the scratchpad of the lead session, folder `modbench`. The page `plans/modulus-integer-check/modulus-integer-check-explainer.html` shows the evidence. That file is not committed.

Size of `writeMediaSegment` alone:

| Build | Minified | gzip |
|---|---|---|
| unchanged | 4,411 | 1,951 |
| bytes | 4,646 | 2,030 |
| nomod | 4,436 | 1,952 |

Ruling 32 closes this point: the checks stay. The time of `% 1` on a real device with Chrome 53 is not measured.

## RFC 827 edit with the trial results

The lead wrote the edit on 2026-12-17 as a local commit on top of dc76369ca. The commit is 697b1bfba since the conformance result. The lead pushed the commit on 2026-12-17 after the word of the maintainer ("Push it"). Pull request 827 has the head 697b1bfba and the base `main`.

- The section "Trial build" now has the results: bundle sizes, time, playback on five targets, and the reader comparison.
- The size table of the default configurations has the numbers of the trial session and its method.
- Question 10 has its result. Question 26 is new and has ruling 32.
- The reader comparison now has a column for the conformance files of MPEG.

The maintainer answered "Conformance first" on 2026-12-17. The session `writers-trial` then downloaded `conformance-files.tar.gz` of the release r20250529, with 183,949,681 bytes. The lead compared the counts with the raw data and the SHA-256 of the archive with the report. The lead ran no comparison.

| Measure | Count |
|---|---|
| Files, unique | 224 |
| `avcC` boxes | 33 |
| `esds` boxes | 73 |
| Boxes that a reader returns as `undefined`, or that throw | 0 |
| Fields that differ from `mp4dump` | 0 |
| Boxes with different bytes after a write | 1 |

- The one box is the `avcC` box of `restricted.mp4`. It has 0 in one reserved bit, and `writeAvcC` writes 1.
- `mp4dump` shows no box for 5 of the 106 boxes. No field of these 5 boxes is compared.
- The box tree of the default configuration has 66 of the 106 boxes. The other 40 boxes are in a box that the default configuration does not read, such as an `mp4s` or `mp4v` sample entry. The session found those boxes by a search of the file bytes.

## Gaps of step A2

RFC 827 did not state these behaviours. The A2 session selected a behaviour for each gap. Each gap now has a ruling.

| Number | Gap | Behaviour of commit 1330f71db | Ruling |
|---|---|---|---|
| 1 | `creation_time` and `modification_time` of `mvhd`, `tkhd`, and `mdhd` | 0 | 21 |
| 2 | A `handlerType` other than `vide` and `soun` at run time | A `RangeError`. The type excludes the value. | 22 |
| 3 | A `nalUnitLengthSize` other than 1, 2, 4, or `undefined` at run time | A `RangeError`, but not for 0 | 23 |
| 4 | The range of `trackId` of a media segment | 0 to 2^32 - 1 | 24 |
| 5 | The text of four error messages | The session report has each text | 25 |

The rulings are in commit bc3613fbf of RFC 827.

The session kept the `writeMediaSegment` variant that writes the fields at the write cursor. The session measured both variants, with these sizes for `writeMediaSegment`:

| Variant | Minified bytes | gzip bytes |
|---|---|---|
| Fields at the write cursor (kept) | 4,366 | 1,975 |
| Box objects and box writers | 5,351 | 2,262 |

The times are from Node only. No run on Chrome 53 or a TV exists.

A `code-reviewer` subagent reviewed commit 1330f71db. It found no wrong byte in the output. The lead checked each finding of this table against the code. No fix is sent yet.

| Number | Finding | State |
|---|---|---|
| 1 | `nalUnitLengthSize: 0` at run time gives no error and no length field. The type excludes 0. | Confirmed. Ruling 23. |
| 2 | `writeMediaSegment` checks `sequenceNumber`, `trackId`, and the sample fields after it allocates the buffer. | Confirmed. Ruling 25 moves the checks of the segment fields before the allocation. |
| 3 | An empty `compatibleBrands` list gives an `ftyp` box with no compatible brand. | Confirmed. Clause 4.3 of ISO/IEC 14496-12:2026 says "should be repeated", so the output breaks no "shall". The reviewer reported a "shall". Ruling 26. |
| 4 | Seven of the nine layout tests of media rule 7 do not check `data_offset`. | Confirmed. Two other tests check it. The session adds the check to each layout test. |
| 5 | `data` accepts any typed array at run time. The type excludes it. | Not checked by the lead |
| 6 | The brand check allocates one array for each call. `sizes` grows with `push`. | Read, not measured |

## Gaps of step B3

The session `transmux-core` reported these gaps on 2026-12-17. RFC 826 and the rulings did not state the behaviour. Rulings 36 to 48 now decide rows 1 to 13, in that order. The last column is the behaviour of the code before the rulings. Rulings 37, 38, 44, 45, and 48 change that behaviour. The lead read the code of hls.js at cd338d2fa and of Shaka Player at 2ed47645f for each row before the question.

The RFC edit for rulings 36 to 48 is the local commit b69de1b5f, on top of c149d7b0e. The lead pushed the commit later on 2026-12-17, with the three commits after it. The lead sent the rulings to the session on 2026-12-17. Step B1 needs one more constant, `STREAM_DEFECT_CODE_PARTIAL_PACKET`. The session adds that constant in step B3.

| Number | Case | Behaviour until the ruling |
|---|---|---|
| 1 | State after `flush`: the PAT, the PMT, the continuity counters, and the previous video DTS | `flush` removes them. The end of the previous audio frame stays. |
| 2 | `flush` with no byte since the last `flush` or `reset` | `PROGRAM_TABLE_MISSING` |
| 3 | A packet with the discontinuity indicator that repeats the counter of the previous packet | Removed as a duplicate packet |
| 4 | A PES packet with fewer bytes than its `PES_packet_length` when the next PES packet starts | `PARTIAL_PES_PACKET`, bytes absent |
| 5 | A video PES packet with no PTS in which a sample starts | `PES_WITHOUT_PTS`, sample absent |
| 6 | An ID3 PES packet with no PTS | `PES_WITHOUT_PTS`, packet absent |
| 7 | `flush` when the track has one video sample since `reset` | Duration 0 |
| 8 | The `codec` string of a track of `mpegAudioCodec`, and layers 1 and 2 | `mp3`, and layers 1 and 2 give samples |
| 9 | Which stream of the PMT is an ID3 stream | Every stream with `stream_type` 0x15 |
| 10 | A partial TS packet at `flush` | Kept and copied. The next segment then throws `SYNC_BYTE_MISSING`. |
| 11 | `adaptation_field_control` 0 | `INVALID_ADAPTATION_FIELD` |
| 12 | A PES packet with a header that does not fit in the packet | `INVALID_PES_PACKET` |
| 13 | Which sample is a sync sample | A sample with an IDR slice. hls.js and Shaka Player also accept an I slice after an SPS. |

The session also reported results that follow from the rules:

- Two frames in one PES packet get the same DTS, so the demuxer throws `DTS_NOT_INCREASING`. RFC 826 states this cost under "Drawbacks".
- At 44.1 kHz, a run with chunks and a run with a whole segment can give different sample times. The difference is a fraction of a unit.
- `reset` removes a kept video sample and a partial PES packet with no report.
- One report of the session was wrong: Shaka Player does not clear its PMT at a discontinuity. Its parser never clears the PMT.
- Payload bytes of a PID with no PES packet in progress give one `PARTIAL_PES_PACKET` for each run of such packets.

### More gaps of step B3

The session added 13 rows after two code reviews. The rows have the numbers 14 to 26 here. Row 27 is from a later report. The note of the session uses the numbers 13 to 25 for the same rows. No ruling decides these rows yet.

The lead read three sources for each row on 2026-12-17:

- the code of the session at 2b79b255a, which is the pushed head of `worktree/transmux-ts-demuxer-a99f37`
- hls.js at cd338d2fa
- Shaka Player at 2ed47645f

The lead also counted each case with a script of the lead, which is not committed. The input was the 109 test files of Shaka Player that start with a sync byte. An H.264 stream is in 77 of them, with 11,748 video PES packets.

| Number | Case | Behaviour of the code now | hls.js | Shaka Player | Count |
|---|---|---|---|---|---|
| 14 | A packet with a payload repeats the counter of a previous packet with no payload | Not a duplicate packet. The result reports `CONTINUITY_ERROR`. | No duplicate rule | No duplicate rule | 0 packets |
| 15 | The expected counter after a packet with `INVALID_ADAPTATION_FIELD` | The packet does not change the expected counter | No such defect | No such defect | 0 packets with `adaptation_field_control` 0 |
| 16 | The PIDs that rule 24 checks | The PAT, the PMT, the selected streams, and the ID3 stream | No check by default. An option adds a check of the video PID. | No check | None |
| 17 | The `time` of a defect | The PTS of the PES packet or of the sample, after rule 7. A defect of a TS packet or of a PES header has no `time`. | No such field | No such field | None |
| 18 | The parameter sets of `DemuxedTrack.config`, and the SPS that gives `width`, `height`, and `codec` | Every SPS and PPS that the reader has by id after the first sample of the result. The last SPS gives the three values. | One SPS and one PPS. The first SPS stays until an SPS has another width, height, or pixel ratio. The PPS is the last one. | The first SPS and the first PPS of the segment | None |
| 19 | NAL unit bytes before the first start code, with no NAL unit in progress | Removed with no report | Removed with no report | Removed with no report | None |
| 20 | The PMT changes inside one input, and a PID leaves the PMT or changes its use | The PES packet in progress of that PID ends as at `flush`. A new codec starts a second track of the same type in the result. | The PES packet in progress ends at the next PES start of the new PID. One track for each type. | The packets of both PIDs go in one list. One track for each type. | 0 files |
| 21 | The audio format changes inside one result | One track with the format of the first frame, no report | The format of the first frame, no report | The format of the last PES packet of the segment, no report | None |
| 22 | NAL units before the first access unit delimiter of a PES packet, with no sample in progress | Form 1 throws `DTS_NOT_INCREASING`. In form 2, those NAL units are absent with no report. | An SPS or a PPS goes to the track configuration and to no sample. A slice starts a sample, and the delimiter starts a second sample with the same timestamps. | The same behaviour as hls.js | 0 files with form 1 |
| 23 | Payload bytes after the `PES_packet_length` in the same TS packet | Removed with no report | Read as payload | Read as payload | None |
| 24 | A PES packet with no optional header on a video PID, such as a `padding_stream` | The payload continues the previous NAL unit | No check of the `stream_id`. The bytes are read as an optional header. | The same behaviour as hls.js | 0 video PES packets with a `stream_id` outside 0xE0 to 0xEF |
| 25 | `transport_error_indicator` 1, and `transport_scrambling_control` other than 0 | Read as any other packet | Neither field is read by default. An option removes a video PES packet with the error indicator. | Neither field is read | 0 packets of each |
| 26 | A PMT with an `ES_info_length` that exceeds the section | The streams before that stream are the PMT | The list ends with that stream | The list ends with that stream | None |
| 27 | Rule 27 for a sample with several slices of different types, with an SPS in the same PES packet | One slice of type I or SI is enough | The last slice decides | The last slice decides | None |

Form 1 of row 22 is the first PES packet after `reset` with an SPS, a PPS, a delimiter, and a slice. Form 2 is the first PES packet after `flush` with a slice and a later delimiter. In 925 video PES packets of 2 files, the delimiter is not the first NAL unit.

The option of hls.js in rows 16 and 25 is `handleMpegTsVideoIntegrityErrors: 'skip'`. Its default is `'process'`.

More results of the lead:

- One more report of the session was wrong. The session wrote that both players keep the last SPS. Row 18 has the behaviour that the code of each player shows.
- The session counted 25 files with a media packet before the first PMT. That count includes packets of PID 0x11. Without PID 0x11, the count is 7 files.
- A stream with no delimiter can have a PES packet with no PTS that starts a NAL unit. Ruling 40 applies: the result reports `PES_WITHOUT_PTS`, and the new NAL units are absent.
- The reader does not compare the PTS of an audio PES packet in which no frame starts.
- A `TransmuxError` has no `defects`. The caller cannot read the defects that the demuxer found before the error.
- A new PAT can name the PID of a selected stream as the PMT PID. The PES packet in progress of that PID then ends, and the stream gives no more samples.
- Eight reader files of steps B2 and B3 name Wikipedia as the source of the TS layout. Each file states that ISO/IEC 13818-1 was not read.
- The Mac had no copy of ISO/IEC 13818-1 at that time. ITU-T H.222.0 has the same text. The ITU page offers the edition of 08/23 as a free PDF of 6,823,252 bytes. The edition in force, 04/25, needs payment. A download needs the word of the maintainer.
- Rows 14, 23, 24, 25, and 26 need the text of the standard before a recommendation.

### Step B3 after rulings 36 to 48

The session pushed commit 2ce4aaa8d to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-17. The commit has rulings 36 to 48. No pull request is open.

The lead checked the commit on 2026-12-17:

- The lead ran the root `npm test` at 2ce4aaa8d. The run passed with 459 test files and 7,471 tests.
- Each of the 21 test names in the report of the session is in the test files.
- The code change for rulings 37, 38, 44, 45, and 48 has the behaviour of each ruling.

Open points of the commit:

- The two review agents did not run on this commit.
- No run on a device and no run in Chrome 53 exists for step B3.
- Row 27 is new. It comes from the report of the session about ruling 48.
- The slice length check differs between the players by the NAL unit header byte. The code has the form of hls.js.
- A `flush` with no byte after `reset` returns the `PARTIAL_FRAME_DROPPED` defect of `reset`, by rule 6. The local RFC commit 8dc072e40 states that in rule 5. The commit is on top of b69de1b5f.

### Text of the standard for the gap rows

The maintainer approved the download on 2026-12-17 ("Download it"). The file is the 08/23 edition of ITU-T H.222.0, which is also ISO/IEC 13818-1:2023. The source is the ITU page of that edition. The file has 6,823,252 bytes and 350 pages. It is in `~/Downloads/itu-t-h222-0-2023-08/` and is not in the repository. Its SHA-256 starts with 2c758bbc.

The lead read these clauses. Each row names the gap rows that the clause decides or informs.

| Clause | Text of the standard | Rows |
|---|---|---|
| 2.4.3.3, `continuity_counter` | Duplicate packets are two consecutive packets of one PID, and only two. Both have the same counter and an `adaptation_field_control` of '01' or '11'. | 14 |
| 2.4.3.3, `continuity_counter` | The counter does not increment for an `adaptation_field_control` of '00' or '10'. | 14, 15 |
| 2.4.3.3, `adaptation_field_control` | A decoder discards a packet with the value '00'. | 15 |
| 2.4.3.5, discontinuity state | With the discontinuity state true, the second of two consecutive payload packets with one counter may be discarded. A stream must not lose PES payload or section data by that. | Ruling 38 |
| 2.4.3.5, `adaptation_field_length` | The value is 0 to 182 for '11' and 183 for '10'. Stuffing in the adaptation field is the only stuffing for a packet with PES data. | 23, 28 |
| 2.4.3.3, `payload_unit_start_indicator` | With the value 0, no PES packet starts in the packet. With the value 1, one PES packet starts, and only one. | 23 |
| 2.4.3.6, Table 2-21 | Eight `stream_id` values have no optional header. One of them is `padding_stream`. | 24 |
| 2.4.3.7, `padding_byte` | The decoder discards the padding bytes. | 24 |
| 2.4.3.3, `transport_error_indicator` | The value 1 states at least one bit error in the packet that was not corrected. The clause has no rule for a decoder. | 25 |
| 2.4.3.3, `transport_scrambling_control` | The field states the scrambling mode of the payload. Each value other than '00' is user-defined. | 25 |
| 2.4.4.10, `ES_info_length` | The first two bits are '00'. The other 10 bits are the byte count of the descriptors. | 26 |

The eight `stream_id` values are 0xBC, 0xBE, 0xBF, 0xF0, 0xF1, 0xF2, 0xF8, and 0xFF.

Results of the lead from that text:

- Row 14: the code agrees with clause 2.4.3.3. A duplicate packet needs an original packet with a payload.
- Ruling 38 does not agree with clause 2.4.3.5. The clause permits the removal of that packet and states that the removal loses no data. The lead recommended ruling 38 from the hls.js code, before the standard was available. The maintainer must decide if ruling 38 stays.
- Row 23: such bytes belong to no PES packet. The code removes them with no report. The same bytes in the next TS packet give `PARTIAL_PES_PACKET`.
- Row 24: the reader of step B2 finds the header form from the marker bits '10'. Table 2-21 finds it from the `stream_id`.
- Row 28 is new. The 109 test files have 148 packets with `adaptation_field_control` '11' and an `adaptation_field_length` of 183. All are in 8 files of one stream. The counter increments in each of them. The code reads such a packet as a packet with an empty payload, with no report. hls.js and Shaka Player skip the packet.
- The 109 test files have 14,527 PES packets with a `PES_packet_length`. None has more bytes or fewer bytes than that length.
- No file has `adaptation_field_control` '10' with another length than 183.

### Rulings 49 to 64 for the gap rows

The maintainer ruled on rows 14 to 28 and on ruling 38 on 2026-12-17. Ruling 49 withdraws ruling 38. Rulings 50 to 64 decide rows 14 to 28, in that order.

The lead read ITU-T H.264 (06/26) for rows 18, 19, 22, and 27. The maintainer approved that download ("Download it"). The file has 15,530,891 bytes and 854 pages. It is in `~/Downloads/itu-t-h264-2026-06/` and is not in the repository.

| Clause of H.264 | Text of the standard | Rows |
|---|---|---|
| 7.4.1.2.1 | A decoder stores the parameter sets for all ids. A slice names its PPS, and that PPS names the active SPS. | 18 |
| Annex B, B.1.1 and B.2 | Only bytes equal to 0x00 can be before the first start code. The decoder discards them. | 19 |
| 7.4.1.2.3 | A delimiter, when present, is the first NAL unit of its access unit. | 22 |
| 7.4.3, `slice_type` | With the values 5 to 9, all slices of the picture have the same type. | 27 |
| 3.69 | After an IDR picture, no picture needs an earlier picture. | 27 |

More counts of the lead in the test files of Shaka Player:

- No H.264 file has more than one SPS id or more than one PPS id.
- No audio file has a format change. The script read the first frame header of 6,719 audio PES packets in 60 files.
- No picture has both intra slices and other slices in the 74 files with delimiters.

Rulings 49, 51, 54, and 57 to 64 change the code of step B3. Rulings 50, 52, 53, 55, and 56 confirm the code. Ruling 61 needs one more constant in step B1. Rulings 56 and 57 give step B4 a new point: the transmuxer must define its output for two tracks of one type.

The maintainer asked for one more fact in each question: which option is more spec compliant. The lead now reads the standard before each recommendation.

The RFC edit for rulings 49 to 64 is two local commits, b41671051 and 7062da943, on top of 8dc072e40. The local head of RFC 826 is 7062da943, four commits after c149d7b0e. The lead pushed the four commits on 2026-12-17 after the word of the maintainer ("Push it"). The edit changes rules 20, 21, and 24 to 27, and adds rules 28 to 32. The defect table has the new row `SCRAMBLED_PACKET`. The section "Duplicate packets" now has the text of the standard. Unresolved question 5 is new: the output of the transmuxer for two tracks of one type.

The lead sent rulings 49 to 64 to the session `transmux-core` on 2026-12-17, and the session started. The message also asks the session to compare the eight reader files with the standard.

### Step B3 after rulings 49 to 64

The session pushed commit ea88b146b to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-17. Two commits follow 2ce4aaa8d. Commit a3ac6dfb6 has rulings 49 to 64. Commit ea88b146b corrects the slice type of a slice that continues in the next PES packet. No pull request is open.

The lead checked the commit on 2026-12-17:

- The lead ran the root `npm test` at ea88b146b. The run passed with 459 test files and 7,521 tests.
- The lead read the code change of `createTsDemuxer.ts`, of the readers in `ts/`, and of `createAvcReader.ts`. The code has the behaviour of rulings 49 to 64.
- By the report of the session, both review agents read ea88b146b and found no defect.

### Gap rows 29 to 46

The session reported these rows with the commit. Rows 29 to 34 are cases that rulings 49 to 64 leave open. Rows 35 to 44 are differences between a reader and the standard. Rows 45 and 46 are from the two reviews. No ruling decides these rows yet.

The lead read the clause of each row in ITU-T H.222.0 (08/23) or ITU-T H.264 (06/26). The lead also read the code at ea88b146b and both players, and counted each case in the 109 test files of Shaka Player. Those files have 272,298 packets, 1,657 PAT sections, 1,657 PMT sections, and 23,304 PES packets.

| Number | Case | Text of the standard | Behaviour of the code now | Both players | Count |
|---|---|---|---|---|---|
| 29 | Rule 28: the first slice names a PPS or an SPS that the reader does not keep, or the first sample has no slice | H.264, 7.4.1.2.1: a set is available before its activation | The last SPS gives `width`, `height`, and `codec`, with no report | No id is read | 0 files |
| 30 | Rule 27 for a sample with more than one PES packet | H.264 has no PES packet | The SPS must be in the PES packet of an I or SI slice. A slice of another type in a later PES packet ends the sync state. | The SPS flag is for one PES packet | 15 of 11,301 video PES packets have no delimiter |
| 31 | Rule 20: how long the demuxer keeps "the stream has delimiters" | H.264, 7.4.1.2.3: a delimiter is optional for each access unit | Until `reset`. A later input with no delimiter then gives no video sample and no report. | hls.js keeps it for the track. Shaka Player keeps it for one segment. | 0 files start with a PES packet with no delimiter |
| 32 | A scrambled packet with no payload | 2.4.3.3: the field is the scrambling mode of the payload | `SCRAMBLED_PACKET` | Not read | 0 scrambled packets |
| 33 | The PES packet in progress at a scrambled packet with the `payload_unit_start_indicator` | 2.4.3.3: the header is not scrambled. The value 1 states that a PES packet starts. | The PES packet in progress stays, and later clear packets continue it | Not read | 0 scrambled packets |
| 34 | A PES packet with one of the eight `stream_id` values and fewer bytes than its length | No text | `PARTIAL_PES_PACKET` | No such check | 0 such PES packets |
| 35 | A PAT with more than one section | 2.4.4.4 and 2.4.4.6: `section_number` and `last_section_number` | Each section is read alone | The first entry of each PAT packet | 0 of 1,657 |
| 36 | The `program_number` of a PMT section | 2.4.4.9: the `program_number` identifies the section. One PID can have the sections of several programs. | Not read | Not read | 0 of 1,657 with another program |
| 37 | A second section that starts in the same packet | 2.4.4.1 and 2.4.4.3: a packet can have more than one section | Not read | Not read | 0 packets |
| 38 | A `PES_packet_length` of 0 on a stream that is not video | 2.4.3.7: 0 is allowed only for video | Accepted | Accepted | 0 of 23,304 |
| 39 | A `program_info_length` that passes the end of the section | 2.4.4.10: the byte count of the descriptors | A PMT with no stream, so `NO_SUPPORTED_STREAM` | A PMT with no stream, no error | 0 of 1,657 |
| 40 | A PMT section with no stream (`section_length` 13) | 2.4.3.5: this section follows a PSI version discontinuity. A complete PMT comes after it. | `NO_SUPPORTED_STREAM` | No error | 0 of 1,657 |
| 41 | `section_syntax_indicator`, the first two bits of each length, and `section_length` above 1021 | 2.4.4.6 and 2.4.4.10: fixed values | Not checked | Not checked | 0 sections with another value |
| 42 | The PTS and DTS prefix, the marker bits, `PTS_DTS_flags` '01', and more than 32 stuffing bytes | Table 2-21 and 2.4.3.7: fixed values. The flags '01' are forbidden. | Not checked. The flags '01' give `PES_WITHOUT_PTS`. | Not checked. The flags '01' are read as a PTS and a DTS. | 0 of 23,304 |
| 43 | A packet that repeats the counter and has other bytes | 2.4.3.3: each byte of a duplicate packet equals the original packet, but a PCR | Removed as a duplicate packet | No duplicate rule | 0 packets repeat a counter |
| 44 | The limits for the discontinuity indicator on a PCR_PID and in three packets | 2.4.3.5 | Each packet with the indicator has no expected counter | No check | 6 packets with the indicator in 5 files |
| 45 | An SPS or a PPS in a sample that is absent | H.264, 7.4.1.2.1: a received set replaces the set with the same id | Not kept | A set in a dropped sample still goes to the configuration | No count |
| 46 | A section that is not a PMT, after a valid PMT of the same input | No text. Rule 26 excludes the CRC_32. | The earlier PMT stays, with no report | The later section is read | 0 of 1,657 |

Rows 34 and 46 follow from rulings 39 and 62, so the lead asks no question for them. Row 43 includes the cost of ruling 49 that the session reported.

### Rulings 65 to 80 for gap rows 29 to 45

The maintainer ruled on rows 29 to 33, 35 to 37, and 44 on 2026-12-17. Those answers are rulings 65 to 72 and ruling 79. Rows 34 and 46 have no ruling, because they follow from rulings 39 and 62.

After row 37, the maintainer gave one instruction for the other rows: "If there is a spec compliant option, use that one". The lead applied that instruction to rows 38 to 43 and to row 45. Those rows are rulings 73 to 78 and ruling 80. The lead asked a question only for row 44, where the standard has no rule for a decoder.

The standard states the valid stream for rulings 73 to 78 and 80. It does not state the report of a decoder. The lead chose these parts, and the maintainer has not confirmed them:

| Ruling | Choice of the lead | Reason |
|---|---|---|
| 73 | `INVALID_PES_PACKET` with the PES packet absent, not a new code with the data unchanged | Rulings 16 and 47 give the same output for an invalid PES header |
| 75 | `PROGRAM_TABLE_MISSING` at `flush`, if no PMT with a stream entry follows | Clause 2.4.3.5 requires a complete PMT after the PMT with no stream entry |
| 76 | The section is not a PAT or a PMT, with no report | Ruling 62 gives the same output. Both players read such a section, so this rule can give `PROGRAM_TABLE_MISSING` for it. |
| 77 | No count of the stuffing bytes | Clause 2.4.3.7 states that the decoder discards them. The limit of 32 bytes is a rule for the encoder, as in ruling 79. A count needs a parse of every optional field of the PES header. |
| 78 | `CONTINUITY_ERROR` for a repeated counter with other bytes, and the packet stays | Rule 24 already gives that report for a counter that is not the expected counter |
| 80 | A set in an absent sample replaces the kept set with the same id | Clause 7.4.1.2.1 of ITU-T H.264 has no condition for the access unit of the set |

Ruling 70 has one result for the code. The demuxer selects the program only after it has every PAT section with a lower `section_number`.

Ruling 77 changes one earlier output. `PTS_DTS_flags` '01' had the output `PES_WITHOUT_PTS`, because the code read those flags as no PTS. The output is now `INVALID_PES_PACKET`.

Rulings 65 to 78 and 80 change the code of step B3. Ruling 79 confirms the code. No ruling adds a defect code or an error code.

The lead sent rulings 65 to 80 to the session `transmux-core` on 2026-12-17, and the session started.

The RFC edit for rulings 65 to 80 is the local commit 65c8e71e0, on top of 7062da943. The lead pushed it on 2026-12-17 after the word of the maintainer ("Push it"). The edit changes rules 1, 20, and 25 to 28, and four rows of the defect table. Rule 32 gets the two limits that the demuxer does not check. Rules 33 to 37 are new. Rules 34 to 37 are the group "Program tables". The rows of `PROGRAM_TABLE_MISSING` and `NO_SUPPORTED_STREAM` have the PMT with no stream entry.

### Step B3 after rulings 65 to 80

The session pushed commit 04c187a54 to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-17. Four commits follow ea88b146b. Commit 773a07759 has rulings 65 to 80. Commits 7bf38410c and 7d85011e2 correct four defects that the two review agents of the session found. Commit 04c187a54 adds tests. No pull request is open.

The lead checked the commit on 2026-12-17:

- The lead ran the root `npm test` at 04c187a54. The run passed with 460 test files and 7,593 tests.
- The lead read the code change of `createTsDemuxer.ts`, of the readers in `ts/`, and of `createAvcReader.ts`. The code has the behaviour of rulings 65 to 80.
- The session named one test for each ruling that changes the code. The lead found each of the 15 test names in the test files.
- The lead ran the build over the 113 `.ts` files of Shaka Player with one `flush` call for each file. The run gave a result for 96 files. It threw `NO_SUPPORTED_STREAM` for 13 files and `SYNC_BYTE_MISSING` for 4 files. The defect counts equal the counts of the session.
- By the report of the session, both review agents found no defect in the last two commits.

| Defect code | Count | Files |
|---|---|---|
| `PTS_BEFORE_DTS` | 1,428 | 6 |
| `INVALID_ADAPTATION_FIELD` | 148 | 8 |
| `SAMPLE_WITHOUT_PARAMETER_SET` | 28 | 4 |
| `UNSUPPORTED_STREAM` | 16 | 16 |
| `PARTIAL_PES_PACKET` | 1 | 1 |
| `PARTIAL_PACKET` | 1 | 1 |

The session designed ruling 70 as follows. The demuxer keeps the first program of each PAT section by its `section_number`. A section with another `version_number` removes those entries. The demuxer does not read the `last_section_number`.

### Gap rows 47 to 54

The session reported these rows with the commit. No ruling decides these rows yet. The lead read the code at 04c187a54, the clause of each row, and both players.

| Number | Case | Text of the standard | Behaviour of the code now | Both players | Count |
|---|---|---|---|---|---|
| 47 | Ruling 65: a sample has no slice, and the demuxer keeps no PPS | H.264, 7.4.1.2.1: a slice names its PPS | The sample is absent, with `SAMPLE_WITHOUT_PARAMETER_SET`. The code had that behaviour before ruling 65. | No id is read | 28 defects of that code in 4 files |
| 48 | Ruling 65: a sample after the first sample is absent, with `SAMPLE_WITHOUT_PARAMETER_SET` | No text. Rule 10 states "the DTS of the next sample". | The sample before it ends at the DTS of the absent sample. The track has no sample for the time of the absent sample. | No sample is absent for an id | 0 files. No file has more than one SPS id or PPS id. |
| 49 | Rulings 65 and 80: a set is only in an absent sample, and a later sample of the same result names it | H.264, 7.4.1.2.1: a set is available before its activation | The later sample is present. The `config` of the result is from its first sample and does not have the set. | As row 45 | 0 `PES_WITHOUT_PTS` and 0 `INVALID_PES_PACKET` in 113 files |
| 50 | Ruling 69: packets with no scrambling and no start indicator follow a scrambled packet with the start indicator | 2.4.3.3: the field states the scrambling of one payload | The payloads are absent, with one `PARTIAL_PES_PACKET` | Not read | 0 scrambled packets |
| 51 | A scrambled packet on the PID of the PAT or of the PMT | 2.4.4.1: PSI is not scrambled. Annex A: the CRC decoder gives zero for a section with no error. | `SCRAMBLED_PACKET`, and the payload is absent. The section in progress continues with the next packet, so a section can have bytes of two sections. Rule 26 has no CRC_32 check. | Neither reads the field. Neither checks the CRC_32. | 0 scrambled packets. All 3,314 sections have a correct CRC_32, and none is in more than one packet. |
| 52 | The first program of the PAT changes inside one input | 2.4.4.6: the `version_number` changes with the table | The streams of the earlier PMT stay until a PMT of the new program arrives. `flush` does not throw if no such PMT arrives. | Both take the PID of the first entry of each PAT packet | 0 of 1,657 PAT sections |
| 53 | A NAL unit ends at the end of a PES packet with no start code after it, and the next PES packet is absent | No text | The unit stays as it is. A set with a part of its bytes can replace a kept set. | Both pass only a PES packet with a header to the video parser | 0 `INVALID_PES_PACKET` and 1 `PARTIAL_PES_PACKET` in 113 files |
| 54 | A slice is in PES packets A, B, and C. B has no start code, and C is absent. | No text. Rule 21: bytes before the first start code continue the NAL unit in progress. | The demuxer removes the bytes of B, with no report for them. At `flush`, the same bytes stay. | As row 53 | As row 53 |

### Rulings 81 to 85 for gap rows 47 to 54

The maintainer ruled on rows 48, 49, and 52 on 2026-12-17. Those answers are rulings 81 to 83. The lead applied the instruction "If there is a spec compliant option, use that one" to row 51 and to the design of ruling 70. Those two results are rulings 84 and 85.

| Clause of H.222.0 | Text of the standard | Ruling |
|---|---|---|
| 2.4.4.1 | The most recently transmitted version of the PAT applies to the current data | 83 |
| Annex A | The CRC decoder gives zero for a section with no error | 84 |
| 2.4.4.1 | A new version of the PAT becomes valid after all its sections, as the `last_section_number` states | 85 |

The lead presented ruling 84 to the maintainer before the questions, with its cost. A stream with a wrong CRC_32 that both players read gives `PROGRAM_TABLE_MISSING`. The maintainer did not object. Ruling 84 also decides row 51: a section with bytes of two sections has an error. The maintainer has not confirmed ruling 85.

The lead changed the pick for row 52 after a read of clause 2.4.4.1. The first pick was no change.

Four rows have no ruling:

| Row | Result |
|---|---|
| 47 | No change. The row of `SAMPLE_WITHOUT_PARAMETER_SET` in the RFC states "before any SPS and PPS". |
| 50 | No change. The one `PARTIAL_PES_PACKET` follows from rulings 17 and 69. |
| 53 | No change. The NAL unit stays, and the absent PES packet has its report. |
| 54 | A defect of the code against rule 21. The session corrects it: the bytes of B stay in the NAL unit, as at `flush`. |

Ruling 81 gives step B4 a new point: the transmuxer must define its output for a video track with a time that has no sample. Rulings 83 to 85 and row 54 change the code of step B3. Rulings 81 and 82 confirm the code.

The lead sent rulings 81 to 85 and row 54 to the session `transmux-core` on 2026-12-17, and the session started.

The RFC edit for rulings 81 to 85 is the local commit 238f01cb6, on top of 65c8e71e0. The lead pushed it on 2026-12-17 after the word of the maintainer ("Push it"). The edit changes rules 10, 26, 28, and 34. Rule 38 and unresolved question 6 are new.

### Step B3 after rulings 81 to 85

The session pushed commit f9f309646 to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-18. Six commits follow 04c187a54. They have the correction of row 54 and rulings 83 to 85. No pull request is open.

The lead checked the commit on 2026-12-18:

- The lead ran the root `npm test` at f9f309646. The run passed with 460 test files and 7,608 tests.
- The lead read the code change of `createTsDemuxer.ts`, of the readers in `ts/`, and of `createAvcReader.ts`. The code has the behaviour of rulings 83 to 85 and of the correction of row 54.
- The lead found each of the five test names of the session in the test files.
- The lead ran the build over the 113 `.ts` files of Shaka Player. The count of results, of samples, and of each defect equals the count at 04c187a54.
- By the report of the session, both review agents found no defect in f9f309646.

The session measured the CRC_32 check. The lead did not repeat these measures.

| Measure of the session | Value |
|---|---|
| Minified bundle, added bytes | 153 |
| Minified bundle with gzip, added bytes | 63 |
| One check of a PAT section of 16 bytes, Node 24 on an Apple M1 Pro | 103 ns |

The check reads one bit at a time and has no table. A PMT that repeats the last PMT has no check.

### Gap rows 55 to 60

The session reported these rows with the commit. No ruling decides these rows yet. The lead read the code at f9f309646, the clause of each row, and both players.

| Number | Case | Text of the standard | Behaviour of the code now | Both players | Count |
|---|---|---|---|---|---|
| 55 | Ruling 85: a complete version of the PAT has no program | 2.4.4.1: the most recently transmitted version of the PAT applies | The earlier first program and its streams stay | Both take bytes 10 and 11 of each PAT packet as the PMT PID | 0 of 1,657 PAT sections |
| 56 | Ruling 85: the sections of one version state different `last_section_number` values, or a `section_number` is above that value | 2.4.4.6: the field is the number of the last section of the table | The demuxer uses the value of the section that it reads. A section above that value is kept and not read. | Neither reads either field | 0 of 1,657 PAT sections have a value other than 0 |
| 57 | Ruling 85: a section of a version that never became complete stays until `flush` | 2.4.4.6: the `version_number` increments by 1 modulo 32 | The section can complete a later version with the same number | Neither reads the `version_number` | 0 of 1,657 PAT sections |
| 58 | A section has the `version_number` of the version that applies, and other content | 2.4.4.6: a change of the table increments the number | The section replaces the kept section, and the table applies again at once | As row 57 | 0 of 1,657 PAT sections |
| 59 | Ruling 83: the new PMT PID of the same program is the PID of a stream | 2.4.4.1, as row 55 | The PID is the PMT PID. The PES packet in progress of the stream ends, and later packets are read as sections. | hls.js reads the packets as video. Shaka Player reads them as a PMT. | 0 of 1,657 PAT sections |
| 60 | No NAL unit is in progress. A PES payload has bytes of no NAL unit and then a start code at its end. | H.264, Annex B: a NAL unit follows each start code. Rule 21. | The NAL unit at the start of the next payload is absent, with no report | Both keep a state for that start code and read the unit | No count. 0 `INVALID_PES_PACKET` in 113 files. |

### Ruling 86 for gap rows 55 to 60

The lead presented a plan for the six rows on 2026-12-18, and the maintainer approved it ("Send both"). Ruling 86 decides row 55. It follows clause 2.4.4.1 of ITU-T H.222.0, as ruling 83 does.

| Row | Result |
|---|---|
| 55 | Ruling 86 |
| 56 | No change. The standard has a rule for the stream and no rule for a decoder, as in ruling 79. |
| 57 | No change, for the same reason |
| 58 | No change, for the same reason |
| 59 | No change. The code follows the PAT. Rule 38 of the RFC gets one sentence for the case. |
| 60 | A defect of the code against rule 21. The session corrects it: the start code at the end of the payload starts a NAL unit, and the next payload continues that unit. |

Ruling 86 and row 60 change the code of step B3.

The lead sent ruling 86 and row 60 to the session `transmux-core` on 2026-12-18, and the session started.

The RFC edit for ruling 86 and row 59 is the local commit f3ef00796, on top of 238f01cb6. The lead has not pushed it. The edit adds three sentences to rule 38 and changes the row of `PROGRAM_TABLE_MISSING`.

### Step B3 after ruling 86

The session pushed commit e02d6d725 to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-18. Three commits follow f9f309646. Commit 8e1979a96 corrects row 60, and commit 1d8b4a745 has ruling 86. Commit e02d6d725 changes comments only. No pull request is open.

The lead checked the commit on 2026-12-18:

- The lead ran the root `npm test` at e02d6d725. The run passed with 460 test files and 7,610 tests.
- The lead read the code change of `createTsDemuxer.ts` and of `createAvcReader.ts`. The code has the behaviour of ruling 86 and of the correction of row 60.
- The lead found both test names of the session in the test files.
- By the report of the session, both review agents found no defect in e02d6d725.

### Gap row 61

The session reported one row with the commit. The lead read the code at e02d6d725, the clause, and both players.

| Number | Case | Text of the standard | Behaviour of the code now | Both players | Count |
|---|---|---|---|---|---|
| 61 | No NAL unit is in progress. A start code is in two PES payloads, such as the bytes 00 00 at the end of one payload and the byte 01 at the start of the next. | H.222.0, 2.4.3.7: the data bytes of the PES packets are contiguous bytes of the elementary stream. H.264, Annex B: a NAL unit follows each start code. | The NAL unit after the start code is absent, with no report. With a NAL unit in progress, the demuxer reads the same bytes as a start code. | Both keep the count of zero bytes for the next payload and read the unit | No count. 0 `INVALID_PES_PACKET` in 113 files. |

Row 61 is the same defect as row 60, against rule 21. The correction keeps the zero bytes at the end of a payload with no NAL unit, at most 2, for the next payload.

Casey answered "Send the fix" on 2026-12-18. The lead sent the correction to the session of step B3 on the same day. Row 61 gets no ruling and no RFC change, because rule 21 has the case.

### Step B3 after the correction of row 61

The session pushed commit f27b2a348 to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-18. Two commits follow e02d6d725. Commit 127ddab4a corrects row 61 and adds three tests. Commit f27b2a348 changes two comments and adds one test case. No pull request is open.

The lead checked the commit on 2026-12-18:

- The lead ran the root `npm test` at f27b2a348. The run passed with 460 test files and 7,613 tests.
- The lead read the code change of `createAvcReader.ts`. One line of `read` changes, and the code has the behaviour of the correction of row 61.
- The lead found the three test names of the session in the test file.
- By the report of the session, both review agents found no defect in f27b2a348.

### Gap row 62

The session reported one row with the commit. The lead read the code at f27b2a348, the clause, and both players. The lead also ran the probe of the session.

| Number | Case | Text of the standard | Behaviour of the code now | Both players | Count |
|---|---|---|---|---|---|
| 62 | The video reader has bytes that wait for the next payload. Every packet of the next PES packet is scrambled, and the first of them has the `payload_unit_start_indicator`. A PES packet with no scrambling follows. | H.222.0, 2.4.3.3: the field states the scrambling mode of the packet payload. No text for a decoder that cannot read a payload. | The payload of the PES packet with no scrambling continues the bytes that wait. A slice of 24 bytes then has 26 bytes, and the one report is `SCRAMBLED_PACKET`. With `INVALID_PES_PACKET` in place of the scrambled PES packet, the slice has 24 bytes. | Neither reads the `transport_scrambling_control`. Both read a scrambled payload as bytes of the stream. | 0 scrambled packets in 109 files |

The demuxer calls `drop` of the video reader for a PES packet with `INVALID_PES_PACKET` or `PARTIAL_PES_PACKET`. The demuxer calls no `drop` at a scrambled packet, and none at a packet with `CONTINUITY_ERROR`.

### Ruling 87 for gap row 62

The lead asked one question for row 62 on 2026-12-18, and Casey answered "End them". The standard has no rule for a decoder that cannot read a payload. Ruling 87 gives one behaviour to every PES packet that the demuxer cannot read. A scrambled packet with no `payload_unit_start_indicator` calls no `drop`. A packet with `CONTINUITY_ERROR` calls no `drop`, by rule 24.

The lead sent ruling 87 to the session `transmux-core` on the same day, and the session started.

The RFC edit for ruling 87 is the local commit b4e851889, on top of f3ef00796. The lead has not pushed either commit. The edit adds one sentence to rule 33.

### Step B3 after ruling 87

The session pushed commit 7b4717a67 to `worktree/transmux-ts-demuxer-a99f37` on 2026-12-18. Two commits follow f27b2a348. Commit 16a5f057b has ruling 87 and three tests. Commit 7b4717a67 adds two tests and changes no code. No pull request is open.

The lead checked the commit on 2026-12-18:

- The lead ran the root `npm test` at 7b4717a67. The run passed with 460 test files and 7,618 tests.
- The lead read the code change of `createTsDemuxer.ts`. A scrambled packet with the `payload_unit_start_indicator` ends the PES packet in progress and then calls `drop` of the track reader. The code has the behaviour of ruling 87.
- The lead found the five test names of the session in the test file.
- The lead ran the two probes of the session. The slice of row 62 keeps 24 bytes.
- By the report of the session, both review agents found no defect in 7b4717a67.

The session reported no new gap row. Two results follow from ruling 87 and from existing rulings:

- A scrambled packet with the indicator and a wrong `continuity_counter` gets both reports and the `drop` call.
- After a scrambled audio PES packet, a payload that starts inside a frame throws `INVALID_AUDIO_HEADER`. An invalid PES packet in the same place gives the same error, by ruling 19.

## Points of step B2

Step B2 reported nine points for step B3. Each point now has a result.

| Number | Point | Result |
|---|---|---|
| 1 | The readers keep views of the input between calls | Ruling 15 |
| 2 | Invalid input with no code | Rulings 16 and 17. An SPS that the demuxer cannot read counts as no SPS. |
| 3 | A repeated continuity counter on a packet with a payload | Ruling 18 |
| 4 | The PSI reader does not check the CRC_32 and reads one section for each packet | No check, by contract rule 26. One section for each packet stays. |
| 5 | A payload before the first PES packet start | Ruling 17 |
| 6 | Audio that is valid and not supported | Ruling 19. Lost sync throws `INVALID_AUDIO_HEADER`. An ID3 tag between frames belongs to step B5. |
| 7 | H.264: pixel aspect ratio, range of the width and the height, profile list for the chroma format | Ruling 20. `VALUE_OUT_OF_RANGE` for the width and the height. Step B3 checks the profile list against hls.js and FFmpeg. |
| 8 | Contract rule 3: where the demuxer keeps the packets before the PMT | A design choice of step B3 |
| 9 | Contract rule 7 for a difference of exactly 2^32 | The rule now says "more than 2^32" |

## Changes of a recorded RFC commit

| Date | RFC | Old commit | New commit | Steps added |
|---|---|---|---|---|
| 2026-12-16 | 826 | 3b0b21aaf | d6ae9410f | None. No step had started. The commit has rulings 1 to 3. |
| 2026-12-16 | 827 | fdd5e5316 | 919ca034a | None. The maintainer added the `pssh` input of `writeInitSegment` and dash.js as a caller. Step A2 had not started. |
| 2026-12-16 | 827 | 919ca034a | c07c92d1f | None. The commit has rulings 9 to 12. The A1 session has the changes. |
| 2026-12-16 | 826 | d6ae9410f | 084fd5ba4 | None. The commit has rulings 13 and 14. The B1 session has the change of ruling 13. |
| 2026-12-16 | 826 | 084fd5ba4 | 96c870e6e | None. The commit has rulings 15 to 20 and contract rules 22 to 26. Step B1 needs four new constants. Step B3 had not started. |
| 2026-12-16 | 827 | c07c92d1f | bc3613fbf | None. The commit has rulings 21 to 26 and media rules 9 to 11. The A2 session has the changes. |
| 2026-12-16 | 827 | bc3613fbf | dc76369ca | None. The commit has rulings 27 to 30. The code of these rulings is at 1bf2a2822 and came before the RFC text. The lead compared the two. |
| 2026-12-17 | 827 | dc76369ca | 697b1bfba | None. The commit has the results of the trial build and ruling 32 as question 26. No rule of the RFC changes. |
| 2026-12-17 | 826 | 96c870e6e | c149d7b0e | None. The commit has rulings 33 and 34 in contract rules 6 and 23. The brief of step B3 has the same text. |
| 2026-12-17 | 826 | c149d7b0e | 7062da943 | Step B3 is in progress with the same rulings, 36 to 64. Step B1 needs two more constants, for `PARTIAL_PACKET` and `SCRAMBLED_PACKET`. Step B4 has a new point for two tracks of one type. |
| 2026-12-17 | 826 | 7062da943 | 65c8e71e0 | Step B3 is in progress with the same rulings, 65 to 80. The commit adds no defect code and no error code, so step B1 needs no new constant. |
| 2026-12-17 | 826 | 65c8e71e0 | 238f01cb6 | Step B3 is in progress with the same rulings, 81 to 85. Step B4 has a new point for a video track with a time that has no sample. |

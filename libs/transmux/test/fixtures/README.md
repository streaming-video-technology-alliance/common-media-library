# Test fixtures

Each `.mpegts` file is an MPEG-2 TS segment. The extension is not `.ts`, so no tool reads a file as TypeScript.

| File | Source | Content |
|---|---|---|
| `h264-aac.mpegts` | `make.sh` | H.264 High profile with B-frames, AAC-LC at 48 kHz, 2 seconds, two key frames |
| `h264-aac.packets.csv` | `make.sh` | The stream index, the PTS, the DTS, and the flags of each packet of `h264-aac.mpegts`, from `ffprobe` |
| `mp3.mpegts` | `make.sh` | MP3 at 44.1 kHz, mono, 1 second |
| `rollover.mpegts` | `make.sh` | H.264 Main profile and AAC-LC. The timestamps pass 2^33 after 0.5 seconds. |
| `shaka-video.mpegts` | Shaka Player | H.264 Constrained Baseline profile with a pixel aspect ratio of 110:109 |
| `shaka-id3-metadata.mpegts` | Shaka Player | HE-AAC v2 and two ID3 PES packets |
| `shaka-h264-mp3.mpegts` | Shaka Player | H.264 High profile with B-frames and MP3 at 44.1 kHz |

`make.sh` makes its files with `ffmpeg` and `ffprobe` from synthetic video and audio. `NOTICE.md` of the package names the files of Shaka Player.

#!/usr/bin/env bash
# Makes the synthetic fixtures of this folder with ffmpeg and ffprobe.
# The committed files are from ffmpeg 7.1 with libx264 and libmp3lame. Another version can write other bytes.
#
# Usage: bash libs/transmux/test/fixtures/make.sh
set -euo pipefail
cd "$(dirname "$0")"

# H.264 High profile with B-frames and AAC-LC at 48 kHz. Two key frames, 2 seconds.
ffmpeg -hide_banner -loglevel error -y \
	-f lavfi -i "testsrc2=size=160x90:rate=25:duration=2" \
	-f lavfi -i "sine=frequency=440:sample_rate=48000:duration=2" \
	-c:v libx264 -profile:v high -preset veryfast -bf 2 -g 25 -keyint_min 25 -sc_threshold 0 \
	-b:v 60k -pix_fmt yuv420p \
	-c:a aac -b:a 32k -ac 2 \
	-fflags +bitexact -flags:v +bitexact -flags:a +bitexact \
	-f mpegts h264-aac.mpegts

# The PTS and DTS of each packet of the file above, as ffprobe reads them.
ffprobe -v error -show_entries packet=stream_index,pts,dts,flags -of csv=p=0 h264-aac.mpegts > h264-aac.packets.csv

# MP3 at 44.1 kHz, mono, 1 second.
ffmpeg -hide_banner -loglevel error -y \
	-f lavfi -i "sine=frequency=440:sample_rate=44100:duration=1" \
	-c:a libmp3lame -b:a 64k -ac 1 \
	-fflags +bitexact -flags:a +bitexact \
	-f mpegts mp3.mpegts

# H.264 and AAC with a PTS and DTS rollover: the timestamps start 0.5 seconds before 2^33.
ffmpeg -hide_banner -loglevel error -y \
	-f lavfi -i "testsrc2=size=160x90:rate=25:duration=1" \
	-f lavfi -i "sine=frequency=440:sample_rate=48000:duration=1" \
	-c:v libx264 -profile:v main -preset veryfast -bf 2 -g 25 -b:v 60k -pix_fmt yuv420p \
	-c:a aac -b:a 32k -ac 2 \
	-fflags +bitexact -flags:v +bitexact -flags:a +bitexact \
	-muxdelay 0 -output_ts_offset 95443.2 \
	-f mpegts rollover.mpegts

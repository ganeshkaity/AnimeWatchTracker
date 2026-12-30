#!/usr/bin/env python3
"""
Low-RAM YouTube-style WebVTT thumbnail sprite generator using FFmpeg + pure Python stdlib.
Streams one sprite sheet at a time with keyframe-level seeking so memory stays tiny
even on multi-hour 1080p/4K videos.

Emits newline-delimited JSON (NDJSON) events to stdout for real-time progress/ETA UI.
"""

import argparse
from collections import deque
import json
import math
import os
import re
import signal
import subprocess
import sys
import time

CANCELLED = False
SHOWINFO_FRAME_RE = re.compile(r"Parsed_showinfo[^\]]*\]\s*n:\s*(\d+)\b")


def _handle_signal(_signum, _frame):
    global CANCELLED
    CANCELLED = True


signal.signal(signal.SIGTERM, _handle_signal)
signal.signal(signal.SIGINT, _handle_signal)


def emit(payload):
    sys.stdout.write(json.dumps(payload, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def format_vtt_time(seconds):
    if seconds < 0:
        seconds = 0.0
    total_ms = int(round(seconds * 1000))
    ms = total_ms % 1000
    total_s = total_ms // 1000
    s = total_s % 60
    total_m = total_s // 60
    m = total_m % 60
    h = total_m // 60
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


def probe_video(file_path):
    cmd = [
        "ffprobe",
        "-v", "error",
        "-select_streams", "v:0",
        "-show_entries", "format=duration:stream=width,height,duration",
        "-of", "json",
        file_path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.strip() or "ffprobe failed")
    info = json.loads(res.stdout or "{}")
    duration = 0.0
    fmt = info.get("format") or {}
    if fmt.get("duration"):
        try:
            duration = float(fmt["duration"])
        except ValueError:
            pass
    streams = info.get("streams") or []
    width = 1280
    height = 720
    if streams:
        st = streams[0]
        if st.get("width") and st.get("height"):
            width = int(st["width"])
            height = int(st["height"])
        if duration <= 0 and st.get("duration"):
            try:
                duration = float(st["duration"])
            except ValueError:
                pass
    return duration, width, height


def clean_old_outputs(out_dir):
    if not os.path.isdir(out_dir):
        return
    for name in os.listdir(out_dir):
        if name == "thumbnails.vtt" or name == "meta.json" or re.match(r"^sprite_\d{3,5}\.jpg$", name):
            try:
                os.remove(os.path.join(out_dir, name))
            except OSError:
                pass


def main():
    parser = argparse.ArgumentParser(description="Low-RAM WebVTT thumbnail sprite generator")
    parser.add_argument("--input", required=True, help="Path to source video file")
    parser.add_argument("--output-dir", required=True, help="Output directory for sprites and VTT")
    parser.add_argument("--key", required=True, help="Opaque media VTT key")
    parser.add_argument("--interval", type=float, default=10.0, help="Seconds between frames")
    parser.add_argument("--start", type=float, default=0.0, help="Start offset in seconds")
    parser.add_argument("--end", type=float, default=0.0, help="End time in seconds (0 = full duration)")
    parser.add_argument("--width", type=int, default=160, help="Thumbnail tile width in px")
    parser.add_argument("--cols", type=int, default=5, help="Columns per sprite sheet")
    parser.add_argument("--rows", type=int, default=5, help="Rows per sprite sheet")
    parser.add_argument("--quality", type=int, default=6, help="JPEG qscale (2=best, 12=smallest)")
    args = parser.parse_args()

    file_path = args.input
    out_dir = args.output_dir
    interval = max(1.0, min(120.0, float(args.interval)))
    thumb_w = max(80, min(480, int(args.width)))
    cols = max(1, min(12, int(args.cols)))
    rows = max(1, min(12, int(args.rows)))
    quality = max(2, min(15, int(args.quality)))

    if not os.path.isfile(file_path):
        emit({"type": "error", "error": "Source video file not found on disk."})
        return 1

    os.makedirs(out_dir, exist_ok=True)
    t_start = time.time()

    try:
        duration, src_w, src_h = probe_video(file_path)
    except Exception as exc:
        emit({"type": "error", "error": f"Failed to inspect video: {exc}"})
        return 1

    if duration <= 0:
        emit({"type": "error", "error": "Could not determine video duration."})
        return 1

    start_offset = max(0.0, min(duration - 0.5, float(args.start or 0.0)))
    end_offset = float(args.end) if args.end and float(args.end) > start_offset else duration
    end_offset = min(duration, end_offset)
    span = max(0.5, end_offset - start_offset)

    # Preserve aspect ratio (even height for JPEG/FFmpeg friendliness)
    aspect = (src_h / src_w) if src_w > 0 and src_h > 0 else (9.0 / 16.0)
    thumb_h = max(46, int(round(thumb_w * aspect)))
    if thumb_h % 2 == 1:
        thumb_h += 1

    frames_per_sheet = cols * rows
    total_frames = max(1, int(math.ceil(span / interval)))
    total_sheets = int(math.ceil(total_frames / frames_per_sheet))

    clean_old_outputs(out_dir)

    emit({
        "type": "start",
        "key": args.key,
        "duration": round(duration, 2),
        "startOffset": round(start_offset, 2),
        "endOffset": round(end_offset, 2),
        "interval": interval,
        "thumbWidth": thumb_w,
        "thumbHeight": thumb_h,
        "cols": cols,
        "rows": rows,
        "totalFrames": total_frames,
        "totalSheets": total_sheets,
        "sourceResolution": f"{src_w}x{src_h}",
    })

    vtt_lines = ["WEBVTT", ""]
    frames_done = 0
    last_reported_frames = 0
    total_bytes = 0

    for sheet_idx in range(total_sheets):
        if CANCELLED:
            clean_old_outputs(out_dir)
            emit({"type": "cancelled", "key": args.key})
            return 2

        sheet_first_frame = sheet_idx * frames_per_sheet
        frames_in_sheet = min(frames_per_sheet, total_frames - sheet_first_frame)
        sheet_start = start_offset + sheet_first_frame * interval
        # Add small slack so the last frame inside the tile window is never clipped
        sheet_dur = max(interval, frames_in_sheet * interval + min(0.5, interval * 0.1))
        if sheet_start + sheet_dur > duration:
            sheet_dur = max(0.5, duration - sheet_start)

        sprite_name = f"sprite_{sheet_idx:03d}.jpg"
        sprite_path = os.path.join(out_dir, sprite_name)

        vf_filter = (
            f"fps=1/{interval:g},"
            f"scale={thumb_w}:{thumb_h}:force_original_aspect_ratio=decrease,"
            f"pad={thumb_w}:{thumb_h}:(ow-iw)/2:(oh-ih)/2:black,"
            f"showinfo=checksum=0,"
            f"tile={cols}x{rows}"
        )

        # Low-RAM FFmpeg command: single tile sheet per invocation, capped decoder threads.
        # showinfo=checksum=0 logs each extracted frame to stderr before tile buffers it,
        # giving exact live progress updates every 20 generated frames with zero extra RAM.
        cmd = [
            "ffmpeg",
            "-y",
            "-hide_banner",
            "-v", "info",
            "-nostats",
            "-threads", "2",
            "-ss", f"{sheet_start:.3f}",
            "-t", f"{sheet_dur:.3f}",
            "-i", file_path,
            "-an", "-sn", "-dn",
            "-vf", vf_filter,
            "-frames:v", "1",
            "-q:v", str(quality),
            sprite_path,
        ]

        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.PIPE,
            text=True,
            encoding="utf-8",
            errors="replace",
            bufsize=1,
        )

        recent_logs = deque(maxlen=25)
        try:
            if proc.stderr:
                for raw_line in proc.stderr:
                    if CANCELLED:
                        proc.terminate()
                        break
                    m = SHOWINFO_FRAME_RE.search(raw_line)
                    if m:
                        frame_in_sheet = min(frames_in_sheet, int(m.group(1)) + 1)
                        global_frame = min(total_frames, sheet_first_frame + frame_in_sheet)
                        while global_frame >= last_reported_frames + 20 and global_frame > frames_done:
                            last_reported_frames += 20
                            elapsed = max(0.001, time.time() - t_start)
                            pct = min(99, int(round((last_reported_frames / total_frames) * 100)))
                            rate_frames = last_reported_frames / elapsed
                            remaining_frames = max(0, total_frames - last_reported_frames)
                            eta_sec = (remaining_frames / rate_frames) if rate_frames > 0 else 0
                            speed_x = (last_reported_frames * interval) / elapsed
                            emit({
                                "type": "progress",
                                "key": args.key,
                                "sheetIndex": sheet_idx + 1,
                                "totalSheets": total_sheets,
                                "framesDone": last_reported_frames,
                                "totalFrames": total_frames,
                                "percent": pct,
                                "elapsedSec": round(elapsed, 1),
                                "etaSec": round(eta_sec, 1),
                                "speedX": round(speed_x, 1),
                                "totalBytes": total_bytes,
                                "lastSheetBytes": 0,
                            })
                    else:
                        stripped = raw_line.strip()
                        if stripped:
                            recent_logs.append(stripped)
        except Exception:
            pass

        stderr_out = "\n".join(recent_logs)
        proc.wait()

        if CANCELLED:
            clean_old_outputs(out_dir)
            emit({"type": "cancelled", "key": args.key})
            return 2

        if proc.returncode != 0 or not os.path.isfile(sprite_path):
            clean_old_outputs(out_dir)
            err_msg = (stderr_out or "").strip() or f"FFmpeg failed on sheet {sheet_idx + 1}"
            emit({"type": "error", "error": err_msg[:300]})
            return 1

        sheet_bytes = os.path.getsize(sprite_path)
        total_bytes += sheet_bytes

        # Append WebVTT cues for every frame inside this sprite sheet
        for idx_in_sheet in range(frames_in_sheet):
            frame_global = sheet_first_frame + idx_in_sheet
            cue_start = start_offset + frame_global * interval
            cue_end = min(end_offset, cue_start + interval)
            if cue_end <= cue_start:
                cue_end = cue_start + 0.5
            col = idx_in_sheet % cols
            row = idx_in_sheet // cols
            x = col * thumb_w
            y = row * thumb_h
            vtt_lines.append(f"{format_vtt_time(cue_start)} --> {format_vtt_time(cue_end)}")
            vtt_lines.append(f"{sprite_name}#xywh={x},{y},{thumb_w},{thumb_h}")
            vtt_lines.append("")

        frames_done += frames_in_sheet
        elapsed = max(0.001, time.time() - t_start)
        pct = min(99, int(round((frames_done / total_frames) * 100)))
        rate_frames = frames_done / elapsed
        remaining_frames = max(0, total_frames - frames_done)
        eta_sec = (remaining_frames / rate_frames) if rate_frames > 0 else 0
        speed_x = (frames_done * interval) / elapsed

        # Emit at every 20-frame milestone (or on final sheet completion if frames remain)
        if frames_done >= last_reported_frames + 20 or (sheet_idx == total_sheets - 1 and frames_done > last_reported_frames):
            last_reported_frames = frames_done
            emit({
                "type": "progress",
                "key": args.key,
                "sheetIndex": sheet_idx + 1,
                "totalSheets": total_sheets,
                "framesDone": frames_done,
                "totalFrames": total_frames,
                "percent": pct,
                "elapsedSec": round(elapsed, 1),
                "etaSec": round(eta_sec, 1),
                "speedX": round(speed_x, 1),
                "totalBytes": total_bytes,
                "lastSheetBytes": sheet_bytes,
            })

    vtt_path = os.path.join(out_dir, "thumbnails.vtt")
    with open(vtt_path, "w", encoding="utf-8") as f:
        f.write("\n".join(vtt_lines))

    vtt_bytes = os.path.getsize(vtt_path)
    total_bytes += vtt_bytes
    elapsed = round(time.time() - t_start, 2)

    meta = {
        "key": args.key,
        "fileName": os.path.basename(file_path),
        "duration": round(duration, 2),
        "interval": interval,
        "startOffset": round(start_offset, 2),
        "endOffset": round(end_offset, 2),
        "thumbWidth": thumb_w,
        "thumbHeight": thumb_h,
        "cols": cols,
        "rows": rows,
        "quality": quality,
        "totalFrames": frames_done,
        "totalSheets": total_sheets,
        "totalBytes": total_bytes,
        "elapsedSec": elapsed,
        "sourceResolution": f"{src_w}x{src_h}",
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }

    with open(os.path.join(out_dir, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    emit({
        "type": "done",
        "key": args.key,
        "meta": meta,
        "percent": 100,
        "elapsedSec": elapsed,
        "totalBytes": total_bytes,
    })
    return 0


if __name__ == "__main__":
    sys.exit(main())

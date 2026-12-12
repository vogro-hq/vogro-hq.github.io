"""Join the 265 rendered views into a silent forward and reverse loop."""

import shutil
import subprocess
from pathlib import Path

import imageio_ffmpeg
from PIL import Image

paths = [Path(f"frames/{i:04d}.png") for i in range(265)]
for file in paths:
    with Image.open(file) as im:
        assert im.size == (960, 960), file

cmd = [
    imageio_ffmpeg.get_ffmpeg_exe(),
    "-y",
    "-loglevel",
    "error",
    "-f",
    "image2pipe",
    "-vcodec",
    "png",
    "-r",
    "24",
    "-i",
    "-",
    "-an",
    "-pix_fmt",
    "yuv420p",
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-crf",
    "23",
    "-threads",
    "5",
    "-g",
    "24",
    "-movflags",
    "+faststart",
    "-metadata",
    "title=VoGro Labs — KRAS G12C, run 1",
    "-metadata",
    "comment=Aligned, interpolated playback of 12 snapshots from T. Pantsar, doi:10.5281/zenodo.3711537, CC BY 4.0. The second half runs in reverse.",
    "kras-run-1.mp4",
]
with subprocess.Popen(cmd, stdin=subprocess.PIPE) as process:
    for file in paths + paths[-2:0:-1]:
        process.stdin.write(file.read_bytes())
    process.stdin.close()
    if process.wait():
        raise RuntimeError("Encoding failed")
shutil.copyfile(paths[0], "kras-run-1.png")
print("MP4 bytes", Path("kras-run-1.mp4").stat().st_size)

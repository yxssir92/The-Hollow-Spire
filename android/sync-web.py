"""Build public/ and sync web assets + crisp Android launcher icons into android/."""
from pathlib import Path
import shutil
import struct
import subprocess
import sys
import zlib

ANDROID_DIR = Path(__file__).resolve().parent
ROOT = ANDROID_DIR.parent
PUBLIC = ROOT / 'public'
WEB_DEST = ANDROID_DIR / 'app' / 'src' / 'main' / 'assets' / 'web'
RES_DIR = ANDROID_DIR / 'app' / 'src' / 'main' / 'res'
ICON_SRC = ROOT / 'hood.png'
PLAY_ICON_DEST = ANDROID_DIR / 'play-store-icon-512.png'

MIPMAP_SIZES = {
    'mipmap-mdpi': 48,
    'mipmap-hdpi': 72,
    'mipmap-xhdpi': 96,
    'mipmap-xxhdpi': 144,
    'mipmap-xxxhdpi': 192,
}


def read_rgb_png(path: Path):
    data = path.read_bytes()
    if data[:8] != b'\x89PNG\r\n\x1a\n':
        raise ValueError(f'{path} is not a PNG file')
    pos = 8
    width = height = 0
    idat = bytearray()
    while pos < len(data):
        length = struct.unpack('>I', data[pos:pos + 4])[0]
        kind = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if kind == b'IHDR':
            width, height, depth, color_type, _, _, _ = struct.unpack('>IIBBBBB', chunk)
            if depth != 8 or color_type != 2:
                raise ValueError('Expected 8-bit RGB PNG for hood.png')
        elif kind == b'IDAT':
            idat.extend(chunk)
        elif kind == b'IEND':
            break
    raw = zlib.decompress(bytes(idat))
    stride = width * 3
    pixels = bytearray(width * height * 3)
    prev = bytearray(stride)
    idx = 0
    for y in range(height):
        ftype = raw[idx]
        idx += 1
        row = bytearray(raw[idx:idx + stride])
        idx += stride
        if ftype == 1:
            for i in range(3, stride):
                row[i] = (row[i] + row[i - 3]) & 0xFF
        elif ftype == 2:
            for i in range(stride):
                row[i] = (row[i] + prev[i]) & 0xFF
        elif ftype == 3:
            for i in range(stride):
                left = row[i - 3] if i >= 3 else 0
                row[i] = (row[i] + ((left + prev[i]) >> 1)) & 0xFF
        elif ftype == 4:
            for i in range(stride):
                a = row[i - 3] if i >= 3 else 0
                b = prev[i]
                c = prev[i - 3] if i >= 3 else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 0xFF
        elif ftype != 0:
            raise ValueError(f'Unsupported PNG filter {ftype}')
        pixels[y * stride:(y + 1) * stride] = row
        prev = row
    return width, height, pixels


def write_rgb_png(path: Path, width: int, height: int, rows: list[bytes]):
    def chunk(kind: bytes, payload: bytes) -> bytes:
        return struct.pack('>I', len(payload)) + kind + payload + struct.pack('>I', zlib.crc32(kind + payload) & 0xFFFFFFFF)

    ihdr = struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)
    raw = b''.join(b'\x00' + row for row in rows)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b'')
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png)


def render_icon(src_w: int, src_h: int, pixels: bytearray, size: int, dest: Path):
    inner = max(1, int(round(size * 0.96)))
    pad = (size - inner) // 2
    bg = bytes((16, 16, 15))
    blank_row = bg * size
    rows: list[bytes] = []
    for y in range(size):
        if y < pad or y >= pad + inner:
            rows.append(blank_row)
            continue
        sy = min(src_h - 1, (y - pad) * src_h // inner)
        row = bytearray(blank_row)
        for x in range(inner):
            sx = min(src_w - 1, x * src_w // inner)
            si = (sy * src_w + sx) * 3
            di = (pad + x) * 3
            row[di:di + 3] = pixels[si:si + 3]
        rows.append(bytes(row))
    write_rgb_png(dest, size, size, rows)


def build_icons():
    src_w, src_h, pixels = read_rgb_png(ICON_SRC)
    for folder, size in MIPMAP_SIZES.items():
        render_icon(src_w, src_h, pixels, size, RES_DIR / folder / 'ic_launcher.png')
    render_icon(src_w, src_h, pixels, 512, PLAY_ICON_DEST)


def main():
    subprocess.run([sys.executable, str(ROOT / 'build-public.py')], check=True)
    if WEB_DEST.exists():
        shutil.rmtree(WEB_DEST)
    shutil.copytree(PUBLIC, WEB_DEST)
    build_icons()
    print(f'Synced {len(list(WEB_DEST.iterdir()))} files to {WEB_DEST.relative_to(ROOT)}')
    print(f'Generated {len(MIPMAP_SIZES)} mipmap icons + {PLAY_ICON_DEST.relative_to(ROOT)} (512x512 RGB)')


if __name__ == '__main__':
    main()

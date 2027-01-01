"""Copy only the public game's explicit asset list; never serve the repository."""
from pathlib import Path
from hashlib import sha256
import re
ROOT = Path(__file__).resolve().parent
DEST = ROOT / 'public'
ASSETS = ('index.html', 'manifest.webmanifest', 'sw.js', 'style.css', 'game.js', 'game-core.mjs', 'geometry.mjs', 'renderer.mjs', 'boy.mjs', 'arrival.mjs', 'outdoor.mjs', 'audio.mjs', 'hood.png', 'og-preview.png', 'privacy.html', 'support.html', 'app-ads.txt')
PASSTHROUGH = ('hood.png', 'og-preview.png', 'privacy.html', 'support.html', 'app-ads.txt')
VERSIONED = ('style.css', 'game.js', 'game-core.mjs', 'geometry.mjs', 'renderer.mjs', 'boy.mjs', 'arrival.mjs', 'outdoor.mjs', 'audio.mjs', 'hood.png')
if DEST.is_symlink():
    raise RuntimeError('Public output must not be a symlink')
DEST.mkdir(exist_ok=True)
unexpected = [p.name for p in DEST.iterdir() if p.name not in ASSETS]
if unexpected:
    raise RuntimeError('Unexpected files in public output: ' + ', '.join(unexpected))
version = sha256(b''.join((ROOT / name).read_bytes() for name in ASSETS)).hexdigest()[:12]
for filename in ASSETS:
    source = ROOT / filename
    target = DEST / filename
    if source.is_symlink() or target.is_symlink():
        raise RuntimeError('Game assets must be ordinary files')
    if filename in PASSTHROUGH:
        target.write_bytes(source.read_bytes())
        continue
    text = source.read_text().replace('__VERSION__', version)
    # Version the whole module graph together so a phone cannot combine a new
    # renderer with a still-cached simulation from the previous build.
    for asset in VERSIONED:
        text = re.sub(r'([\'\"])((?:\./)?' + re.escape(asset) + r')\1',
                      lambda match: match[1] + match[2] + '?v=' + version + match[1], text)
    target.write_text(text)
print('Public game files: ' + ', '.join(ASSETS))

"""Build the static project using only checked-in slices and a locked font."""
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
out = root / "dist"
if out.exists():
    shutil.rmtree(out)
shutil.copytree(root / "src", out)
shutil.copytree(root / "data", out / "data")
font = root / "node_modules/@fontsource-variable/dm-sans"
shutil.copy(font / "files/dm-sans-latin-wght-normal.woff2", out / "type.woff2")
shutil.copy(font / "LICENSE", out / "font-license.txt")
print("Built", len(list(out.rglob("*.*"))), "local files")

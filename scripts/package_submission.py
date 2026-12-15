"""Build the ICT archives from reviewed Git objects, never the working directory."""
import hashlib
import io
import subprocess
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist"
MEDIA = {
    "competition/StoryGuard-demo.mp4", "competition/StoryGuard-demo.srt",
    "competition/StoryGuard-design.docx", "competition/StoryGuard-design.pdf"
}
REQUIRED = {"start-demo.cmd", "server.js", "app.js", "scripts/demo.js", "package-lock.json",
            "StoryGuard.html", "reader-tools.js", "offline-answer.js", "scripts/build-portable.js",
            "agentarts/storyguard.yml", "agentarts/acceptance.html", "agentarts/storyguard-reader.zip",
            "agentarts/prepare.py", "agentarts/verify.py", "competition/evaluation.json",
            "competition/提交前核对.md", "competition/云端实机验收.md",
            "competition/live-unread.png", "competition/live-answered.png",
            "competition/live-answered-proof.png", "competition/live-rewind.png",
            "storyguard/backend/main.py", "示例小说.txt"}
ALLOWED = {".js", ".html", ".md", ".json", ".css", ".txt", ".svg", ".yml", ".py"}


def include(name):
    p = PurePosixPath(name)
    if p.is_absolute() or ".." in p.parts or "\\" in name or ":" in name:
        raise ValueError("invalid path")
    if name in MEDIA | REQUIRED | {".gitignore", ".env.example"}:
        return True
    if name in {"测试资料/2026-12-14/evidence.png", "测试资料/2026-12-14/mobile.png", "测试资料/2026-12-15/portable.png"}:
        return True
    if any(v.startswith(".") or v in ("node_modules", "__pycache__") for v in p.parts):
        return False
    if len(p.parts) > 1 and p.parts[0] not in {"agentarts", "competition", "scripts", "storyguard", "test"}:
        return False
    return p.suffix in ALLOWED


def build():
    archive = subprocess.check_output(["git", "archive", "--format=zip", "HEAD"], cwd=ROOT)
    with ZipFile(io.BytesIO(archive)) as git:
        files = {name: git.read(name) for name in git.namelist() if not name.endswith("/") and include(name)}
    missing = (MEDIA | REQUIRED) - files.keys()
    if missing:
        raise ValueError(f"Missing tracked deliverables: {missing}")
    OUTPUT.mkdir(exist_ok=True)
    digests = []
    for filename, excluded in [("StoryGuard-source.zip", MEDIA), ("StoryGuard-ICT2.zip", set()),
                               ("StoryGuard-Portable.zip", files.keys() - {"StoryGuard.html"})]:
        path = OUTPUT / filename
        with ZipFile(path, "w") as z:
            for name in sorted(files.keys() - excluded):
                data = files[name]
                if name.endswith(".cmd"):
                    data = data.replace(b"\r\n", b"\n").replace(b"\n", b"\r\n")
                prefix = "" if filename == "StoryGuard-Portable.zip" else "StoryGuard/"
                record = ZipInfo(prefix + name, (2026, 12, 15, 0, 0, 0))
                record.create_system = 3
                record.external_attr = 0o100644 << 16
                z.writestr(record, data, compress_type=ZIP_DEFLATED)
        with ZipFile(path) as z:
            if z.testzip() is not None or len(z.namelist()) != len(files) - len(excluded):
                raise ValueError("invalid ZIP")
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        digests.append(f"{digest}  {filename}\n")
        print(filename, path.stat().st_size, digest)
    (OUTPUT / "SHA256SUMS").write_bytes("".join(digests).encode("ascii"))


if __name__ == "__main__":
    build()

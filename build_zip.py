"""
发布包构建。

0.3.0 起源码在 src/、产物在仓库根（index.js、index.css），发布包只装产物。
这里多做两件以前没有的事：
1. 打包前先跑一次 `node scripts/build.mjs --check`，确认产物就是当前源码的构建结果，
   避免把忘了重新构建的旧产物发出去。
2. 检查清单声明的文件都真实存在，缺任何一个直接失败，不生成半成品 zip。

产物必须可复现：固定时间戳、固定权限位、固定条目顺序，同样的源码打两次
sha256 必须一致（发布流程里会拿下载回来的包再比一次）。

用法：
    python build_zip.py                 # 构建并写 dist/package.zip
    python build_zip.py --out other.zip # 指定输出路径
    python build_zip.py --skip-check    # 跳过构建一致性检查（不建议）
"""
import hashlib
import json
import os
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")
OUT = os.path.join(DIST, "package.zip")
FIXED_DATE_TIME = (1980, 1, 1, 0, 0, 0)

# 条目顺序固定，保证同样的源码打出同样的字节。
ITEMS = [
    "plugin.json",
    "index.js",
    "index.css",
    "icon.png",
    "README.md",
    "LICENSE",
    "i18n/zh_CN.json",
    "i18n/en_US.json",
]


def check_build() -> bool:
    node = os.environ.get("DSH_NODE") or "node"
    try:
        result = subprocess.run(
            [node, os.path.join(ROOT, "scripts", "build.mjs"), "--check"],
            cwd=ROOT, capture_output=True, text=True,
        )
    except FileNotFoundError:
        print("找不到 node，无法校验构建产物；用 --skip-check 可以跳过。", file=sys.stderr)
        return False
    if result.returncode != 0:
        print(result.stdout.strip() or result.stderr.strip(), file=sys.stderr)
        return False
    return True


def collect() -> list:
    entries = []
    for name in ITEMS:
        path = os.path.join(ROOT, name.replace("/", os.sep))
        if not os.path.isfile(path):
            raise SystemExit("缺少发布文件：" + name)
        entries.append((name, path))
    return entries


def build(out_path: str) -> str:
    entries = collect()
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for name, path in entries:
            info = zipfile.ZipInfo(name.replace(os.sep, "/"), date_time=FIXED_DATE_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3
            info.external_attr = (0o100644 & 0xFFFF) << 16
            with open(path, "rb") as handle:
                zf.writestr(info, handle.read())
    with open(out_path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def main() -> None:
    out_path = OUT
    skip_check = False
    args = sys.argv[1:]
    for index, arg in enumerate(args):
        if arg == "--out" and index + 1 < len(args):
            out_path = os.path.abspath(args[index + 1])
        elif arg == "--skip-check":
            skip_check = True

    if not skip_check and not check_build():
        print("构建产物与源码不一致，先运行 node scripts/build.mjs。", file=sys.stderr)
        raise SystemExit(1)

    manifest = json.load(open(os.path.join(ROOT, "plugin.json"), encoding="utf-8"))
    sha = build(out_path)
    size = os.path.getsize(out_path)
    print("package " + manifest.get("version", "?") + " -> " + out_path)
    print("  size   " + str(size) + " B")
    print("  sha256 " + sha)
    print("  items  " + ", ".join(ITEMS))


if __name__ == "__main__":
    main()

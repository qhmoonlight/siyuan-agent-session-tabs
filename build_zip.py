"""打包 siyuan-agent-session-tabs 的 package.zip。

与 0.2.1 的区别：条目路径强制正斜杠、时间戳固定，同样的输入必然得到同样的
sha256，方便发布后回下载比对。只用标准库，不引入依赖。

用法：
    python build_zip.py            # 产物写到 ../dist/package.zip
    python build_zip.py --out X    # 指定输出
"""
from __future__ import annotations

import argparse
import hashlib
import os
import zipfile

# 集市规则：包根必须有 README.md、plugin.json、index.js；
# 清单里声明的 icon 必须在包里；i18n 目录随包带上。
FILES = [
    "plugin.json",
    "index.js",
    "index.css",
    "icon.png",
    "README.md",
    "LICENSE",
    "i18n/zh_CN.json",
    "i18n/en_US.json",
]

# 固定时间戳（1980-01-01 00:00:00，zip 格式的下限），保证可复现。
FIXED_DATE_TIME = (1980, 1, 1, 0, 0, 0)

ROOT = os.path.dirname(os.path.abspath(__file__))


def build(out_path: str) -> str:
    missing = [name for name in FILES if not os.path.isfile(os.path.join(ROOT, name))]
    if missing:
        raise SystemExit("缺少文件，无法打包：" + ", ".join(missing))

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for name in FILES:
            info = zipfile.ZipInfo(name.replace(os.sep, "/"), date_time=FIXED_DATE_TIME)
            info.compress_type = zipfile.ZIP_DEFLATED
            # 0644：普通文件，避免出现符号链接等非常规条目
            info.external_attr = (0o100644 & 0xFFFF) << 16
            info.create_system = 3
            with open(os.path.join(ROOT, name), "rb") as handle:
                archive.writestr(info, handle.read())

    with open(out_path, "rb") as handle:
        digest = hashlib.sha256(handle.read()).hexdigest()
    size = os.path.getsize(out_path)
    print("Package:", out_path)
    print("Entries :", len(FILES))
    print("Bytes   :", size)
    print("SHA256  :", digest)
    return digest


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=os.path.join(ROOT, "..", "dist", "package.zip"))
    args = parser.parse_args()
    build(os.path.abspath(args.out))


if __name__ == "__main__":
    main()

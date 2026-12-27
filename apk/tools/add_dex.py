# -*- coding: utf-8 -*-
"""把 classes.dex 以 STORED 方式写入 APK 根目录（aapt2 链接产物不带 dex）。

用法：python add_dex.py <in.apk> <classes.dex> <out.apk>
"""
import shutil
import sys
import zipfile


def main():
    src, dex, dst = sys.argv[1], sys.argv[2], sys.argv[3]
    shutil.copyfile(src, dst)
    with zipfile.ZipFile(dst, 'a', compression=zipfile.ZIP_STORED, allowZip64=True) as z:
        z.write(dex, 'classes.dex')
    with zipfile.ZipFile(dst) as z:
        names = z.namelist()
    assert 'classes.dex' in names, 'classes.dex 未写入'
    print('  classes.dex ->', round(len(open(dex, 'rb').read()) / 1024), 'KB',
          '| 条目数', len(names))


if __name__ == '__main__':
    main()

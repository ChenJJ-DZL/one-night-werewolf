# -*- coding: utf-8 -*-
"""按构建参数生成带版本号的 AndroidManifest（aapt2 的 --version-code 在本机不生效，直接改文本）。"""
import re
import sys

src, dst, code, name = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
xml = open(src, encoding='utf-8').read()
xml = re.sub(r'android:versionCode="[^"]*"', 'android:versionCode="%s"' % code, xml, count=1)
xml = re.sub(r'android:versionName="[^"]*"', 'android:versionName="%s"' % name, xml, count=1)
open(dst, 'w', encoding='utf-8').write(xml)
print('  manifest -> versionCode=%s versionName=%s' % (code, name))

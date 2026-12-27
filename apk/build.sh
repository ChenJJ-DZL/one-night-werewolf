#!/usr/bin/env bash
# 一夜狼 · 月蚀议会 —— APK 构建脚本（不依赖 Gradle）
# 作者：拜甘教 · 大长老（Baigan Dazhanglao）
set -euo pipefail

ROOT="C:/Users/chenj/WorkBuddy/小程序-游戏"
APK="$ROOT/apk"
BT="$ROOT/.build-tools/sdk/build-tools/34.0.0"
ANDROID_JAR="$ROOT/.build-tools/sdk/platforms/android-34/android.jar"
JAVA="$ROOT/.build-tools/jdk-17.0.21.1+2/bin/java.exe"
JAVAC="$ROOT/.build-tools/jdk-17.0.21.1+2/bin/javac.exe"
AAPT2="$BT/aapt2.exe"
ZIPALIGN="$BT/zipalign.exe"

VER_CODE="${VER_CODE:-1}"
VER_NAME="${VER_NAME:-1.0.0}"
OUT_NAME="one-night-werewolf-${VER_NAME}.apk"

cd "$APK"
[ -f keystore/keystore.env ] && . ./keystore/keystore.env
rm -rf build dist
mkdir -p build dist

echo "[1/7] 编译资源"
"$AAPT2" compile --dir res -o build/res.zip

echo "[2/7] 链接 APK（含 assets）"
python tools/gen_manifest.py AndroidManifest.xml build/AndroidManifest.xml "$VER_CODE" "$VER_NAME"
"$AAPT2" link \
  -o build/base.apk \
  -I "$ANDROID_JAR" \
  --manifest build/AndroidManifest.xml \
  -A assets \
  --java build/gen \
  --min-sdk-version 24 \
  --target-sdk-version 34 \
  --version-code "$VER_CODE" \
  --version-name "$VER_NAME" \
  build/res.zip

echo "[3/7] 编译 Java"
"$JAVAC" --release 11 -encoding UTF-8 -nowarn -classpath "$ANDROID_JAR" -d build/classes \
  build/gen/com/baiganjiao/onuw/R.java \
  java/com/baiganjiao/onuw/MainActivity.java

echo "[4/7] dex"
mkdir -p build/dex
"$JAVA" -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 \
  --release --min-api 24 --lib "$ANDROID_JAR" \
  --output build/dex \
  build/classes/com/baiganjiao/onuw/*.class

echo "[5/7] 写入 classes.dex"
python "$APK/tools/add_dex.py" build/base.apk build/dex/classes.dex build/unsigned.apk

echo "[6/7] 对齐"
"$ZIPALIGN" -f -p 4 build/unsigned.apk build/aligned.apk

echo "[7/7] 签名（v1+v2+v3）"
"$JAVA" -jar "$BT/lib/apksigner.jar" sign \
  --ks keystore/onuw-release.jks \
  --ks-key-alias onuw \
  --ks-pass "pass:$KS_PASS" \
  --key-pass "pass:$KS_PASS" \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --min-sdk-version 24 \
  --out "dist/$OUT_NAME" \
  build/aligned.apk

echo
echo "== 校验 =="
"$JAVA" -jar "$BT/lib/apksigner.jar" verify --verbose --print-certs "dist/$OUT_NAME" | head -30
echo
ls -la "dist/$OUT_NAME"

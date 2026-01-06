#!/usr/bin/env node
/**
 * PWA アイコン生成スクリプト
 *
 * 使用方法:
 *   npm install sharp
 *   node scripts/generate-icons.js
 *
 * または手動でアイコンを作成する場合:
 *   public/icons/ に以下のサイズのPNGを配置:
 *   - icon-72x72.png
 *   - icon-96x96.png
 *   - icon-128x128.png
 *   - icon-144x144.png
 *   - icon-152x152.png
 *   - icon-192x192.png
 *   - icon-384x384.png
 *   - icon-512x512.png
 *   - icon-maskable-192x192.png
 *   - icon-maskable-512x512.png
 */

const fs = require('fs');
const path = require('path');

// アイコンサイズ
const SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const MASKABLE_SIZES = [192, 512];

// テーマカラー
const TERRACOTTA = '#c4785c';
const CREAM = '#faf8f5';

// SVGアイコンテンプレート（シンプルな「3」デザイン）
function createSvg(size, isMaskable = false) {
  const padding = isMaskable ? size * 0.1 : 0;
  const innerSize = size - padding * 2;
  const fontSize = innerSize * 0.6;
  const cx = size / 2;
  const cy = size / 2;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${size}" height="${size}" fill="${CREAM}"/>
  <circle cx="${cx}" cy="${cy}" r="${innerSize * 0.4}" fill="${TERRACOTTA}"/>
  <text x="${cx}" y="${cy + fontSize * 0.35}"
        font-family="sans-serif"
        font-size="${fontSize}"
        font-weight="bold"
        fill="${CREAM}"
        text-anchor="middle">3</text>
</svg>`;
}

async function generateIcons() {
  const iconsDir = path.join(__dirname, '..', 'public', 'icons');

  // ディレクトリが存在しない場合は作成
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }

  // sharpがインストールされているか確認
  let sharp;
  try {
    sharp = require('sharp');
  } catch {
    console.log('sharp がインストールされていません。');
    console.log('SVG ファイルを生成します。PNG に変換するには:');
    console.log('  npm install sharp');
    console.log('  node scripts/generate-icons.js');
    console.log('');

    // SVGファイルを生成
    for (const size of SIZES) {
      const svg = createSvg(size);
      const filename = `icon-${size}x${size}.svg`;
      fs.writeFileSync(path.join(iconsDir, filename), svg);
      console.log(`Created: ${filename}`);
    }

    for (const size of MASKABLE_SIZES) {
      const svg = createSvg(size, true);
      const filename = `icon-maskable-${size}x${size}.svg`;
      fs.writeFileSync(path.join(iconsDir, filename), svg);
      console.log(`Created: ${filename}`);
    }

    console.log('');
    console.log('SVG ファイルが生成されました。');
    console.log('PNG に変換するには sharp をインストールして再実行してください。');
    return;
  }

  // PNG生成
  console.log('PNG アイコンを生成中...');

  for (const size of SIZES) {
    const svg = createSvg(size);
    const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
    const filename = `icon-${size}x${size}.png`;
    fs.writeFileSync(path.join(iconsDir, filename), pngBuffer);
    console.log(`Created: ${filename}`);
  }

  for (const size of MASKABLE_SIZES) {
    const svg = createSvg(size, true);
    const pngBuffer = await sharp(Buffer.from(svg)).png().toBuffer();
    const filename = `icon-maskable-${size}x${size}.png`;
    fs.writeFileSync(path.join(iconsDir, filename), pngBuffer);
    console.log(`Created: ${filename}`);
  }

  console.log('');
  console.log('PNG アイコンの生成が完了しました。');
}

generateIcons().catch(console.error);

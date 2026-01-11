#!/usr/bin/env node
/**
 * PWA アイコン生成スクリプト
 *
 * 使用方法:
 *   node scripts/generate-icons.js
 *
 * mitsdake.png を元に各サイズのアイコンを生成します
 */

const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

// アイコンサイズ
const SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const MASKABLE_SIZES = [192, 512];

// テーマカラー
const CREAM = '#faf8f5';

async function generateIcons() {
  const iconsDir = path.join(__dirname, '..', 'public', 'icons');
  const sourceIcon = path.join(iconsDir, 'mitsdake.png');

  // ソースアイコンが存在するか確認
  if (!fs.existsSync(sourceIcon)) {
    console.error('エラー: mitsdake.png が見つかりません');
    console.error('パス:', sourceIcon);
    process.exit(1);
  }

  console.log('mitsdake.png を元にアイコンを生成中...\n');

  // 通常アイコン生成
  for (const size of SIZES) {
    const filename = `icon-${size}x${size}.png`;
    await sharp(sourceIcon)
      .resize(size, size, {
        fit: 'contain',
        background: CREAM
      })
      .png()
      .toFile(path.join(iconsDir, filename));
    console.log(`Created: ${filename}`);
  }

  // Maskable アイコン生成（パディングを追加）
  for (const size of MASKABLE_SIZES) {
    const filename = `icon-maskable-${size}x${size}.png`;
    // Maskable アイコンは 10% のパディングを追加
    const innerSize = Math.round(size * 0.8);
    const resizedBuffer = await sharp(sourceIcon)
      .resize(innerSize, innerSize, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      })
      .png()
      .toBuffer();

    await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: CREAM
      }
    })
      .composite([{
        input: resizedBuffer,
        gravity: 'center'
      }])
      .png()
      .toFile(path.join(iconsDir, filename));

    console.log(`Created: ${filename}`);
  }

  // favicon用 (16x16, 32x32)
  for (const size of [16, 32]) {
    const filename = `favicon-${size}x${size}.png`;
    await sharp(sourceIcon)
      .resize(size, size, {
        fit: 'contain',
        background: CREAM
      })
      .png()
      .toFile(path.join(iconsDir, filename));
    console.log(`Created: ${filename}`);
  }

  // favicon.ico用の32x32をpublic直下にコピー
  const faviconSource = path.join(iconsDir, 'favicon-32x32.png');
  const faviconDest = path.join(__dirname, '..', 'public', 'favicon.ico');
  fs.copyFileSync(faviconSource, faviconDest);
  console.log('Created: public/favicon.ico');

  // app/favicon.ico用にもコピー（Next.js App Router用）
  const appFaviconDest = path.join(__dirname, '..', 'app', 'favicon.ico');
  fs.copyFileSync(faviconSource, appFaviconDest);
  console.log('Created: app/favicon.ico');

  console.log('\nアイコンの生成が完了しました。');
}

generateIcons().catch(console.error);

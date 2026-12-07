// Run from Frontend: node scripts/generate-patient-pwa-icons.mjs
// sharp is already installed by Next.js; no additional package is required.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const directory = 'public/patient-pwa/v1';
await mkdir(directory, { recursive: true });
for (const [name, size, markSize] of [
  ['icon-192.png', 192, 148],
  ['icon-512.png', 512, 396],
  // Entire mark fits within the central maskable safe circle (80% diameter).
  ['maskable-512.png', 512, 280],
  ['apple-touch-icon.png', 180, 138],
]) {
  const logo = await sharp('public/logo.png')
    .resize(markSize, markSize, { fit: 'contain', background: '#ffffff' })
    .png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 3, background: '#ffffff' } })
    .composite([{ input: logo, gravity: 'centre' }]).png().toFile(`${directory}/${name}`);
}

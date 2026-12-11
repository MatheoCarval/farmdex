import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { create } from 'tar';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { extractImages, imageIdOf } from './images.ts';

describe('imageIdOf', () => {
  it('reads the id before the size suffix', () => {
    expect(imageIdOf('data/img/monster/2x/427-128.png')).toBe(427);
    expect(imageIdOf('data/img/item/1x/16826-64.png')).toBe(16826);
    expect(imageIdOf('427-128.png')).toBe(427);
  });

  it('ignores other entries', () => {
    expect(imageIdOf('data/img/monster/2x/')).toBeNull();
    expect(imageIdOf('data/img/monster/2x/427.png')).toBeNull();
    expect(imageIdOf('data/img/monster/2x/427-128.jpg')).toBeNull();
    expect(imageIdOf('data/img/monster/2x/a427-128.png')).toBeNull();
  });
});

describe('extractImages', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'farmdex-img-test-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Builds a dofusdude-like archive with one 256×200 PNG per id. */
  async function archiveOf(ids: number[]): Promise<string> {
    const src = path.join(dir, 'src');
    const imgDir = path.join(src, 'data', 'img', 'monster', '2x');
    await mkdir(imgDir, { recursive: true });
    for (const id of ids) {
      const png = await sharp({
        create: {
          width: 256,
          height: 200,
          channels: 4,
          background: { r: id, g: 80, b: 40, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      await writeFile(path.join(imgDir, `${id}-128.png`), png);
    }
    const file = path.join(dir, 'images.tar.gz');
    await create({ gzip: true, file, cwd: src }, ['data']);
    return file;
  }

  it('converts the wanted images to WebP within the size and reports missing ones', async () => {
    const archive = await archiveOf([1, 2, 3]);
    const out = path.join(dir, 'out');

    const summary = await extractImages(archive, new Set([1, 3, 99]), out, 128);

    expect(summary.size).toBe(128);
    expect(summary.count).toBe(2);
    expect(summary.missing).toEqual([99]);
    expect(summary.bytes).toBeGreaterThan(0);
    expect((await readdir(out)).sort()).toEqual(['1.webp', '3.webp']);

    const meta = await sharp(await readFile(path.join(out, '1.webp'))).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.width).toBe(128);
    expect(meta.height).toBe(100);
  });

  it('keeps images already converted', async () => {
    const archive = await archiveOf([1, 2]);
    const out = path.join(dir, 'out');
    await mkdir(out, { recursive: true });
    await writeFile(path.join(out, '1.webp'), 'existing');

    const summary = await extractImages(archive, new Set([1, 2]), out, 128);

    expect(summary.count).toBe(2);
    expect(existsSync(path.join(out, '2.webp'))).toBe(true);
    expect(await readdir(out)).toHaveLength(2);
    expect(summary.bytes).toBeGreaterThan('existing'.length);
    // The existing file was not overwritten.
    expect((await sharp(await readFile(path.join(out, '2.webp'))).metadata()).format).toBe('webp');
    expect(await readFile(path.join(out, '1.webp'), 'utf8')).toBe('existing');
  });
});

/** Auto-generated shape from tools/append-metadata-artists.mjs — loaders stay lazy. */
import type { MetadataBatchPayload } from './types';

export const METADATA_BUNDLED_VERSION = 'mb-5200-v2';
export const METADATA_BUNDLED_TOTAL_HINT = 5200;

const CHUNK_LOADERS: Array<() => MetadataBatchPayload> = [
  () => require('../../assets/metadata/chunk-01.json'),
  () => require('../../assets/metadata/chunk-02.json'),
  () => require('../../assets/metadata/chunk-03.json'),
];

const chunkCache: Array<MetadataBatchPayload | undefined> = [];

export function getBundledMetadataChunkCount(): number {
  return CHUNK_LOADERS.length;
}

/** One chunk file per call. Parsing all chunks at once blocks the JS thread. */
export function getBundledMetadataChunk(index: number): MetadataBatchPayload | null {
  if (index < 0 || index >= CHUNK_LOADERS.length) return null;
  let chunk = chunkCache[index];
  if (!chunk) {
    chunk = CHUNK_LOADERS[index]();
    chunkCache[index] = chunk;
  }
  return chunk;
}

export function getBundledMetadataChunks(): MetadataBatchPayload[] {
  const out: MetadataBatchPayload[] = [];
  for (let i = 0; i < CHUNK_LOADERS.length; i++) {
    const chunk = getBundledMetadataChunk(i);
    if (chunk) out.push(chunk);
  }
  return out;
}

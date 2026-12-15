import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const [, , signer, apk] = process.argv;
const resources = execFileSync(join(dirname(signer), 'aapt2.exe'), ['dump', 'resources', apk], {
  encoding: 'utf8',
  maxBuffer: 32 * 1024 * 1024,
});
// Missing small icon crashes Android on the first notification, before JS can catch it.
const icons = new Set(Array.from(resources.matchAll(/resource 0x[\da-f]+ drawable\/(\w+)/gi), m => m[1]));
for (const name of ['play', 'pause', 'next', 'previous', 'skip_forward_10', 'skip_backward_10']) {
  if (!icons.has(name)) throw new Error('Missing media notification icon in release: ' + name);
}
console.log('Verified media notification icons');

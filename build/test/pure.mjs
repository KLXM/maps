/**
 * Loads the pure helpers of assets/build/vectormaps.module.js (the "#region pure helpers" block) without a browser:
 * the block has no imports, no DOM and no globals, so it can be evaluated on its own.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, '../../assets/build/vectormaps.module.js'), 'utf8');
const match = /\/\* #region pure helpers[\s\S]*?\*\/([\s\S]*?)\/\* #endregion pure helpers/.exec(source);
if (!match) throw new Error('pure helpers region not found in vectormaps.module.js');

const names = [...match[1].matchAll(/^(?:function|const)\s+([A-Za-z_][\w]*)/gm)].map((m) => m[1]);
// eslint-disable-next-line no-new-func
const pure = new Function(match[1] + '\nreturn {' + names.join(',') + '};')();

export default pure;

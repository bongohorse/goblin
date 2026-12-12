// The archived lock identifies the recorded build. A compatible checkout is
// reported separately and never used to reconstruct that identity.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');

// Only these two new platform-specific dev entries were reviewed for Vite 8.4.2.
// Hash the entire entry, including package integrity, flags and platform filters.
const optionalBuildPackages = [
  ['rolldown', '@rolldown/binding-wasm32-wasi', '1.4.0', 'cb4f99978820eb13cc2d3ce50efd0861f2561464acfecc96643bbe3b19da9f29'],
  ['vite', 'napi-windows-process-start-time', '^0.1.0', '5379533e4b600e5d798436fc2080f4d1d51d9d567cf57fd62fcb0f4438e92830'],
];

function reviewedCheckout(original, actual) {
  const expected = structuredClone(original);
  const changes = [];
  if (actual['']?.engines?.node === '>=26.15.0 <27') {
    expected[''].engines.node = '>=26.15.0 <27';
    changes.push('engines.node');
  }
  if (actual['']?.dependencies?.three === '^0.187.0') {
    expected[''].dependencies.three = '^0.187.0';
    expected['node_modules/three'] = {
      version: '0.187.0',
      resolved: 'https://registry.npmjs.org/three/-/three-0.187.0.tgz',
      integrity: 'sha512-Qiu7R+Cmh8CstZsY1uJOSWnVlfo7ZtNLV7mF8Jltk3LB3AtDu9cRZlcnRKkAk8Y4z6KKw35z7Y7Urd7jWY8etA==',
      license: 'MIT',
    };
    changes.push('node_modules/three');
  }
  for (const [parent, name, range, digest] of optionalBuildPackages) {
    const path = 'node_modules/' + name;
    const owner = actual['node_modules/' + parent];
    const declared = owner?.optionalDependencies?.[name];
    if (!Object.hasOwn(actual, path) && declared === undefined) continue;
    const entry = actual[path];
    assert.ok(owner?.dev === true && declared === range && entry?.dev === true &&
      entry.optional === true && sha256(JSON.stringify(entry)) === digest,
      path + ': unreviewed optional build dependency');
    expected[path] = entry;
    changes.push(path);
  }
  return {expected, changes};
}

export function validateGameplayHistoricalLock(frozenBytes,currentBytes,recordedHash){
  assert.equal(sha256(frozenBytes),recordedHash,'historical gameplay package-lock bytes changed');
  const frozen=JSON.parse(frozenBytes),current=JSON.parse(currentBytes);
  const withoutPackages=lock=>Object.fromEntries(Object.entries(lock).filter(([key])=>key!=='packages'));
  assert.deepEqual(withoutPackages(current),withoutPackages(frozen),'gameplay lockfile metadata changed');
  const source=frozen.packages,actual=current.packages;
  assert.ok(source&&actual&&typeof source==='object'&&typeof actual==='object','missing package-lock package map');
  const {expected, changes} = reviewedCheckout(source, actual);
  assert.deepEqual(actual[''],expected[''],'gameplay root dependency contract changed');
  const differences=[];
  for(const path of [...new Set([...Object.keys(expected),...Object.keys(actual)])].sort()){
    if(JSON.stringify(expected[path])===JSON.stringify(actual[path]))continue;
    // Unreviewed changes are restricted to packages already dev-only in the archive.
    assert.ok(path&&source[path]?.dev===true&&actual[path]?.dev===true,
      path+': non-development lock dependency changed');
    differences.push(path);
  }
  return {historicalHash:recordedHash,currentHash:sha256(currentBytes),
    exactCurrent:sha256(currentBytes)===recordedHash,devOnlyChanges:differences,reviewedChanges:changes};
}

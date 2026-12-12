import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {validateGameplayHistoricalLock,sha256} from '../scripts/gameplay-upright-lock-compat.mjs';

const frozen=fs.readFileSync(new URL('../docs/development/gameplay-upright-frozen-package-lock.json',import.meta.url));
const current=fs.readFileSync(new URL('../package-lock.json',import.meta.url));
const originalHash='0aa6cbcc1a0658098899f101b5175819f0f514b0c0cee3e87b496cad9ca0b90d';
const changed=mutate=>{
  const value=JSON.parse(current);
  mutate(value);
  return Buffer.from(JSON.stringify(value));
};

test('historical gameplay lock stays exact and reviewed changes remain separate from dev-only drift',()=>{
  assert.equal(sha256(frozen),originalHash,'the archival lock may never silently drift');
  const result=validateGameplayHistoricalLock(frozen,current,originalHash);
  assert.equal(result.historicalHash,originalHash);
  assert.equal(result.currentHash,sha256(current));
  assert.equal(result.exactCurrent,result.currentHash===originalHash);
  assert.ok(result.devOnlyChanges.every(name=>{
    const original=JSON.parse(frozen).packages[name],newer=JSON.parse(current).packages[name];
    return !!name&&original?.dev===true&&newer?.dev===true;
  }));
});

test('the compatibility gate rejects a modified archival lock and root dependency contract',()=>{
  assert.throws(()=>validateGameplayHistoricalLock(Buffer.from(frozen.toString()+'\n'),current,originalHash),
    /historical gameplay package-lock bytes changed/);
  assert.throws(()=>validateGameplayHistoricalLock(frozen,changed(lock=>{
    lock.packages[''].dependencies['@dimforge/rapier3d-compat']='^0.22.0';
  }),originalHash),/gameplay root dependency contract changed/);
});

test('the compatibility gate rejects unreviewed production changes, including integrity',()=>{
  for(const name of ['node_modules/@dimforge/rapier3d-compat','node_modules/three']){
    assert.throws(()=>validateGameplayHistoricalLock(frozen,changed(lock=>{
      lock.packages[name].integrity='tampered';
    }),originalHash),/non-development lock dependency changed/);
  }
});

test('the compatibility gate rejects lock metadata changes and unreviewed package additions',()=>{
  assert.throws(()=>validateGameplayHistoricalLock(frozen,changed(lock=>{lock.lockfileVersion=99;}),originalHash),
    /gameplay lockfile metadata changed/);
  assert.throws(()=>validateGameplayHistoricalLock(frozen,changed(lock=>{
    lock.packages['node_modules/unreviewed-dev']={version:'1.0.0',dev:true};
  }),originalHash),/non-development lock dependency changed/);
});

test('reviewed checkout deltas never replace the original lock or authorize other engine changes',()=>{
  const validate = bytes => validateGameplayHistoricalLock(frozen, bytes, originalHash);
  assert.deepEqual(validate(frozen).reviewedChanges, []);
  const packages = JSON.parse(current).packages;
  const reviewed = validate(current).reviewedChanges;
  assert.equal(reviewed.includes('engines.node'), packages[''].engines.node === '>=26.15.0 <27');
  assert.equal(reviewed.includes('node_modules/three'), packages['node_modules/three'].version === '0.187.0');
  if (reviewed.length) assert.equal(validate(current).exactCurrent, false);
  for (const mutate of [
    p => {p[''].engines.node = '>=24.21.0 <27';},
    p => {p[''].dependencies.three = '^0.188.0';},
    p => {p[''].devDependencies.vite = '*';},
    p => {p['node_modules/three'].resolved = 'https://example.invalid/three.tgz';},
    p => {p['node_modules/three'].version = '0.188.0';},
    p => {delete p['node_modules/three'];},
    p => {p[''].dependencies.three = p[''].dependencies.three === '^0.187.0' ? '^0.186.1' : '^0.187.0';},
  ]) assert.throws(()=>validate(changed(lock=>mutate(lock.packages))), /dependency contract changed|lock dependency changed/);
});

test('reviewed optional tooling must keep its parent, platform flags and integrity',()=>{
  const packages = JSON.parse(current).packages;
  for (const [parent, name] of [['rolldown','@rolldown/binding-wasm32-wasi'],['vite','napi-windows-process-start-time']]) {
    const path = 'node_modules/' + name;
    const owner = 'node_modules/' + parent;
    const validate = mutate => validateGameplayHistoricalLock(frozen, changed(lock=>mutate(lock.packages)), originalHash);
    assert.equal(validate(()=>{}).reviewedChanges.includes(path), Object.hasOwn(packages, path));
    assert.throws(()=>validate(p=>{p[path]={dev:true, optional:true};}), /unreviewed optional/);
    if (!packages[path]) continue;
    for (const mutate of [
      p => {delete p[owner].optionalDependencies[name];},
      p => {delete p[path];},
      p => {p[path].dev = false;},
      p => {p[path].optional = false;},
      p => {p[path].integrity = 'tampered';},
      p => {p[path].cpu = ['unreviewed'];},
    ]) assert.throws(()=>validate(mutate), /unreviewed optional/);
  }
});

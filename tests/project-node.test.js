import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {requireProjectNode} from '../scripts/check-node.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');

test('local setup and preflight enforce the Node 26 release range', () => {
  for (const version of ['24.24.0', '25.9.0', '26.14.9', '26.15.0-rc.1', '27.0.0']) {
    assert.throws(() => requireProjectNode(version), /runtime: use project Node/);
  }
  for (const version of ['26.15.0', '26.15.1', '26.16.0']) requireProjectNode(version);
  assert.equal(JSON.parse(read('package.json')).engines.node, '>=26.15.0 <27');
});

test('local version files, devcontainer, CI and Pages agree on a supported Node version', () => {
  const version = read('.node-version').trim();
  requireProjectNode(version);
  assert.equal(read('.nvmrc').trim(), version);
  const container = JSON.parse(read('.devcontainer/devcontainer.json'));
  assert.equal(container.features['ghcr.io/devcontainers/features/node:2'].version, version);
  for (const workflow of ['ci', 'pages']) {
    const yaml = read(`.github/workflows/${workflow}.yml`);
    assert.equal(yaml.match(/^\s*node-version:\s*([\d.]+)\s*$/m)?.[1], version);
  }
});

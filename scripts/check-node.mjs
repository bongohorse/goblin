import {pathToFileURL} from 'node:url';

// This runs before npm ci, so it must work without installed dependencies.
export function requireProjectNode(version = process.versions.node) {
  const match = /^26\.(\d+)\.\d+$/.exec(version);
  if (!match || Number(match[1]) < 15) {
    throw Error('runtime: use project Node >=26.15.0 <27');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    requireProjectNode();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

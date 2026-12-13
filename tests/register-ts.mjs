import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function resolveWithTsExtension(absPath) {
  if (existsSync(absPath)) return pathToFileURL(absPath).href;
  for (const ext of ['.ts', '.tsx', '.mjs', '.js']) {
    if (existsSync(`${absPath}${ext}`)) {
      return pathToFileURL(`${absPath}${ext}`).href;
    }
  }
  for (const idx of ['index.ts', 'index.tsx', 'index.js']) {
    if (existsSync(resolve(absPath, idx))) {
      return pathToFileURL(resolve(absPath, idx)).href;
    }
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const target = resolve(projectRoot, 'src', specifier.slice(2));
      const mapped = resolveWithTsExtension(target);
      if (mapped) {
        return { url: mapped, shortCircuit: true };
      }
    }

    if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file://')
    ) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const target = resolve(parentDir, specifier);
      const mapped = resolveWithTsExtension(target);
      if (mapped) {
        return { url: mapped, shortCircuit: true };
      }
    }

    return nextResolve(specifier, context);
  },
});

import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export function repositoryRoot(): string {
  let path = __dirname;
  for (let i = 0; i < 10; i++) {
    if (existsSync(resolve(path, 'research_rl/requirements.txt'))) return path;
    const parent = dirname(path); if (parent === path) break; path = parent;
  }
  throw new Error('Research artifact repository unavailable; deploy research_rl with the backend');
}
export function pythonExecutable() {
  if (process.env.AI_LAB_PYTHON) return process.env.AI_LAB_PYTHON;
  const local = resolve(repositoryRoot(), '.venv-ai-lab', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return existsSync(local) ? local : 'python';
}

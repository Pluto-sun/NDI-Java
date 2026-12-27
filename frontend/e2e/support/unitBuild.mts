import { build as bundle, type BuildOptions } from 'esbuild';
import { fileURLToPath } from 'node:url';

// Resolve entry points and virtual TSX imports independently of the runner's cwd.
export const frontendRoot = fileURLToPath(new URL('../../', import.meta.url));
export const build = (options: BuildOptions) => bundle({ absWorkingDir: frontendRoot, ...options });

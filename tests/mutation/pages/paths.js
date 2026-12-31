/** Where the page mutation test keeps its files. */
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
export const DIR = `${ROOT}reports/mutation-pages/`;

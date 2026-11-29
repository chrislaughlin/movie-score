import raw from './dataset.json' with { type: 'json' };
import type { Dataset } from '../types.ts';

export const dataset = raw as Dataset;

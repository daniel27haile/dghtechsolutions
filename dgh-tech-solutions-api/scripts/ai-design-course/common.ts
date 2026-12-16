/**
 * Shared pieces for the AI System Design questions.
 *
 * Conventions (explained in the Easy notes):
 * - A question someone asks a model is a READ in the checks engine (it doesn't change stored data), so
 *   caches and semantic caches work on it. Uploads, events and saved results are WRITES.
 * - Prices are the example prices: $1 / $4 per 1M input / output tokens for a large model; a "small
 *   model" is $0.10 / $0.40, 300 ms to the first token and 150 tokens/s; a GPU-hour is $2.
 */
import * as path from 'path';
import { CourseOptions, N, NodeSpec } from '../design-course/build';

export const AI_COURSE: CourseOptions = {
  slugPrefix: 'ai',
  answersDir: path.join(__dirname, 'answers'),
  tag: 'ai-system-design-course',
};

type Props = Record<string, number | string | boolean>;

export const C = N('c', 'client');
export const LB = N('lb', 'loadBalancer');
export const app = (instances = 1, props: Props = {}) => N('app', 'appServer', { instances, ...props });
export const sec = N('sec', 'secretsManager');
export const mon = (props: Props = {}) => N('mon', 'monitoring', props);
export const db = (props?: Props, id = 'db', label?: string) => N(id, 'sqlDatabase', props, label);
export const files = N('files', 'objectStorage');
export const queue = (props: Props = {}, id = 'q', label?: string) => N(id, 'queue', props, label);
export const worker = (instances: number, jobRate: number, id = 'w', label?: string) => N(id, 'worker', { instances, jobRate }, label);
export const llm = (props: Props, id = 'llm', label?: string): NodeSpec => N(id, 'llmApi', props, label);
/** The example small model: a tenth of the price, faster to start and to write. */
export const SMALL: Props = { inputPrice: 0.1, outputPrice: 0.4, firstTokenMs: 300, tokensPerSecond: 150 };

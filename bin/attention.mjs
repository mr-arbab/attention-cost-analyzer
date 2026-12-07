#!/usr/bin/env node
import { readFileSync, statSync } from 'node:fs';
import * as engine from '../docs/core.mjs';

const HELP = `Attention Cost Analyzer — Understand the economics of attention.
Usage: attention <inspect|simulate|compare|breakeven> <file.json> [--json]
       attention --help
Exit codes: 0 ok/partial, 1 invalid input, 2 usage or file error.`;
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) { console.log(HELP); process.exit(0); }
const [cmd, file, ...extra] = args.filter((a) => a !== '--json');
if (!['inspect', 'simulate', 'compare', 'breakeven'].includes(cmd) || !file || extra.length) { console.error(HELP); process.exit(2); }
let input;
try {
  if (statSync(file).size > 1_000_000) throw new Error('file exceeds 1 MB');
  input = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`Cannot read input: ${String(e.message).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')}`);
  process.exit(2);
}
const result = engine[cmd](input);
process.stdout.write(args.includes('--json') ? JSON.stringify(result, null, 2) + '\n' : engine.toText(result));
process.exitCode = result.status === 'invalid' ? 1 : 0;

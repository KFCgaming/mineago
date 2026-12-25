import { spawn } from 'node:child_process';
import { openSync } from 'node:fs';
const [script = 'tester.mjs', sortie = 'complet.txt'] = process.argv.slice(2), out = openSync('outils/captures/' + sortie, 'w');
spawn(process.execPath, ['outils/' + script], { detached: true, stdio: ['ignore', out, out], windowsHide: true }).unref();

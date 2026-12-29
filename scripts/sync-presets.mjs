#!/usr/bin/env node
// Regenerate presets.patch.yml from the installed DSH's shipped agent presets.
//
//   node scripts/sync-presets.mjs --dsh <.../node_modules/@deepseek-ai/dsh> \
//        [--profile-dir <.../profiles/web>] [--no-claude] [--check]
//
// DSH patches replace a row's whole `config`, so making fl_bash available in every
// agent mode means restating each shipped preset with the two small changes below.
// The source presets are read from the DSH installation on this machine; nothing is
// copied from a hard-coded snapshot, so re-running this after a DSH upgrade refreshes
// the declarations (including any new tools or prompt text).
//
// What changes:
//   * chat   — append `fl_bash` to the `tool-registry-native` allow list
//   * standard, ptc, cordis, claude-code — disable the `tool-pwsh` row
//   * minimal — disable the `persistent-pwsh` row (its only model-facing pwsh shell)
//
// The other presets have no allow list of their own: their native / PTC root inherits
// the Host registration of fl_bash, so no rewrite is needed for them to see the tool.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outFile = path.join(root, 'presets.patch.yml');
const checkOnly = process.argv.includes('--check');

function arg(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function isDshDir(dir) {
  try {
    return readJson(path.join(dir, 'package.json')).name === '@deepseek-ai/dsh';
  } catch {
    return false;
  }
}

function resolveDshDir() {
  const explicit = arg('--dsh') || process.env.DSH_INSTALL_DIR;
  if (explicit) {
    const candidates = [path.resolve(explicit), path.join(path.resolve(explicit), 'dsh')];
    for (const candidate of candidates) if (isDshDir(candidate)) return candidate;
    throw new Error(`Not a DSH package directory (expected @deepseek-ai/dsh/package.json): ${explicit}`);
  }
  const candidates = [];
  if (process.env.DSH_HOME) candidates.push(path.join(process.env.DSH_HOME, 'cli', 'node_modules', '@deepseek-ai', 'dsh'));
  try {
    candidates.push(path.dirname(createRequire(import.meta.url).resolve('@deepseek-ai/dsh/package.json')));
  } catch {}
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    candidates.push(path.join(dir, 'cli', 'node_modules', '@deepseek-ai', 'dsh'));
    candidates.push(path.join(dir, 'node_modules', '@deepseek-ai', 'dsh'));
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  for (const candidate of candidates) if (isDshDir(candidate)) return candidate;
  throw new Error(
    'Cannot locate the DSH installation. Pass --dsh <.../node_modules/@deepseek-ai/dsh>, ' +
      'or set DSH_INSTALL_DIR or DSH_HOME.',
  );
}

// Pull the `- insert:` wrapper off a shipped preset patch, keeping the declaration text
// (including !!js tags and block scalars) byte-for-byte apart from four spaces of indent.
function extractDeclaration(file) {
  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = raw.split('\n');
  const insertAt = lines.findIndex((line) => line === '- insert:');
  if (insertAt < 0) throw new Error(`No "- insert:" wrapper in ${file}`);
  const body = lines.slice(insertAt + 1);
  while (body.length && body[0].trim() === '') body.shift();
  while (body.length && body.at(-1).trim() === '') body.pop();
  return body
    .map((line, index) => {
      if (line.trim() === '') return '';
      if (!line.startsWith('    ')) {
        throw new Error(`Unexpected indentation in ${file}:${insertAt + index + 2}: ${JSON.stringify(line)}`);
      }
      return line.slice(4);
    })
    .join('\n');
}

function declarationId(declaration) {
  const m = /^- id:\s*(\S+)\s*$/m.exec(declaration);
  return m ? m[1] : undefined;
}

function escapeRe(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Set `disabled: true` on the row with this id and package name, keeping the rest of the
// preset declaration untouched. Returns whether the row was found.
function disableRow(declaration, rowId, packageName) {
  const lines = declaration.split('\n');
  const nameRe = new RegExp(`^(\\s*)name:\\s*['"]?${escapeRe(packageName)}['"]?\\s*$`);
  for (let i = 0; i < lines.length - 1; i++) {
    const row = /^(\s*)- id:\s*(\S+)\s*$/.exec(lines[i]);
    if (!row || row[2] !== rowId) continue;
    const indent = row[1];
    if (!nameRe.test(lines[i + 1]) || nameRe.exec(lines[i + 1])[1].length !== indent.length + 2) continue;
    for (let j = i + 2; j < lines.length; j++) {
      if (new RegExp(`^${indent}- `).test(lines[j])) break;
      const disabled = new RegExp(`^${indent}  disabled:`).exec(lines[j]);
      if (disabled) {
        lines[j] = `${indent}  disabled: true`;
        return { text: lines.join('\n'), found: true };
      }
      if (lines[j].trim() !== '' && !lines[j].startsWith(`${indent}  `)) break;
    }
    // No disabled field at all: add one right after `name:`.
    lines.splice(i + 2, 0, `${indent}  disabled: true`);
    return { text: lines.join('\n'), found: true };
  }
  return { text: declaration, found: false };
}

// Append fl_bash to the allow list of a preset's native root (flow or block style).
function addFlBashToAllow(declaration) {
  const lines = declaration.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const flow = /^(\s*)allow:\s*\[(.*)\]\s*$/.exec(lines[i]);
    if (flow) {
      const items = flow[2]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (items.includes('fl_bash')) return { text: declaration, found: true };
      items.push('fl_bash');
      lines[i] = `${flow[1]}allow: [${items.join(', ')}]`;
      return { text: lines.join('\n'), found: true };
    }
    const block = /^(\s*)allow:\s*(?:#.*)?$/.exec(lines[i]);
    if (block) {
      const indent = block[1];
      let last = i;
      for (let j = i + 1; j < lines.length; j++) {
        const item = /^(\s*)-\s+(\S+)\s*$/.exec(lines[j]);
        if (!item || item[1].length <= indent.length) break;
        if (item[2] === 'fl_bash') return { text: declaration, found: true };
        last = j;
      }
      const itemIndent = last > i ? /^(\s*)/.exec(lines[last])[1] : `${indent}  `;
      lines.splice(last + 1, 0, `${itemIndent}- fl_bash`);
      return { text: lines.join('\n'), found: true };
    }
  }
  return { text: declaration, found: false };
}

const dshDir = resolveDshDir();
const dshPkg = readJson(path.join(dshDir, 'package.json'));
const presetsDir = path.join(path.dirname(dshDir), 'dsh-web-app', 'presets');
const profileDir =
  arg('--profile-dir') ||
  process.env.DSH_PROFILE_DIR ||
  (process.env.DSH_HOME ? path.join(process.env.DSH_HOME, 'profiles', 'web') : undefined);

const builtin = [
  { label: 'standard', file: 'standard.patch.yml' },
  { label: 'chat', file: 'chat.patch.yml' },
  { label: 'ptc', file: 'ptc.patch.yml' },
  { label: 'minimal', file: 'minimal.patch.yml' },
  { label: 'cordis', file: 'cordis.patch.yml' },
];

const notes = [];
const sections = [];
const done = [];

for (const preset of builtin) {
  const file = path.join(presetsDir, preset.file);
  if (!fs.existsSync(file)) {
    notes.push(`skip ${preset.label}: ${file} not found in DSH ${dshPkg.version}`);
    continue;
  }
  let declaration = extractDeclaration(file);
  if (preset.label === 'chat') {
    const result = addFlBashToAllow(declaration);
    declaration = result.text;
    if (!result.found) notes.push('chat: no tool-registry-native allow list found; left unchanged (fl_bash is inherited)');
  } else if (preset.label === 'minimal') {
    const result = disableRow(declaration, 'persistent-pwsh', '@deepseek-ai/dsh-tool-pwsh-persistent');
    declaration = result.text;
    if (!result.found) notes.push('minimal: persistent-pwsh row not found; left unchanged');
  } else {
    const result = disableRow(declaration, 'tool-pwsh', '@deepseek-ai/dsh-tool-pwsh');
    declaration = result.text;
    if (!result.found) notes.push(`${preset.label}: tool-pwsh row not found; left unchanged`);
  }
  sections.push(`# preset: ${preset.label}\n${declaration}`);
  done.push(preset.label);
}

let claudeVersion;
if (!process.argv.includes('--no-claude') && profileDir) {
  const claudeDir = path.join(profileDir, 'node_modules', 'dsh-claude-preset');
  const claudePatch = path.join(claudeDir, 'cordis.patch.yml');
  if (fs.existsSync(claudePatch)) {
    let declaration = extractDeclaration(claudePatch);
    const id = declarationId(declaration);
    if (id !== 'preset-claude-code') {
      notes.push(`skip claude-code: expected preset-claude-code, found ${id ?? '(none)'}`);
    } else {
      claudeVersion = readJson(path.join(claudeDir, 'package.json')).version;
      const result = disableRow(declaration, 'tool-pwsh', '@deepseek-ai/dsh-tool-pwsh');
      declaration = result.text;
      if (!result.found) notes.push('claude-code: tool-pwsh row not found; left unchanged');
      sections.push(`# preset: claude-code\n${declaration}`);
      done.push('claude-code');
    }
  } else {
    notes.push('skip claude-code: dsh-claude-preset is not installed in this profile');
  }
} else {
  notes.push('skip claude-code: no profile directory supplied (use --profile-dir) or --no-claude was given');
}

const source = `DSH ${dshPkg.version} shipped presets (${builtin.map((p) => p.label).join(', ')})` +
  (claudeVersion ? ` + dsh-claude-preset ${claudeVersion}` : '');
const header = [
  '# AUTO-GENERATED by scripts/sync-presets.mjs — do not edit by hand.',
  `# Source: ${source}.`,
  '# Generated presets: ' + done.join(', ') + '.',
  '#',
  '# Every agent mode gets the Host-registered fl_bash tool. The Chat allow-list gains',
  '# fl_bash, and each mode\'s PowerShell shell tool is disabled so fl_bash is the shell.',
  '# Regenerate after a DSH upgrade:',
  '#   node scripts/sync-presets.mjs --dsh <.../node_modules/@deepseek-ai/dsh> --profile-dir <profile dir>',
  '# A preset the user overrides in the profile\'s own cordis.patch.yml keeps that override:',
  '# the profile patch layer is applied after every bundle layer.',
].join('\n');

const output = `${[header, ...sections].join('\n\n')}\n`;

if (notes.length) for (const note of notes) console.log(`note: ${note}`);

if (checkOnly) {
  const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
  if (current === output) {
    console.log(`presets.patch.yml is up to date (${source}).`);
    process.exit(0);
  }
  console.log('presets.patch.yml is OUT OF DATE; run: node scripts/sync-presets.mjs ...');
  process.exit(1);
}

fs.writeFileSync(outFile, output, 'utf8');
console.log(`Wrote ${outFile}`);
console.log(`  source: ${source}`);
console.log(`  presets: ${done.join(', ')} (${output.split('\n').length - 1} lines, ${Buffer.byteLength(output)} bytes)`);

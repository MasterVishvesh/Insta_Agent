import fs from 'fs';
import { join } from 'path';

const LOG_DIR = join(process.cwd(), 'logs');
const WIDTH = 76;
const SEP = '='.repeat(WIDTH);
const LINE = '-'.repeat(WIDTH);
let logPathLogged = false;

function ensureLogDir() {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    if (!logPathLogged) {
      console.log(`[LOG] Log files will be written to: ${LOG_DIR}`);
      logPathLogged = true;
    }
  } catch (err) {
    console.error('[LOG] Failed to create log directory:', err.message);
  }
}

const FILE_HEADERS = {
  'prompt-generation.log': [
    SEP,
    '  INSTAGRAM AGENT - PROMPT GENERATION LOG (GPT MODEL)',
    '  AUTO-GENERATED - DO NOT EDIT',
    `  Created: ${new Date().toISOString()}`,
    SEP,
    '',
  ].join('\n'),
  'image-model.log': [
    SEP,
    '  INSTAGRAM AGENT - IMAGE MODEL LOG',
    '  AUTO-GENERATED - DO NOT EDIT',
    `  Created: ${new Date().toISOString()}`,
    SEP,
    '',
  ].join('\n'),
  'scheduler-post.log': [
    SEP,
    '  SCHEDULER POST EVENTS (incl. test mode dry-run)',
    '  REMOVE SCHEDULER_TEST_INTERVAL_MINUTES from .env for production',
    `  Created: ${new Date().toISOString()}`,
    SEP,
    '',
  ].join('\n'),
};

function ensureLogHeader(filePath, filename) {
  try {
    if (!fs.existsSync(filePath)) {
      const header = FILE_HEADERS[filename] || `${SEP}\n  AUTO-GENERATED LOG - DO NOT EDIT\n${SEP}\n\n`;
      fs.writeFileSync(filePath, header, 'utf8');
    }
  } catch (_) {}
}

/**
 * Format an object as a readable log block. Keys are padded; long values are wrapped.
 */
export function formatLogEntry(entryTitle, fields) {
  const lines = [SEP, `  ${entryTitle}`, LINE];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    const str = String(value).trim();
    if (!str) continue;
    const label = key.padEnd(24);
    if (str.length <= WIDTH - 28) {
      lines.push(`  ${label}  ${str}`);
    } else {
      lines.push(`  ${label}`);
      const indent = '    ';
      const maxLen = WIDTH - indent.length - 2;
      for (let i = 0; i < str.length; i += maxLen) {
        lines.push(indent + str.slice(i, i + maxLen).replace(/\n/g, ' '));
      }
    }
  }
  lines.push(SEP, '');
  return lines.join('\n');
}

/**
 * Append content to a log file. Writes header if file is new. Sets file read-only after write.
 */
export function appendToLogFile(filename, content) {
  try {
    ensureLogDir();
    const filePath = join(LOG_DIR, filename);
    ensureLogHeader(filePath, filename);
    try {
      fs.chmodSync(filePath, 0o644);
    } catch (_) {}
    fs.appendFileSync(filePath, content + '\n', 'utf8');
    try {
      fs.chmodSync(filePath, 0o444);
    } catch (_) {}
  } catch (err) {
    console.error(`[LOG] Failed to write ${filename}:`, err.message);
  }
}

export function getLogDir() {
  return LOG_DIR;
}

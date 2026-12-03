const fs = require('fs');
const path = require('path');

function parseMetadata(filePath) {
  const content = fs.readFileSync(filePath, 'latin1');
  const tables = new Map();

  // Extract CREATE TABLE blocks
  const tableRegex = /CREATE TABLE\s+([A-Z0-9_$]+)\s*\(([\s\S]*?)\n\);/gi;
  let match;
  while ((match = tableRegex.exec(content)) !== null) {
    const tableName = match[1].toUpperCase();
    const body = match[2];
    const lines = body.split(/\r?\n/);
    const cols = [];
    for (let rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('/*') || line.startsWith('--')) continue;
      if (/^(CONSTRAINT|PRIMARY KEY|FOREIGN KEY|UNIQUE|CHECK)\b/i.test(line)) continue;
      // Remove trailing comma
      const cleaned = line.replace(/,\s*$/, '');
      // Extract column name and compact type
      const colMatch = cleaned.match(/^([A-Z0-9_$]+)\s+(.+)$/i);
      if (colMatch) {
        const colName = colMatch[1];
        let colType = colMatch[2]
          .replace(/\bCHARACTER SET\s+\S+/gi, '')
          .replace(/\bCOLLATE\s+\S+/gi, '')
          .replace(/\bCOMPUTED BY\s*\([^)]*\)/gi, 'COMPUTED')
          .replace(/\s+/g, ' ')
          .trim();
        cols.push(`${colName} ${colType}`);
      }
    }
    tables.set(tableName, { cols, pks: [], fks: [] });
  }

  // Extract PRIMARY KEYs
  const pkRegex = /ALTER TABLE\s+([A-Z0-9_$]+)\s+ADD\s+(?:CONSTRAINT\s+\S+\s+)?PRIMARY KEY\s*\(([^)]+)\)/gi;
  while ((match = pkRegex.exec(content)) !== null) {
    const tableName = match[1].toUpperCase();
    const pkCols = match[2].replace(/\s+/g, '');
    if (tables.has(tableName)) {
      tables.get(tableName).pks.push(pkCols);
    }
  }

  // Extract FOREIGN KEYs
  const fkRegex = /ALTER TABLE\s+([A-Z0-9_$]+)\s+ADD\s+(?:CONSTRAINT\s+\S+\s+)?FOREIGN KEY\s*\(([^)]+)\)\s+REFERENCES\s+([A-Z0-9_$]+)\s*\(([^)]+)\)/gi;
  while ((match = fkRegex.exec(content)) !== null) {
    const tableName = match[1].toUpperCase();
    const fkCol = match[2].replace(/\s+/g, '');
    const refTable = match[3].toUpperCase();
    const refCol = match[4].replace(/\s+/g, '');
    if (tables.has(tableName)) {
      tables.get(tableName).fks.push(`${fkCol}->${refTable}(${refCol})`);
    }
  }

  const linesOut = [];
  for (const [name, info] of tables.entries()) {
    const parts = [info.cols.join(', ')];
    if (info.pks.length > 0) parts.push(`PK:${info.pks.join(',')}`);
    if (info.fks.length > 0) parts.push(`FK:${info.fks.join(',')}`);
    linesOut.push(`${name}(${parts.join(' | ')})`);
  }

  return {
    tableCount: tables.size,
    text: linesOut.join('\n'),
  };
}

const portalPath = 'D:\\PROJETOS\\Operacional Portal\\Dados\\metadata.sql';
const mercadosPath = 'D:\\PROJETOS\\Mercados\\Dados\\metadata.sql';

const portal = parseMetadata(portalPath);
const mercados = parseMetadata(mercadosPath);

const outDir = path.join(__dirname, '..', 'src', 'data');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

const outFile = path.join(outDir, 'schemasIA.js');
const jsContent = `// Gerado automaticamente a partir de metadata.sql (Operacional Portal e Mercados)
export const SCHEMA_PORTAL_INFO = { tabelas: ${portal.tableCount}, tamanhoChars: ${portal.text.length} };
export const SCHEMA_MERCADOS_INFO = { tabelas: ${mercados.tableCount}, tamanhoChars: ${mercados.text.length} };

export const SCHEMA_PORTAL = ${JSON.stringify(portal.text)};

export const SCHEMA_MERCADOS = ${JSON.stringify(mercados.text)};
`;

fs.writeFileSync(outFile, jsContent, 'utf8');
console.log(`Portal: ${portal.tableCount} tabelas, ${portal.text.length} chars (~${Math.round(portal.text.length / 4)} tokens)`);
console.log(`Mercados: ${mercados.tableCount} tabelas, ${mercados.text.length} chars (~${Math.round(mercados.text.length / 4)} tokens)`);
console.log(`Salvo em: ${outFile}`);

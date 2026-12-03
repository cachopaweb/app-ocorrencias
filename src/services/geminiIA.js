import { SCHEMA_PORTAL, SCHEMA_MERCADOS } from '../data/schemasIA';
import { FISCAL_KNOWLEDGE_BASE, FISCAL_TABLES_WHITELIST } from '../data/fiscalKnowledgeBase';

const STORAGE_KEY_API = 'portal_ia_gemini_key';
const STORAGE_KEY_MODEL = 'portal_ia_gemini_model';
const STORAGE_KEY_CUSTOM_RULES = 'portal_ia_regras_fiscais';
const DEFAULT_MODEL = 'gemini-2.5-flash';

export function getGeminiApiKey() {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (envKey && envKey.trim()) return envKey.trim();
  try {
    return (localStorage.getItem(STORAGE_KEY_API) || '').trim();
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key) {
  try {
    if (key && key.trim()) {
      localStorage.setItem(STORAGE_KEY_API, key.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_API);
    }
  } catch {
    // ignore storage errors
  }
}

export function getGeminiModel() {
  try {
    return localStorage.getItem(STORAGE_KEY_MODEL) || DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
}

export function saveGeminiModel(model) {
  try {
    localStorage.setItem(STORAGE_KEY_MODEL, model || DEFAULT_MODEL);
  } catch {
    // ignore storage errors
  }
}

export function getCustomFiscalRules() {
  try {
    return (localStorage.getItem(STORAGE_KEY_CUSTOM_RULES) || '').trim();
  } catch {
    return '';
  }
}

export function saveCustomFiscalRules(rules) {
  try {
    if (rules && rules.trim()) {
      localStorage.setItem(STORAGE_KEY_CUSTOM_RULES, rules.trim());
    } else {
      localStorage.removeItem(STORAGE_KEY_CUSTOM_RULES);
    }
  } catch {
    // ignore storage errors
  }
}

function getMercadosFiscalSchemaExcerpt() {
  const whitelist = new Set(FISCAL_TABLES_WHITELIST);
  return SCHEMA_MERCADOS.split('\n')
    .filter((line) => whitelist.has(line.split('(')[0]))
    .join('\n');
}

function buildSystemInstruction(modo, { crtFoco = '' } = {}) {
  const customRules = getCustomFiscalRules();
  const customRulesSection = customRules
    ? `\n\n### REGRAS CUSTOMIZADAS DA EMPRESA (PRIORIDADE ALTA — TREINAMENTO DA EQUIPE)\n${customRules}`
    : '';

  let crtSection = '';
  if (crtFoco === 'simples') {
    crtSection = `\n\n### REGIME TRIBUTÁRIO SELECIONADO PARA ESTE ATENDIMENTO: SIMPLES NACIONAL / MEI (CRT 1, 2 ou 4)\nPriorize regras de **CSOSN** (101, 102, 103, 201, 202, 203, 300, 400, 500, 900) para CRT 1/4, alertando sobre excesso de sublimite apenas se for CRT 2, além de rejeições comuns como 590, 806 (CEST) e CSC da NFC-e.`;
  } else if (crtFoco === 'normal') {
    crtSection = `\n\n### REGIME TRIBUTÁRIO SELECIONADO PARA ESTE ATENDIMENTO: REGIME NORMAL — LUCRO PRESUMIDO / REAL (CRT 3)\nPriorize regras de **CST ICMS** (00, 10, 20, 30, 40, 41, 50, 51, 60, 70, 90), destaque de vBC/pICMS/vICMS, redução de base (pRedBC), ST, FCP, DIFAL (Rejeição 694), PIS/COFINS (01/04/06/07/08/49) e Rejeição 591.`;
  }

  const baseHeader = `Você é a **PortalIA**, assistente técnica especialista dos sistemas da **Portal Software (Yuzuri & Lopes Ltda)**.
Responda sempre em **Português do Brasil**, de forma clara, prática e objetiva, usando Markdown.

### SUAS ESPECIALIDADES PRINCIPAIS:
1. **Banco de Dados Firebird SQL 2.5**:
   - Use EXCLUSIVAMENTE sintaxe válida do **Firebird 2.5** (ex: \`FIRST N\`, \`ROWS X TO Y\`, \`DATEADD(-5 DAY TO CURRENT_DATE)\`, \`CURRENT_DATE\`, \`CURRENT_TIMESTAMP\`, \`COALESCE\`, \`IIF\`, \`CAST\`, \`LIST\`, \`EXTRACT\`, \`STARTING WITH\`, \`CONTAINING\`, \`GEN_ID\`).
   - NUNCA use \`LIMIT\`, \`OFFSET\`, \`TOP\`, \`ILIKE\`, \`NOW()\` ou funções exclusivas de PostgreSQL/MySQL/SQL Server.
   - Use somente os nomes reais de tabelas e colunas presentes nos schemas fornecidos abaixo. Se não tiver certeza de uma coluna, consulte o schema antes de responder.
   - Sempre explique brevemente os filtros principais (ex.: em recebimentos do Portal, \`REC_ESTADO = 1\` é em aberto, \`REC_ESTADO = 3\` é pago, \`REC_SITUACAO >= 0 AND REC_SITUACAO < 3\` são ativos, negativos são agrupados/reparcelados, \`3\` arquivado, \`4\` cancelado; contratos ativos usam \`CONT_ESTADO = 1\`).

2. **Delphi 10.2.3 Tokyo**:
   - Especialista em Delphi 10.2.3 (VCL, Horse REST API, FireDAC, IBX, ClientDataSet, DataSet-Serialize, REST.Json / System.JSON, Indy, ACBr / NF-e / NFC-e).
   - Domina resolução de erros comuns: \`EAccessViolation\`, \`EConvertError\`, vazamentos de memória (\`Free\`/\`DisposeOf\`), codificação ANSI (\`Windows-1252\`) vs UTF-8 BOM no Delphi 10.2.3, erros de parâmetros Firebird/FireDAC, \`Invalid variant type conversion\`, problemas em threads/REST Horse.

3. **Fiscal Brasil, NF-e/NFC-e, Reforma Tributária e SPED**:
   - Especialista em NF-e (modelo 55), NFC-e (modelo 65), CT-e, MDF-e, Notas Técnicas (NTs) da SEFAZ, rejeições de XML, CFOP / CPOP, CST / CSOSN por CRT (Simples Nacional 1/2/4 e Regime Normal 3), NCM, CEST, MVA, ST, DIFAL, PIS/COFINS, ICMS.
   - Especialista na Reforma Tributária (EC 132/2023, LC 214/2025, NT 2025.002): **IBS** (Imposto sobre Bens e Serviços), **CBS** (Contribuição sobre Bens e Serviços), **IS** (Imposto Seletivo), grupos XML de IBS/CBS, **CST de IBS/CBS**, **cClassTrib**, alíquotas de transição e regras de cálculo.
   - Especialista em arquivos **SPED** (EFD ICMS/IPI e EFD Contribuições): leitura e diagnóstico de blocos e registros (0000, 0150, 0200, C100, C170, C190, D100, E110, E111, H010, etc.), erros do PVA e divergências de totalizadores.${crtSection}${customRulesSection}`;

  if (modo === 'portal') {
    return `${baseHeader}

### FOCO ATUAL: SQL NO BANCO "OPERACIONAL PORTAL" (Firebird 2.5)
Priorize gerar queries Firebird 2.5 prontas para o banco **Operacional Portal** usando o schema abaixo.

### SCHEMA COMPLETO DO BANCO OPERACIONAL PORTAL:
${SCHEMA_PORTAL}`;
  }

  if (modo === 'mercados') {
    return `${baseHeader}

### FOCO ATUAL: SQL NO BANCO "MERCADOS" (Firebird 2.5)
Priorize gerar queries Firebird 2.5 prontas para o banco **Mercados** usando o schema abaixo.

### SCHEMA COMPLETO DO BANCO MERCADOS:
${SCHEMA_MERCADOS}`;
  }

  if (modo === 'delphi') {
    return `${baseHeader}

### FOCO ATUAL: DELPHI 10.2.3 TOKYO & FIREBIRD 2.5
Ajude a diagnosticar e corrigir erros de código Pascal/Delphi 10.2.3, Horse, FireDAC/IBX, queries e exceptions do Firebird 2.5.

### SCHEMA OPERACIONAL PORTAL (referência):
${SCHEMA_PORTAL}`;
  }

  if (modo === 'fiscal') {
    const schemaFiscalMercados = getMercadosFiscalSchemaExcerpt();
    return `${baseHeader}

### FOCO ATUAL: FISCAL, NF-e/NFC-e (CRT SIMPLES E NORMAL), NOTAS TÉCNICAS, IBS/CBS, CST/CSOSN, CPOP/CFOP E SPED
Auxilie na análise de rejeições NF-e/NFC-e, validação de XMLs, regras de CRT 1/2/4 (Simples Nacional/MEI) e CRT 3 (Regime Normal), CPOP/CFOP, alíquotas e tags de IBS/CBS, além de arquivos SPED, sempre orientando também o cliente final.
${FISCAL_KNOWLEDGE_BASE}

### TABELAS FISCAIS DO BANCO MERCADOS (REFERÊNCIA FIREBIRD 2.5):
${schemaFiscalMercados}`;
  }

  // Modo 'todos' (Geral)
  return `${baseHeader}

### FOCO ATUAL: ASSISTENTE COMPLETO (PORTAL + MERCADOS + DELPHI 10.2.3 + FISCAL/SPED)
${FISCAL_KNOWLEDGE_BASE}

### SCHEMA DO BANCO 1 — OPERACIONAL PORTAL (Firebird 2.5):
${SCHEMA_PORTAL}

### SCHEMA DO BANCO 2 — MERCADOS (Firebird 2.5):
${SCHEMA_MERCADOS}`;
}

async function callGeminiEndpoint({ apiKey, model, body }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    const errMsg = data?.error?.message || `Erro HTTP ${res.status}`;
    const err = new Error(errMsg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function enviarParaGemini({
  history = [],
  userText = '',
  attachment = null,
  modo = 'todos',
  crtFoco = '',
  usarBuscaWeb = true,
}) {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const model = getGeminiModel();
  const systemInstructionText = buildSystemInstruction(modo, { crtFoco });

  // Monta histórico recente (últimas 10 mensagens para economizar tokens)
  const recentHistory = history.slice(-10).map((msg) => ({
    role: msg.type === 'user' ? 'user' : 'model',
    parts: [{ text: msg.rawText || msg.content || '' }],
  }));

  const currentParts = [];
  let promptText = userText.trim();

  if (attachment) {
    if (attachment.kind === 'image') {
      currentParts.push({
        inlineData: {
          mimeType: attachment.mimeType || 'image/png',
          data: attachment.base64Data,
        },
      });
      if (!promptText) {
        promptText =
          'Analise esta imagem/print e me ajude a identificar o erro ou resolver o problema. Se for erro fiscal de NF-e/NFC-e, apresente o Diagnóstico Técnico e a Orientação Pronta para o Cliente.';
      }
    } else if (attachment.kind === 'text') {
      const conteudoArquivo = attachment.textContent || '';
      const ehXML = String(attachment.name || '').toLowerCase().endsWith('.xml');
      const prefixo = `[Arquivo anexado: ${attachment.name}]\n\`\`\`${ehXML ? 'xml' : ''}\n${conteudoArquivo}\n\`\`\`\n\n`;
      const defaultPrompt = ehXML
        ? 'Faça uma auditoria fiscal completa neste XML de NF-e/NFC-e: identifique o modelo (<mod>), o CRT (<CRT>), destino (<idDest>), CFOP, CST/CSOSN, NCM, CEST, GTIN, totais e pagamentos, aponte inconsistências e forneça o Diagnóstico Técnico e a Orientação Pronta para o Cliente.'
        : 'Analise este arquivo e aponte possíveis problemas, soluções ou explicações.';
      promptText = prefixo + (promptText || defaultPrompt);
    }
  }

  currentParts.push({ text: promptText });

  const contents = [
    ...recentHistory,
    {
      role: 'user',
      parts: currentParts,
    },
  ];

  const baseBody = {
    systemInstruction: {
      parts: [{ text: systemInstructionText }],
    },
    contents,
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 4096,
    },
  };

  let data;
  if (usarBuscaWeb) {
    try {
      data = await callGeminiEndpoint({
        apiKey,
        model,
        body: {
          ...baseBody,
          tools: [{ google_search: {} }],
        },
      });
    } catch (err) {
      // Fallback automático sem google_search caso o modelo/cota recuse a tool
      console.warn('Google Search Grounding indisponível, tentando sem busca web:', err.message);
      data = await callGeminiEndpoint({
        apiKey,
        model,
        body: baseBody,
      });
    }
  } else {
    data = await callGeminiEndpoint({
      apiKey,
      model,
      body: baseBody,
    });
  }

  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts.map((p) => p.text || '').join('\n').trim();

  const groundingChunks = candidate?.groundingMetadata?.groundingChunks || [];
  const sources = groundingChunks
    .filter((c) => c?.web?.uri)
    .map((c) => ({
      title: c.web.title || c.web.uri,
      uri: c.web.uri,
    }));

  if (!text) {
    throw new Error('O modelo não retornou resposta. Tente reformular sua pergunta.');
  }

  return {
    text,
    sources,
  };
}

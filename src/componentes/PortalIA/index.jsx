import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Paperclip,
  Send,
  Mic,
  MicOff,
  Sparkles,
  Maximize2,
  Minimize2,
  Settings,
  Trash2,
  Copy,
  Check,
  Play,
  Globe,
  Database,
  Code2,
  FileText,
  FileCode,
  KeyRound,
  ExternalLink,
  AlertCircle,
  Loader2,
  BookOpen,
  Download,
  Upload,
  MessageSquareText,
  ShieldCheck
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import api from '../../services/api';
import {
  enviarParaGemini,
  getGeminiApiKey,
  saveGeminiApiKey,
  getGeminiModel,
  saveGeminiModel,
  getCustomFiscalRules,
  saveCustomFiscalRules
} from '../../services/geminiIA';
import { SCHEMA_PORTAL_INFO, SCHEMA_MERCADOS_INFO } from '../../data/schemasIA';

const MODOS = [
  { id: 'todos', label: 'Tudo', title: 'Portal + Mercados + Delphi + Fiscal' },
  { id: 'portal', label: 'SQL Portal', title: `Banco Operacional Portal (${SCHEMA_PORTAL_INFO.tabelas} tabelas)` },
  { id: 'mercados', label: 'SQL Mercados', title: `Banco Mercados (${SCHEMA_MERCADOS_INFO.tabelas} tabelas)` },
  { id: 'delphi', label: 'Delphi / FB 2.5', title: 'Erros Delphi 10.2.3 Tokyo & Firebird 2.5' },
  { id: 'fiscal', label: 'Fiscal / SPED', title: 'NF-e/NFC-e (CRT Simples e Normal), NTs, IBS/CBS, CST e SPED' },
];

const CRT_OPCOES = [
  { id: '', label: 'Todos CRTs', title: 'Simples Nacional (CRT 1/2/4) e Regime Normal (CRT 3)' },
  { id: 'simples', label: 'Simples Nacional (CRT 1)', title: 'Focar em CSOSN, CRT 1/2/4 e NFC-e/NF-e do Simples' },
  { id: 'normal', label: 'Regime Normal (CRT 3)', title: 'Focar em CST ICMS, Lucro Presumido/Real, ST, FCP e DIFAL' },
];

const SUGESTOES_GERAIS = [
  {
    modo: 'portal',
    texto: 'Crie um SELECT Firebird 2.5 de clientes com boletos em aberto há mais de 5 dias no Operacional Portal.',
  },
  {
    modo: 'mercados',
    texto: 'No banco Mercados, como montar um SELECT de vendas por produto com NCM e CST no mês atual?',
  },
  {
    modo: 'delphi',
    texto: 'Como resolver erro de acentuação / E2003 ou Access Violation no Delphi 10.2.3 com FireDAC e Firebird 2.5?',
  },
  {
    modo: 'fiscal',
    texto: 'Cliente deu Rejeição 590 ou 591 (CST vs CSOSN) na NF-e/NFC-e. Como diagnosticar pelo CRT e orientar o cliente?',
  },
];

const SUGESTOES_FISCAIS = [
  {
    crt: 'simples',
    texto: 'Rejeição 590/591 (CSOSN vs CST incompatível com o CRT): como conferir no sistema e orientar o cliente?',
  },
  {
    crt: 'simples',
    texto: 'Principais erros na emissão de NFC-e (Mod. 65) no Simples Nacional (CRT 1): CFOP 5102/5405, CSOSN 102/500, CEST e CSC.',
  },
  {
    crt: 'normal',
    texto: 'Como orientar cliente CRT 3 (Regime Normal) sobre CST 00, 20, 60, FCP e DIFAL (Rejeição 694) na NF-e?',
  },
  {
    crt: '',
    texto: 'Quero auditar um XML de NF-e/NFC-e ou analisar as tags de IBS/CBS e CST da Reforma Tributária.',
  },
];

function normalizarDataset(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object' && Object.keys(data).length > 0) return [data];
  return [];
}

function isSafeSelectSQL(sqlText) {
  const clean = String(sqlText || '')
    .replace(/--.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .trim()
    .toUpperCase();
  if (!clean) return false;
  if (!clean.startsWith('SELECT') && !clean.startsWith('WITH')) return false;
  if (/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|EXECUTE|GRANT|REVOKE)\b/.test(clean)) {
    return false;
  }
  return true;
}

function extractClientOrientation(content) {
  if (!content) return '';
  const regex = /(?:^|\n)(?:#{1,4}\s*|\*\*)?(?:💬\s*)?Orienta[cç][aã]o\s+Pronta\s+para\s+o\s+Cliente[^\n]*\n+([\s\S]*?)(?=\n#{1,3}\s|$)/i;
  const match = String(content).match(regex);
  if (!match || !match[1]) return '';
  return match[1]
    .replace(/\*\*([^*\n]+)\*\*/g, '*$1*')
    .replace(/`/g, '')
    .trim();
}

function CodeBlockWithActions({ className, children, inline }) {
  const [copiado, setCopiado] = useState(false);
  const [executando, setExecutando] = useState(false);
  const [resultadoSQL, setResultadoSQL] = useState(null);
  const [erroSQL, setErroSQL] = useState('');

  const codeText = String(children || '').replace(/\n$/, '');
  const langMatch = /language-(\w+)/.exec(className || '');
  const lang = langMatch ? langMatch[1].toLowerCase() : '';
  const ehSQL = lang === 'sql' || isSafeSelectSQL(codeText);
  const podeTestarSelect = ehSQL && isSafeSelectSQL(codeText);

  if (inline) {
    return (
      <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700/70 text-indigo-700 dark:text-indigo-300 font-mono text-[11px]">
        {children}
      </code>
    );
  }

  async function copiarCodigo() {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function testarSelectPortal() {
    setExecutando(true);
    setErroSQL('');
    setResultadoSQL(null);
    try {
      const sqlLimpo = codeText.replace(/;\s*$/, '');
      const res = await api.post('/v1/dataset', { sql: sqlLimpo });
      const rows = normalizarDataset(res.data);
      setResultadoSQL(rows);
    } catch (err) {
      setErroSQL(err.response?.data?.message || err.message || 'Erro ao executar SELECT no servidor.');
    } finally {
      setExecutando(false);
    }
  }

  return (
    <div className="my-2 rounded-xl overflow-hidden border border-slate-700/60 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-900 border-b border-slate-800 text-[11px]">
        <span className="font-mono uppercase text-slate-400">{lang || 'código'}</span>
        <div className="flex items-center gap-1.5">
          {podeTestarSelect && (
            <button
              type="button"
              onClick={testarSelectPortal}
              disabled={executando}
              title="Executar este SELECT somente-leitura no banco Operacional Portal"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer disabled:opacity-50"
            >
              {executando ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Play className="w-3 h-3" />
              )}
              <span>Testar SELECT</span>
            </button>
          )}
          <button
            type="button"
            onClick={copiarCodigo}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
          >
            {copiado ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            <span>{copiado ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>
      </div>

      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed m-0">
        <code>{codeText}</code>
      </pre>

      {erroSQL && (
        <div className="px-3 py-2 bg-rose-950/70 border-t border-rose-800/60 text-rose-300 text-[11px] flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{erroSQL}</span>
        </div>
      )}

      {resultadoSQL !== null && (
        <div className="border-t border-slate-800 bg-slate-900/90 p-2.5">
          <div className="text-[11px] text-emerald-400 font-semibold mb-1.5">
            Resultado: {resultadoSQL.length} registro(s) encontrado(s)
            {resultadoSQL.length > 30 ? ' (exibindo os primeiros 30)' : ''}
          </div>
          {resultadoSQL.length > 0 && (
            <div className="overflow-x-auto max-h-48 overflow-y-auto rounded border border-slate-800">
              <table className="w-full text-left border-collapse text-[11px] font-mono">
                <thead className="bg-slate-800 text-slate-300 sticky top-0">
                  <tr>
                    {Object.keys(resultadoSQL[0]).map((col) => (
                      <th key={col} className="px-2 py-1 border-b border-slate-700 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {resultadoSQL.slice(0, 30).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-800/40">
                      {Object.keys(resultadoSQL[0]).map((col) => (
                        <td key={col} className="px-2 py-1 text-slate-300 whitespace-nowrap max-w-[220px] truncate">
                          {row[col] !== null && row[col] !== undefined ? String(row[col]) : 'NULL'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const PortalIA = ({ isOpen, onClose }) => {
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState([]);
  const [modo, setModo] = useState('todos');
  const [crtFoco, setCrtFoco] = useState('');
  const [expandido, setExpandido] = useState(false);
  const [mostrarConfig, setMostrarConfig] = useState(false);
  const [abaConfig, setAbaConfig] = useState('api'); // 'api' | 'treinamento'
  const [apiKeyInput, setApiKeyInput] = useState(() => getGeminiApiKey());
  const [modeloSelecionado, setModeloSelecionado] = useState(() => getGeminiModel());
  const [regrasCustomizadas, setRegrasCustomizadas] = useState(() => getCustomFiscalRules());
  const [regrasSalvasFeedback, setRegrasSalvasFeedback] = useState(false);
  const [erroImportRegras, setErroImportRegras] = useState('');
  const [usarBuscaWeb, setUsarBuscaWeb] = useState(true);
  const [hasKey, setHasKey] = useState(() => Boolean(getGeminiApiKey()));
  const [anexo, setAnexo] = useState(null);
  const [ouvindo, setOuvindo] = useState(false);
  const [copiedClientId, setCopiedClientId] = useState(null);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const importRulesInputRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      const currentKey = getGeminiApiKey();
      setHasKey(Boolean(currentKey));
      if (currentKey && !apiKeyInput) {
        setApiKeyInput(currentKey);
      }
    }
  }, [isOpen, apiKeyInput]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, loading]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  function salvarConfiguracoes(e) {
    if (e) e.preventDefault();
    saveGeminiApiKey(apiKeyInput);
    saveGeminiModel(modeloSelecionado);
    setHasKey(Boolean(apiKeyInput.trim() || import.meta.env.VITE_GEMINI_API_KEY));
    setMostrarConfig(false);
  }

  function salvarRegrasTreinamento() {
    saveCustomFiscalRules(regrasCustomizadas);
    setErroImportRegras('');
    setRegrasSalvasFeedback(true);
    setTimeout(() => setRegrasSalvasFeedback(false), 2200);
  }

  function exportarRegrasJSON() {
    const payload = {
      sistema: 'PortalIA — Regras Fiscais Customizadas',
      updatedAt: new Date().toISOString(),
      regras: regrasCustomizadas || '',
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'portal_ia_regras_fiscais.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function importarRegrasJSON(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';
    setErroImportRegras('');

    const reader = new FileReader();
    reader.onload = (evt) => {
      const raw = String(evt.target?.result || '').trim();
      if (!raw) {
        setErroImportRegras('O arquivo selecionado está vazio.');
        return;
      }
      try {
        let novoTexto = raw;
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(raw);
          if (typeof parsed === 'string') {
            novoTexto = parsed;
          } else if (typeof parsed?.regras === 'string') {
            novoTexto = parsed.regras;
          } else if (Array.isArray(parsed)) {
            novoTexto = parsed.map((item) => (typeof item === 'string' ? item : JSON.stringify(item))).join('\n');
          } else {
            throw new Error('JSON inválido: esperado campo "regras".');
          }
        }
        setRegrasCustomizadas(novoTexto);
        saveCustomFiscalRules(novoTexto);
        setRegrasSalvasFeedback(true);
        setTimeout(() => setRegrasSalvasFeedback(false), 2200);
      } catch (err) {
        setErroImportRegras(err.message || 'Falha ao importar regras.');
      }
    };
    reader.readAsText(file, 'UTF-8');
  }

  async function copiarOrientacaoCliente(msgId, textoCliente) {
    if (!textoCliente) return;
    try {
      await navigator.clipboard.writeText(textoCliente);
      setCopiedClientId(msgId);
      setTimeout(() => {
        setCopiedClientId((curr) => (curr === msgId ? null : curr));
      }, 2000);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleSendMessage(textoCustom, modoCustom, crtCustom) {
    const textoEnviar = (textoCustom !== undefined ? textoCustom : message).trim();
    const modoAtual = modoCustom !== undefined ? modoCustom : modo;
    const crtAtual = crtCustom !== undefined ? crtCustom : crtFoco;
    if (!textoEnviar && !anexo) return;

    if (!getGeminiApiKey()) {
      setAbaConfig('api');
      setMostrarConfig(true);
      return;
    }

    const userMsgId = Date.now();
    const ehXmlAnexo = anexo?.kind === 'text' && String(anexo.name || '').toLowerCase().endsWith('.xml');
    const displayUserContent = anexo
      ? `${anexo.kind === 'image' ? '🖼️' : ehXmlAnexo ? '🧾' : '📄'} **${anexo.name}**\n\n${textoEnviar || (ehXmlAnexo ? 'Auditar este XML de NF-e/NFC-e.' : 'Analise este anexo.')}`
      : textoEnviar;

    const historicoAntes = [...chatHistory];
    const anexoParaEnviar = anexo;

    setChatHistory((prev) => [
      ...prev,
      {
        id: userMsgId,
        type: 'user',
        content: displayUserContent,
        rawText: textoEnviar || `Anexo: ${anexo?.name}`,
      },
    ]);

    if (textoCustom === undefined) setMessage('');
    setAnexo(null);
    setLoading(true);

    try {
      const resposta = await enviarParaGemini({
        history: historicoAntes,
        userText: textoEnviar,
        attachment: anexoParaEnviar,
        modo: modoAtual,
        crtFoco: crtAtual,
        usarBuscaWeb,
      });

      setChatHistory((prev) => [
        ...prev,
        {
          id: userMsgId + 1,
          type: 'assistant',
          content: resposta.text,
          rawText: resposta.text,
          sources: resposta.sources || [],
        },
      ]);
    } catch (err) {
      let msgErro = err.message || 'Ocorreu um erro ao consultar a IA.';
      if (msgErro === 'NO_API_KEY') {
        msgErro = 'Nenhuma chave da API Gemini configurada. Clique na engrenagem acima para informar sua chave gratuita do Google AI Studio.';
        setAbaConfig('api');
        setMostrarConfig(true);
      }
      setChatHistory((prev) => [
        ...prev,
        {
          id: userMsgId + 1,
          type: 'assistant',
          content: `⚠️ **Erro:** ${msgErro}`,
          rawText: msgErro,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleFileUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = '';

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const dataUrl = String(evt.target?.result || '');
        const base64Data = dataUrl.split(',')[1] || '';
        setAnexo({
          kind: 'image',
          name: file.name,
          mimeType: file.type || 'image/png',
          base64Data,
          previewUrl: dataUrl,
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    // Arquivos texto: SPED (.txt), XML, SQL, PAS, LOG, CSV, JSON
    const ehXML = file.name.toLowerCase().endsWith('.xml') || file.name.toLowerCase().endsWith('.json');
    const reader = new FileReader();
    reader.onload = (evt) => {
      let text = String(evt.target?.result || '');
      const limiteChars = 60000;
      if (text.length > limiteChars) {
        text =
          text.slice(0, limiteChars) +
          `\n\n[... arquivo truncado em ${limiteChars} caracteres de ${text.length} totais ...]`;
      }
      setAnexo({
        kind: 'text',
        name: file.name,
        isXml: file.name.toLowerCase().endsWith('.xml'),
        textContent: text,
      });
    };
    // XML geralmente usa UTF-8; SPED e fontes Delphi costumam usar ANSI/ISO-8859-1
    reader.readAsText(file, ehXML ? 'UTF-8' : 'ISO-8859-1');
  }

  function toggleMicrofone() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return;
    }
    if (ouvindo && recognitionRef.current) {
      recognitionRef.current.stop();
      setOuvindo(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setMessage((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onend = () => setOuvindo(false);
    recognition.onerror = () => setOuvindo(false);
    recognitionRef.current = recognition;
    setOuvindo(true);
    recognition.start();
  }

  if (!isOpen) return null;

  const regrasAtivas = Boolean(regrasCustomizadas.trim());

  return (
    <div
      className={`fixed z-50 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl overflow-hidden transition-all duration-200 ${
        expandido
          ? 'bottom-4 right-4 left-4 sm:left-auto sm:w-[90vw] max-w-4xl h-[85vh]'
          : 'bottom-6 right-4 sm:right-6 w-[calc(100vw-2rem)] sm:w-[460px] h-[640px] max-h-[85vh]'
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                PortalIA — Assistente Técnico
              </h2>
              {regrasAtivas && (
                <span
                  title="Regras fiscais customizadas da equipe ativas"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[9px] font-semibold shrink-0"
                >
                  <ShieldCheck className="w-2.5 h-2.5" />
                  Treinada
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Firebird 2.5 • Delphi 10.2.3 • NF-e/NFC-e (CRT) &amp; SPED
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setUsarBuscaWeb((v) => !v)}
            title={usarBuscaWeb ? 'Busca Web (Google) ativada para NTs/IBS/CBS' : 'Busca Web desativada'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              usarBuscaWeb
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400'
                : 'text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Globe className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setChatHistory([])}
            title="Limpar conversa"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (!hasKey) setAbaConfig('api');
              setMostrarConfig((v) => !v);
            }}
            title="Configurar Chave API e Treinamento Fiscal da Empresa"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              mostrarConfig || !hasKey
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
                : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setExpandido((v) => !v)}
            title={expandido ? 'Restaurar tamanho' : 'Expandir janela'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {expandido ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Seletor de Foco / Contexto */}
      <div className="px-3 py-2 bg-slate-50/50 dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto scrollbar-thin">
        {MODOS.map((m) => (
          <button
            key={m.id}
            type="button"
            title={m.title}
            onClick={() => setModo(m.id)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
              modo === m.id
                ? 'bg-indigo-600 text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Barra de Atalhos Fiscais por CRT (exibida no modo Fiscal / SPED) */}
      {modo === 'fiscal' && (
        <div className="px-3 py-1.5 bg-indigo-50/50 dark:bg-indigo-950/20 border-b border-indigo-100 dark:border-indigo-900/40 flex items-center justify-between gap-2 overflow-x-auto scrollbar-thin">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 whitespace-nowrap">
              Regime:
            </span>
            {CRT_OPCOES.map((opt) => (
              <button
                key={opt.id || 'all'}
                type="button"
                title={opt.title}
                onClick={() => setCrtFoco(opt.id)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  crtFoco === opt.id
                    ? 'bg-indigo-600 text-white shadow-2xs'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700 hover:border-indigo-300'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setAbaConfig('treinamento');
              setMostrarConfig(true);
            }}
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
            title="Adicionar regras e soluções personalizadas da equipe"
          >
            <BookOpen className="w-3 h-3" />
            <span>Treinar Regras</span>
          </button>
        </div>
      )}

      {/* Painel de Configuração (API + Treinamento Fiscal) */}
      {(mostrarConfig || !hasKey) && (
        <div className="p-3.5 bg-amber-50/80 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 flex flex-col gap-2.5 text-xs">
          {/* Abas da Engrenagem */}
          <div className="flex items-center justify-between gap-2 border-b border-amber-200/70 dark:border-amber-900/40 pb-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAbaConfig('api')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  abaConfig === 'api' || !hasKey
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white/70 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-white'
                }`}
              >
                <KeyRound className="w-3 h-3" />
                <span>Chave Gemini</span>
              </button>
              <button
                type="button"
                onClick={() => setAbaConfig('treinamento')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                  abaConfig === 'treinamento' && hasKey
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white/70 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-white'
                }`}
              >
                <BookOpen className="w-3 h-3" />
                <span>Treinar IA (Regras Fiscais)</span>
              </button>
            </div>
            {hasKey && (
              <button
                type="button"
                onClick={() => setMostrarConfig(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 rounded cursor-pointer"
                title="Fechar painel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {abaConfig === 'api' || !hasKey ? (
            <form onSubmit={salvarConfiguracoes} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-amber-800 dark:text-amber-300">
                  Configuração Gemini (Plano Gratuito)
                </span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  <span>Gerar Chave Grátis</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder="Cole sua Gemini API Key (AIza...)"
                  className="flex-1 h-8 px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <select
                  value={modeloSelecionado}
                  onChange={(e) => setModeloSelecionado(e.target.value)}
                  className="h-8 px-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Recomendado)</option>
                  <option value="gemini-2.5-flash-lite">gemini-2.5-flash-lite (Mais cota grátis)</option>
                  <option value="gemini-2.0-flash">gemini-2.0-flash</option>
                </select>
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer transition-colors"
                >
                  Salvar
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-amber-900 dark:text-amber-200">
                  Regras Fiscais da Empresa (Aprendizado Contínuo)
                </span>
                {regrasSalvasFeedback && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <Check className="w-3.5 h-3.5" />
                    Regras salvas!
                  </span>
                )}
              </div>
              <textarea
                rows={4}
                value={regrasCustomizadas}
                onChange={(e) => setRegrasCustomizadas(e.target.value)}
                placeholder="Ex: Em MS, para clientes CRT 1 usando CSOSN 500, sempre conferir PRO_CEST preenchido. Se der erro de CSC, orientar o cliente a verificar o ID CSC na SEFAZ/MS..."
                className="w-full p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-xs leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-y"
              />
              {erroImportRegras && (
                <span className="text-[11px] text-rose-600 dark:text-rose-400">
                  {erroImportRegras}
                </span>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <input
                    ref={importRulesInputRef}
                    type="file"
                    accept=".json,.txt"
                    onChange={importarRegrasJSON}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={exportarRegrasJSON}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Exportar JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => importRulesInputRef.current?.click()}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 text-[11px] font-medium cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    <span>Importar JSON</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={salvarRegrasTreinamento}
                  className="h-7 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  Salvar Regras
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Área de Mensagens */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 scrollbar-thin bg-white dark:bg-slate-900">
        {chatHistory.length === 0 ? (
          <div className="h-full flex flex-col justify-center items-center text-center px-2 py-4 space-y-4">
            <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/50">
              {modo === 'fiscal' ? <ShieldCheck className="w-7 h-7" /> : <Database className="w-7 h-7" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {modo === 'fiscal' ? 'Especialista Fiscal NF-e / NFC-e' : 'Bem-vindo à PortalIA!'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                {modo === 'fiscal'
                  ? 'Treinada para regimes Simples Nacional (CRT 1/2/4) e Regime Normal (CRT 3), rejeições SEFAZ, auditoria de XML e orientação ao cliente.'
                  : <>Treinada com os schemas do <strong>Operacional Portal</strong> ({SCHEMA_PORTAL_INFO.tabelas} tabelas) e <strong>Mercados</strong> ({SCHEMA_MERCADOS_INFO.tabelas} tabelas), Delphi 10.2.3, Firebird 2.5 e Fiscal/SPED.</>}
              </p>
            </div>

            <div className="w-full space-y-1.5 text-left">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 block px-1">
                {modo === 'fiscal' ? 'Consultas fiscais rápidas' : 'Sugestões rápidas'}
              </span>
              {modo === 'fiscal'
                ? SUGESTOES_FISCAIS.map((sug, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCrtFoco(sug.crt);
                        if (sug.texto.includes('auditar um XML')) {
                          fileInputRef.current?.click();
                        } else {
                          handleSendMessage(sug.texto, 'fiscal', sug.crt);
                        }
                      }}
                      className="w-full text-left p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 hover:border-indigo-200 dark:hover:border-indigo-800 text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer flex items-start gap-2"
                    >
                      <FileCode className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{sug.texto}</span>
                    </button>
                  ))
                : SUGESTOES_GERAIS.map((sug, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setModo(sug.modo);
                        handleSendMessage(sug.texto, sug.modo);
                      }}
                      className="w-full text-left p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/30 hover:border-indigo-200 dark:hover:border-indigo-800 text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer flex items-start gap-2"
                    >
                      <Code2 className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                      <span>{sug.texto}</span>
                    </button>
                  ))}
            </div>
          </div>
        ) : (
          chatHistory.map((msg) => {
            const orientacaoCliente =
              msg.type === 'assistant' ? extractClientOrientation(msg.content) : '';
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.type === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.type === 'user'
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-bl-sm border border-slate-200/60 dark:border-slate-700/60'
                  }`}
                >
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ node, inline, className, children, ...props }) {
                        return (
                          <CodeBlockWithActions
                            inline={inline}
                            className={className}
                            {...props}
                          >
                            {children}
                          </CodeBlockWithActions>
                        );
                      },
                      p({ children }) {
                        return <p className="mb-1.5 last:mb-0">{children}</p>;
                      },
                      ul({ children }) {
                        return <ul className="list-disc pl-4 mb-1.5 space-y-0.5">{children}</ul>;
                      },
                      ol({ children }) {
                        return <ol className="list-decimal pl-4 mb-1.5 space-y-0.5">{children}</ol>;
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>

                  {orientacaoCliente && (
                    <div className="mt-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => copiarOrientacaoCliente(msg.id, orientacaoCliente)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors cursor-pointer shadow-2xs"
                      >
                        {copiedClientId === msg.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <MessageSquareText className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedClientId === msg.id
                            ? 'Orientação Copiada!'
                            : 'Copiar Orientação p/ Cliente'}
                        </span>
                      </button>
                    </div>
                  )}

                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap gap-1.5">
                      {msg.sources.slice(0, 4).map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline max-w-[200px] truncate"
                        >
                          <Globe className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex items-start">
            <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
              <span>Analisando e formulando resposta...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Preview de Anexo */}
      {anexo && (
        <div className="px-3 py-2 bg-indigo-50/70 dark:bg-indigo-950/30 border-t border-indigo-100 dark:border-indigo-900/40 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {anexo.kind === 'image' ? (
              <img
                src={anexo.previewUrl}
                alt={anexo.name}
                className="w-8 h-8 rounded object-cover border border-indigo-200 dark:border-indigo-800 shrink-0"
              />
            ) : anexo.isXml ? (
              <FileCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            )}
            <div className="min-w-0 flex flex-col">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {anexo.name}
                </span>
                {anexo.isXml && (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-semibold shrink-0">
                    XML Fiscal
                  </span>
                )}
              </div>
              {anexo.isXml && (
                <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  Auditoria automática de CRT/CST/CSOSN/CFOP/NCM ao enviar
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAnexo(null)}
            className="p-1 rounded text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
            title="Remover anexo"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Input Area */}
      <div className="p-3 bg-slate-50/80 dark:bg-slate-950/70 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          onChange={handleFileUpload}
          accept="image/*,.txt,.sql,.xml,.log,.pas,.dfm,.csv,.json"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="Anexar imagem/print ou arquivo (XML NF-e/NFC-e, SPED .txt, .sql, .log, .pas)"
          className="p-2 rounded-xl text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          aria-label="Anexar arquivo"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <div className="flex-1 flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 gap-2 focus-within:ring-2 focus-within:ring-indigo-500">
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              modo === 'fiscal'
                ? 'Cole o erro/rejeição SEFAZ ou anexe um XML NF-e/NFC-e...'
                : 'Pergunte sobre NF-e/NFC-e, CRT, SQL, Delphi, SPED...'
            }
            className="flex-1 bg-transparent border-none outline-none text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
              }
            }}
          />
          <button
            type="button"
            onClick={toggleMicrofone}
            aria-label="Microfone"
            title="Falar mensagem"
            className={`p-1 rounded-lg transition-colors cursor-pointer ${
              ouvindo
                ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/50 animate-pulse'
                : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
            }`}
          >
            {ouvindo ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        </div>

        <button
          type="button"
          aria-label="Enviar mensagem"
          onClick={() => handleSendMessage()}
          disabled={loading || (!message.trim() && !anexo)}
          className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default PortalIA;

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Send,
  Mail,
  MessageCircle,
  Printer,
  FileText,
  CheckCircle2,
  Clock,
  AlertTriangle,
  RefreshCw,
  Power,
  Settings,
  Search,
  ExternalLink,
  Copy,
  Check,
  Edit3,
  CheckCheck,
  XCircle,
  Eye,
  Bot,
  Wifi,
  WifiOff,
  X,
  QrCode,
  Cloud,
  LogOut,
  RotateCcw,
  Smartphone
} from 'lucide-react';
import yaqrcode from 'yaqrcode';

import api from '../../services/api';
import Button from '../../componentes/Button';
import Badge from '../../componentes/Badge';
import Modal from '../../componentes/Modal';
import Input, { Textarea } from '../../componentes/Input';
import swal from '@/lib/feedback';
import { useUsuario } from '../../context/UsuarioContext';

const DEFAULT_MSG_MENSALIDADE = `Olá, {SAUDACAO}! *{CLIENTE}*

Sua mensalidade do Sistema Gerenciador PORTAL.COM já está fechada!

Para facilitar a sua vida, anexamos o boleto referente à duplicata {DUPLICATA} no valor de *R$ {VALOR}*, com vencimento em *{VENCIMENTO}*, que poderá ser pago até o vencimento no seu internet banking, em lotéricas, agências bancárias ou caixas eletrônicos.
Vale lembrar que não aceitamos pagamentos em cheque. Se você tiver o DDA (Débito Direto Autorizado) cadastrado em seu banco, poderá consultar, agendar e pagar este boleto utilizando esse serviço. Após o pagamento, basta aguardar — devido ao tempo de processamento bancário, podemos levar até 3 dias úteis para reconhecer o pagamento.
{PIX_BLOCO}
Abraços, Equipe PORTAL.COM
sigeportal@gmail.com`;

const DEFAULT_MSG_SEGUNDA_VIA = `Olá, {SAUDACAO}! *{CLIENTE}*

Conforme solicitado, segue em anexo a 2ª via do boleto atualizado (duplicata {DUPLICATA}, valor *R$ {VALOR}*, vencimento *{VENCIMENTO}*) para pagamento.
Caso possua E-mail ou WhatsApp cadastrado em nosso sistema, o mesmo também fica registrado por lá.
{PIX_BLOCO}
Abraços, Equipe PORTAL.COM
sigeportal@gmail.com`;

function normalizarDataset(data) {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (typeof data === 'object' && Object.keys(data).length > 0) return [data];
  return [];
}

function sqlStr(value) {
  if (value === null || value === undefined) return 'NULL';
  const s = String(value).replace(/'/g, "''");
  return `'${s}'`;
}

function sqlNum(value, fallback = 'NULL') {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? String(n) : fallback;
}

async function queryDataset(sql) {
  const res = await api.post('/v1/dataset', { sql });
  return normalizarDataset(res.data);
}

async function execDataset(sql) {
  if (/\bSELECT\b/i.test(sql)) {
    throw new Error('SQL de escrita não pode conter SELECT no /v1/dataset');
  }
  return api.post('/v1/dataset', { sql });
}

async function nextGenId(generatorName) {
  const rows = await queryDataset(`SELECT GEN_ID(${generatorName}, 1) AS ID FROM RDB$DATABASE`);
  return Number(rows[0]?.ID ?? rows[0]?.id ?? 0);
}

function getMesAtualISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatarMoedaBR(valor) {
  return (parseFloat(valor) || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatarDataBR(valor) {
  if (!valor) return '-';
  if (typeof valor === 'string') {
    const limpa = valor.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(limpa)) {
      const [ano, mes, dia] = limpa.substring(0, 10).split('-');
      return `${dia}/${mes}/${ano}`;
    }
    if (/^\d{2}\/\d{2}\/\d{4}/.test(limpa)) {
      return limpa.substring(0, 10);
    }
  }
  const d = new Date(valor);
  return isNaN(d.getTime()) ? String(valor) : d.toLocaleDateString('pt-BR');
}

function formatarDataHoraCurta(valor) {
  if (!valor) return '';
  const s = String(valor);
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) {
    const dia = s.slice(8, 10);
    const mes = s.slice(5, 7);
    const hora = s.slice(11, 16);
    return `${dia}/${mes} ${hora}`;
  }
  return s;
}

function getSaudacaoHorario() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'bom dia';
  if (h >= 12 && h < 18) return 'boa tarde';
  return 'boa noite';
}

function normalizarTelefoneWhatsApp(telefone) {
  let digits = String(telefone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length >= 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if (digits.length === 8 || digits.length === 9) {
    digits = `5567${digits}`;
  } else if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    digits = `55${digits}`;
  }
  return digits;
}

function construirMensagemPreview({
  template,
  tipo = 'MENSALIDADE',
  boleto,
  canal = 'WHATS',
}) {
  const base =
    (template && template.trim()) ||
    (tipo === 'SEGUNDA_VIA' ? DEFAULT_MSG_SEGUNDA_VIA : DEFAULT_MSG_MENSALIDADE);

  const emv = String(boleto?.BOL_EMV || '').trim();
  const pixBloco = emv
    ? `\nSe preferir pagar via PIX Copia e Cola, utilize o código abaixo:\n${emv}\n`
    : '';

  let texto = base
    .replace(/\{SAUDACAO\}/gi, getSaudacaoHorario())
    .replace(/\{CLIENTE\}/gi, boleto?.CLI_NOME || 'Cliente')
    .replace(/\{VALOR\}/gi, formatarMoedaBR(boleto?.BOL_VALOR))
    .replace(/\{VENCIMENTO\}/gi, formatarDataBR(boleto?.BOL_VENCIMENTO))
    .replace(/\{DUPLICATA\}/gi, boleto?.BOL_DUPLICATA || '-')
    .replace(/\{PIX_BLOCO\}/gi, pixBloco)
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (canal === 'EMAIL') {
    texto = texto.replace(/\*([^*\n]+)\*/g, '$1');
  }
  return texto;
}

export default function EntregaBoletos() {
  const { login } = useUsuario();

  const [mesAno, setMesAno] = useState(() => getMesAtualISO());
  const [boletos, setBoletos] = useState([]);
  const [configRobo, setConfigRobo] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [enviandoLote, setEnviandoLote] = useState(false);

  const [busca, setBusca] = useState('');
  const [filtroCanal, setFiltroCanal] = useState('TODOS'); // 'TODOS' | 'WHATS' | 'EMAIL' | 'IMPRIMIR' | 'SEM_CANAL'
  const [filtroStatus, setFiltroStatus] = useState('TODOS'); // 'TODOS' | 'PENDENTES' | 'FILA' | 'ENVIADOS' | 'ERRO'

  // Modal Modelos de Mensagem
  const [modalModelosAberto, setModalModelosAberto] = useState(false);
  const [msgMensalidadeEdit, setMsgMensalidadeEdit] = useState('');
  const [msgSegundaViaEdit, setMsgSegundaViaEdit] = useState('');
  const [delayMinEdit, setDelayMinEdit] = useState(15);
  const [delayMaxEdit, setDelayMaxEdit] = useState(25);
  const [salvandoModelos, setSalvandoModelos] = useState(false);

  // Modal Configurar Canal do Cliente
  const [modalCanalAberto, setModalCanalAberto] = useState(false);
  const [boletoEditandoCanal, setBoletoEditandoCanal] = useState(null);
  const [canalForm, setCanalForm] = useState({
    whats: false,
    email: false,
    imprimir: false,
    whatsOverride: '',
    emailOverride: '',
    obs: '',
  });
  const [salvandoCanal, setSalvandoCanal] = useState(false);

  // Modal Prévia / 2ª Via / wa.me
  const [modalPreviewAberto, setModalPreviewAberto] = useState(false);
  const [boletoPreview, setBoletoPreview] = useState(null);
  const [tipoMsgPreview, setTipoMsgPreview] = useState('MENSALIDADE');
  const [canalPreview, setCanalPreview] = useState('WHATS');
  const [destinoPreview, setDestinoPreview] = useState('');
  const [mensagemPreview, setMensagemPreview] = useState('');
  const [copiadoPix, setCopiadoPix] = useState(false);

  // Controles online (QR Code WhatsApp + Sincronização Dropbox)
  const [modalWhatsAberto, setModalWhatsAberto] = useState(false);
  const [enviandoCmdWhats, setEnviandoCmdWhats] = useState(false);
  const [sincronizandoDropbox, setSincronizandoDropbox] = useState(false);

  const carregarDados = useCallback(async (silencioso = false) => {
    if (!silencioso) setCarregando(true);
    try {
      const [anoStr, mesStr] = (mesAno || getMesAtualISO()).split('-');
      const ano = parseInt(anoStr, 10);
      const mes = parseInt(mesStr, 10);
      const ultimoDia = new Date(ano, mes, 0).getDate();
      const dataIni = `${anoStr}-${mesStr}-01`;
      const dataFim = `${anoStr}-${mesStr}-${String(ultimoDia).padStart(2, '0')}`;

      const [cfgRows, boletosRows, pdfRows] = await Promise.all([
        queryDataset(`
          SELECT FIRST 1 BRC_CODIGO, BRC_AUTO_ENVIAR, BRC_DELAY_MIN_SEG, BRC_DELAY_MAX_SEG,
                 BRC_MSG_MENSALIDADE, BRC_MSG_SEGUNDA_VIA, BRC_ROBO_HEARTBEAT,
                 BRC_WHATS_STATUS, BRC_WHATS_NUMERO, BRC_EMAIL_STATUS, BRC_ULTIMA_SYNC_PDF,
                 BRC_WHATS_QR, BRC_WHATS_QR_ATUALIZADO, BRC_CMD_PENDENTE, BRC_CMD_STATUS, BRC_ORIGEM_PDF,
                 DATEDIFF(SECOND FROM BRC_ROBO_HEARTBEAT TO CURRENT_TIMESTAMP) AS SEGS_HEARTBEAT,
                 DATEDIFF(SECOND FROM BRC_WHATS_QR_ATUALIZADO TO CURRENT_TIMESTAMP) AS SEGS_QR
          FROM BOLETO_ROBO_CONFIG
          WHERE BRC_CODIGO = 1
        `).catch(() => []),

        queryDataset(`
          SELECT B.BOL_CODIGO, B.BOL_CLI, B.BOL_VENCIMENTO, B.BOL_VALOR, B.BOL_REC,
                 B.BOL_DUPLICATA, B.BOL_ESTADO, B.BOL_EMV,
                 C.CLI_NOME, C.CLI_CELULAR, C.CLI_FONE, C.CLI_EMAIL,
                 (SELECT FIRST 1 CT.CONT_CODIGO FROM CONTRATOS CT WHERE CT.CONT_CLI = C.CLI_CODIGO AND CT.CONT_ESTADO = 1 ORDER BY CT.CONT_CODIGO DESC) AS CONT_CODIGO,
                 CC.BCC_ENVIA_WHATS, CC.BCC_ENVIA_EMAIL, CC.BCC_IMPRIMIR,
                 CC.BCC_WHATS_OVERRIDE, CC.BCC_EMAIL_OVERRIDE, CC.BCC_OBS,
                 (SELECT FIRST 1 EB.EB_ESTADO FROM ENTREGA_BOLETO EB WHERE EB.EB_REC = B.BOL_REC ORDER BY EB.EB_CODIGO DESC) AS EB_ESTADO,
                 (SELECT FIRST 1 EB.EB_DATA FROM ENTREGA_BOLETO EB WHERE EB.EB_REC = B.BOL_REC ORDER BY EB.EB_CODIGO DESC) AS EB_DATA
          FROM BOLETOS B
          JOIN CLIENTES C ON C.CLI_CODIGO = B.BOL_CLI
          LEFT JOIN BOLETO_CANAL_CLI CC ON CC.BCC_CLI = B.BOL_CLI
          WHERE B.BOL_VENCIMENTO BETWEEN '${dataIni}' AND '${dataFim}'
            AND B.BOL_ESTADO IN ('ABERTO', 'ACEITO')
          ORDER BY C.CLI_NOME ASC, B.BOL_VENCIMENTO ASC
        `),

        queryDataset(`
          SELECT BPA_CODIGO, BPA_CLI, BPA_NOME_ARQUIVO, BPA_CAMINHO_REL, BPA_TAMANHO
          FROM BOLETO_PDF_ARQUIVOS
          WHERE BPA_ANO = ${ano} AND BPA_MES = ${mes}
          ORDER BY BPA_CODIGO ASC
        `).catch(() => []),
      ]);

      setConfigRobo(cfgRows[0] || null);

      const pdfPorCli = new Map();
      pdfRows.forEach((p) => {
        if (p.BPA_CLI) {
          pdfPorCli.set(Number(p.BPA_CLI), p);
        }
      });

      const idsBoletos = boletosRows
        .map((b) => Number(b.BOL_CODIGO))
        .filter((id) => id > 0);

      const filaMapa = new Map();
      if (idsBoletos.length > 0) {
        const filaRows = await queryDataset(`
          SELECT BEF_CODIGO, BEF_BOL, BEF_CANAL, BEF_STATUS, BEF_ERRO, BEF_DESTINO,
                 BEF_CRIADO_EM, BEF_ENVIADO_EM, BEF_TIPO_MSG
          FROM BOLETO_ENVIO_FILA
          WHERE BEF_BOL IN (${idsBoletos.join(',')})
          ORDER BY BEF_CODIGO ASC
        `).catch(() => []);

        filaRows.forEach((f) => {
          const chave = `${Number(f.BEF_BOL)}_${String(f.BEF_CANAL || '').toUpperCase()}`;
          filaMapa.set(chave, f);
        });
      }

      const enriquecidos = boletosRows.map((b) => {
        const cliId = Number(b.BOL_CLI);
        const bolId = Number(b.BOL_CODIGO);
        const pdfInfo = pdfPorCli.get(cliId) || null;
        const envioWhats = filaMapa.get(`${bolId}_WHATS`) || null;
        const envioEmail = filaMapa.get(`${bolId}_EMAIL`) || null;

        const enviaWhats = String(b.BCC_ENVIA_WHATS || '').toUpperCase() === 'S';
        const enviaEmail = String(b.BCC_ENVIA_EMAIL || '').toUpperCase() === 'S';
        const imprimir = String(b.BCC_IMPRIMIR || '').toUpperCase() === 'S';

        const telefoneEfetivo = (b.BCC_WHATS_OVERRIDE || b.CLI_CELULAR || b.CLI_FONE || '').trim();
        const emailEfetivo = (b.BCC_EMAIL_OVERRIDE || b.CLI_EMAIL || '').trim();

        return {
          ...b,
          BOL_CODIGO: bolId,
          BOL_CLI: cliId,
          BOL_VALOR: parseFloat(b.BOL_VALOR || 0) || 0,
          BOL_EMV: String(b.BOL_EMV || '').trim(),
          enviaWhats,
          enviaEmail,
          imprimir,
          semCanal: !enviaWhats && !enviaEmail && !imprimir,
          telefoneEfetivo,
          emailEfetivo,
          pdfInfo,
          envioWhats,
          envioEmail,
          entregueFisico: String(b.EB_ESTADO || '').toUpperCase() === 'S',
        };
      });

      setBoletos(enriquecidos);
    } catch (err) {
      console.error('Erro ao carregar boletos para entrega:', err);
    } finally {
      if (!silencioso) setCarregando(false);
    }
  }, [mesAno]);

  useEffect(() => {
    carregarDados(false);
  }, [carregarDados]);

  // Polling silencioso para atualizar status da fila e heartbeat do robô
  const temItemEmProcessamento = useMemo(
    () =>
      boletos.some(
        (b) =>
          b.envioWhats?.BEF_STATUS === 'FILA' ||
          b.envioWhats?.BEF_STATUS === 'ENVIANDO' ||
          b.envioEmail?.BEF_STATUS === 'FILA' ||
          b.envioEmail?.BEF_STATUS === 'ENVIANDO'
      ),
    [boletos]
  );

  useEffect(() => {
    const intervalo = temItemEmProcessamento ? 6000 : 25000;
    const timer = setInterval(() => {
      carregarDados(true);
    }, intervalo);
    return () => clearInterval(timer);
  }, [temItemEmProcessamento, carregarDados]);

  // Polling rápido (4s) enquanto modal de QR Code / Conexão WhatsApp estiver aberto
  useEffect(() => {
    if (!modalWhatsAberto) return undefined;
    carregarDados(true);
    const timer = setInterval(() => {
      carregarDados(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [modalWhatsAberto, carregarDados]);

  const roboOnline = useMemo(() => {
    if (!configRobo || configRobo.SEGS_HEARTBEAT === null || configRobo.SEGS_HEARTBEAT === undefined) {
      return false;
    }
    return Number(configRobo.SEGS_HEARTBEAT) <= 90;
  }, [configRobo]);

  const origemDropboxApi = useMemo(
    () => String(configRobo?.BRC_ORIGEM_PDF || '').toUpperCase() === 'DROPBOX_API',
    [configRobo?.BRC_ORIGEM_PDF]
  );

  const qrDataUrl = useMemo(() => {
    const rawQr = configRobo?.BRC_WHATS_QR;
    if (!rawQr) return '';
    try {
      return yaqrcode(rawQr, { size: 280 });
    } catch {
      return '';
    }
  }, [configRobo?.BRC_WHATS_QR]);

  const autoEnviarLigado = String(configRobo?.BRC_AUTO_ENVIAR || 'N').toUpperCase() === 'S';

  async function aguardarConclusaoComando(maxTentativas = 15) {
    for (let i = 0; i < maxTentativas; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const rows = await queryDataset(
        `SELECT FIRST 1 BRC_CMD_PENDENTE, BRC_CMD_STATUS FROM BOLETO_ROBO_CONFIG WHERE BRC_CODIGO = 1`
      ).catch(() => []);
      const pend = String(rows[0]?.BRC_CMD_PENDENTE || '').trim();
      if (!pend) {
        return { concluido: true, status: String(rows[0]?.BRC_CMD_STATUS || '').trim() };
      }
    }
    return { concluido: false, status: 'Comando enviado ao robô. Aguarde alguns instantes.' };
  }

  async function solicitarSyncDropbox() {
    if (!roboOnline) {
      swal(
        'Robô offline',
        'O serviço robo-boletos precisa estar online (no servidor portalsoft.net.br) para sincronizar o Dropbox.',
        'warning'
      );
      return;
    }
    setSincronizandoDropbox(true);
    try {
      await execDataset(`
        UPDATE BOLETO_ROBO_CONFIG
        SET BRC_CMD_PENDENTE = 'SYNC_DROPBOX',
            BRC_CMD_STATUS = 'Solicitando sincronização com o Dropbox...'
        WHERE BRC_CODIGO = 1
      `);
      const res = await aguardarConclusaoComando(15);
      await carregarDados(true);
      if (res.concluido && res.status && !/^Erro/i.test(res.status)) {
        swal('Sincronização concluída!', res.status, 'success');
      } else if (res.concluido && /^Erro/i.test(res.status)) {
        swal('Falha na sincronização', res.status, 'error');
      } else {
        swal('Sincronização em andamento', res.status, 'info');
      }
    } catch (err) {
      swal('Erro ao solicitar sincronização', err.message, 'error');
    } finally {
      setSincronizandoDropbox(false);
    }
  }

  async function enviarComandoWhats(comando) {
    if (!roboOnline) {
      swal(
        'Robô offline',
        'Inicie o container robo-boletos no servidor antes de enviar comandos ao WhatsApp.',
        'warning'
      );
      return;
    }

    if (comando === 'WA_DESCONECTAR') {
      const conf = await swal({
        title: 'Desconectar WhatsApp atual?',
        text: 'A sessão atual será encerrada no servidor e um novo QR Code será gerado para você parear outro aparelho.',
        icon: 'warning',
        buttons: ['Cancelar', 'Desconectar e Gerar QR'],
      });
      if (!conf) return;
    }

    setEnviandoCmdWhats(true);
    try {
      await execDataset(`
        UPDATE BOLETO_ROBO_CONFIG
        SET BRC_CMD_PENDENTE = ${sqlStr(comando)},
            BRC_CMD_STATUS = 'Enviando comando para o WhatsApp...'
        WHERE BRC_CODIGO = 1
      `);
      await aguardarConclusaoComando(10);
      await carregarDados(true);
    } catch (err) {
      swal('Erro ao enviar comando WhatsApp', err.message, 'error');
    } finally {
      setEnviandoCmdWhats(false);
    }
  }

  async function alternarAutoEnviar() {
    if (!configRobo) {
      swal('Configuração não encontrada', 'Execute o setup do robô primeiro.', 'warning');
      return;
    }
    const proximo = autoEnviarLigado ? 'N' : 'S';
    try {
      await execDataset(
        `UPDATE BOLETO_ROBO_CONFIG SET BRC_AUTO_ENVIAR = '${proximo}' WHERE BRC_CODIGO = 1`
      );
      setConfigRobo((prev) => ({ ...prev, BRC_AUTO_ENVIAR: proximo }));
      swal(
        proximo === 'S' ? 'Envio Automático LIGADO' : 'Envio Automático DESLIGADO',
        proximo === 'S'
          ? 'Novos boletos gerados pelo financeiro serão enviados automaticamente pelo robô.'
          : 'O robô não enviará boletos novos sozinho; os envios serão feitos manualmente pelo site.',
        'success'
      );
    } catch (err) {
      swal('Erro ao alterar automação', err.message, 'error');
    }
  }

  function abrirModalModelos() {
    setMsgMensalidadeEdit(configRobo?.BRC_MSG_MENSALIDADE || DEFAULT_MSG_MENSALIDADE);
    setMsgSegundaViaEdit(configRobo?.BRC_MSG_SEGUNDA_VIA || DEFAULT_MSG_SEGUNDA_VIA);
    setDelayMinEdit(Number(configRobo?.BRC_DELAY_MIN_SEG || 15));
    setDelayMaxEdit(Number(configRobo?.BRC_DELAY_MAX_SEG || 25));
    setModalModelosAberto(true);
  }

  async function salvarModelos(e) {
    e.preventDefault();
    setSalvandoModelos(true);
    try {
      const dMin = Math.max(5, parseInt(delayMinEdit, 10) || 15);
      const dMax = Math.max(dMin, parseInt(delayMaxEdit, 10) || 25);
      await execDataset(`
        UPDATE BOLETO_ROBO_CONFIG
        SET BRC_MSG_MENSALIDADE = ${sqlStr(msgMensalidadeEdit.slice(0, 3950))},
            BRC_MSG_SEGUNDA_VIA = ${sqlStr(msgSegundaViaEdit.slice(0, 3950))},
            BRC_DELAY_MIN_SEG = ${dMin},
            BRC_DELAY_MAX_SEG = ${dMax}
        WHERE BRC_CODIGO = 1
      `);
      setModalModelosAberto(false);
      await carregarDados(true);
      swal('Modelos salvos!', 'As mensagens e intervalos foram atualizados.', 'success');
    } catch (err) {
      swal('Erro ao salvar modelos', err.message, 'error');
    } finally {
      setSalvandoModelos(false);
    }
  }

  function abrirModalCanal(boleto) {
    setBoletoEditandoCanal(boleto);
    setCanalForm({
      whats: boleto.enviaWhats,
      email: boleto.enviaEmail,
      imprimir: boleto.imprimir,
      whatsOverride: boleto.BCC_WHATS_OVERRIDE || '',
      emailOverride: boleto.BCC_EMAIL_OVERRIDE || '',
      obs: boleto.BCC_OBS || '',
    });
    setModalCanalAberto(true);
  }

  async function salvarCanalCliente(e) {
    e.preventDefault();
    if (!boletoEditandoCanal) return;
    setSalvandoCanal(true);
    try {
      await execDataset(`
        UPDATE OR INSERT INTO BOLETO_CANAL_CLI
          (BCC_CLI, BCC_ENVIA_WHATS, BCC_ENVIA_EMAIL, BCC_IMPRIMIR, BCC_WHATS_OVERRIDE, BCC_EMAIL_OVERRIDE, BCC_OBS, BCC_ATUALIZADO_EM)
        VALUES
          (${Number(boletoEditandoCanal.BOL_CLI)}, '${canalForm.whats ? 'S' : 'N'}', '${canalForm.email ? 'S' : 'N'}', '${canalForm.imprimir ? 'S' : 'N'}', ${canalForm.whatsOverride.trim() ? sqlStr(canalForm.whatsOverride.trim()) : 'NULL'}, ${canalForm.emailOverride.trim() ? sqlStr(canalForm.emailOverride.trim()) : 'NULL'}, ${canalForm.obs.trim() ? sqlStr(canalForm.obs.trim()) : 'NULL'}, CURRENT_TIMESTAMP)
        MATCHING (BCC_CLI)
      `);
      setModalCanalAberto(false);
      await carregarDados(true);
      swal('Canal atualizado!', `Preferências de ${boletoEditandoCanal.CLI_NOME} salvas.`, 'success');
    } catch (err) {
      swal('Erro ao salvar canal', err.message, 'error');
    } finally {
      setSalvandoCanal(false);
    }
  }

  async function enfileirarEnvio({ boleto, canal, destino, mensagem, tipoMsg = 'MENSALIDADE', silencioso = false }) {
    if (!boleto.pdfInfo?.BPA_CAMINHO_REL) {
      if (!silencioso) {
        swal(
          'PDF não encontrado',
          `Ainda não há PDF indexado no Dropbox para ${boleto.CLI_NOME} neste mês.`,
          'warning'
        );
      }
      return false;
    }

    const dest = String(destino || '').trim();
    if (!dest) {
      if (!silencioso) {
        swal(
          canal === 'WHATS' ? 'WhatsApp não cadastrado' : 'E-mail não cadastrado',
          `Informe um ${canal === 'WHATS' ? 'telefone WhatsApp' : 'e-mail'} no cadastro ou clicando em Editar Canal.`,
          'warning'
        );
      }
      return false;
    }

    const msgFinal =
      mensagem ||
      construirMensagemPreview({
        template:
          tipoMsg === 'SEGUNDA_VIA'
            ? configRobo?.BRC_MSG_SEGUNDA_VIA
            : configRobo?.BRC_MSG_MENSALIDADE,
        tipo: tipoMsg,
        boleto,
        canal,
      });

    const befId = await nextGenId('GEN_BOLETO_ENVIO_FILA');
    await execDataset(`
      INSERT INTO BOLETO_ENVIO_FILA
        (BEF_CODIGO, BEF_BOL, BEF_REC, BEF_CLI, BEF_CANAL, BEF_DESTINO, BEF_ARQUIVO_PDF, BEF_MENSAGEM, BEF_STATUS, BEF_TIPO_MSG, BEF_CRIADO_EM, BEF_SOLICITANTE)
      VALUES
        (${befId}, ${Number(boleto.BOL_CODIGO)}, ${sqlNum(boleto.BOL_REC)}, ${Number(boleto.BOL_CLI)}, ${sqlStr(canal)}, ${sqlStr(dest.slice(0, 200))}, ${sqlStr(boleto.pdfInfo.BPA_CAMINHO_REL.slice(0, 300))}, ${sqlStr(msgFinal.slice(0, 3950))}, 'FILA', ${sqlStr(tipoMsg)}, CURRENT_TIMESTAMP, ${sqlStr((login || 'SITE').slice(0, 50))})
    `);

    if (!silencioso) {
      await carregarDados(true);
    }
    return true;
  }

  async function handleDispararIndividual(boleto, canal) {
    const destino = canal === 'WHATS' ? boleto.telefoneEfetivo : boleto.emailEfetivo;
    const statusAtual = canal === 'WHATS' ? boleto.envioWhats?.BEF_STATUS : boleto.envioEmail?.BEF_STATUS;

    if (statusAtual === 'FILA' || statusAtual === 'ENVIANDO') {
      swal('Já está na fila', `Este boleto já está aguardando envio por ${canal}.`, 'info');
      return;
    }

    if (statusAtual === 'ENVIADO') {
      const confirmarReenvio = await swal({
        title: `Reenviar por ${canal === 'WHATS' ? 'WhatsApp' : 'E-mail'}?`,
        text: `Este boleto já foi enviado anteriormente para ${boleto.CLI_NOME}. Deseja colocar na fila novamente?`,
        icon: 'warning',
        buttons: ['Cancelar', 'Reenviar'],
      });
      if (!confirmarReenvio) return;
    }

    try {
      const ok = await enfileirarEnvio({ boleto, canal, destino });
      if (ok && !roboOnline) {
        swal(
          'Adicionado à fila!',
          'O boleto foi colocado na fila. Atenção: o robô local parece offline no momento — inicie o robo-boletos para disparar.',
          'info'
        );
      }
    } catch (err) {
      swal('Erro ao enfileirar envio', err.message, 'error');
    }
  }

  function abrirModalPreview(boleto, canalInicial) {
    const canalDefault =
      canalInicial || (boleto.enviaWhats ? 'WHATS' : boleto.enviaEmail ? 'EMAIL' : 'WHATS');
    const destDefault = canalDefault === 'WHATS' ? boleto.telefoneEfetivo : boleto.emailEfetivo;

    setBoletoPreview(boleto);
    setCanalPreview(canalDefault);
    setTipoMsgPreview('MENSALIDADE');
    setDestinoPreview(destDefault);
    setCopiadoPix(false);
    setMensagemPreview(
      construirMensagemPreview({
        template: configRobo?.BRC_MSG_MENSALIDADE,
        tipo: 'MENSALIDADE',
        boleto,
        canal: canalDefault,
      })
    );
    setModalPreviewAberto(true);
  }

  function atualizarTipoOuCanalPreview(novoTipo, novoCanal) {
    setTipoMsgPreview(novoTipo);
    setCanalPreview(novoCanal);
    if (boletoPreview) {
      setDestinoPreview(
        novoCanal === 'WHATS' ? boletoPreview.telefoneEfetivo : boletoPreview.emailEfetivo
      );
      setMensagemPreview(
        construirMensagemPreview({
          template:
            novoTipo === 'SEGUNDA_VIA'
              ? configRobo?.BRC_MSG_SEGUNDA_VIA
              : configRobo?.BRC_MSG_MENSALIDADE,
          tipo: novoTipo,
          boleto: boletoPreview,
          canal: novoCanal,
        })
      );
    }
  }

  async function enviarPeloRoboDoModal() {
    if (!boletoPreview) return;
    try {
      const ok = await enfileirarEnvio({
        boleto: boletoPreview,
        canal: canalPreview,
        destino: destinoPreview,
        mensagem: mensagemPreview,
        tipoMsg: tipoMsgPreview,
      });
      if (ok) {
        setModalPreviewAberto(false);
        swal(
          'Colocado na fila do robô!',
          roboOnline
            ? `O robô enviará o PDF por ${canalPreview === 'WHATS' ? 'WhatsApp' : 'E-mail'} em instantes.`
            : 'Adicionado à fila. Inicie o robô local (iniciar-robo.bat) para concluir o disparo.',
          'success'
        );
      }
    } catch (err) {
      swal('Erro ao enfileirar', err.message, 'error');
    }
  }

  async function abrirWhatsAppWebBackup() {
    if (!boletoPreview) return;
    const numero = normalizarTelefoneWhatsApp(destinoPreview);
    if (!numero || numero.length < 10) {
      swal('Telefone inválido', 'Informe um número de WhatsApp com DDD.', 'warning');
      return;
    }
    const url = `https://wa.me/${numero}?text=${encodeURIComponent(mensagemPreview)}`;
    window.open(url, '_blank', 'noopener,noreferrer');

    try {
      const befId = await nextGenId('GEN_BOLETO_ENVIO_FILA');
      await execDataset(`
        INSERT INTO BOLETO_ENVIO_FILA
          (BEF_CODIGO, BEF_BOL, BEF_REC, BEF_CLI, BEF_CANAL, BEF_DESTINO, BEF_ARQUIVO_PDF, BEF_MENSAGEM, BEF_STATUS, BEF_TIPO_MSG, BEF_CRIADO_EM, BEF_ENVIADO_EM, BEF_SOLICITANTE)
        VALUES
          (${befId}, ${Number(boletoPreview.BOL_CODIGO)}, ${sqlNum(boletoPreview.BOL_REC)}, ${Number(boletoPreview.BOL_CLI)}, 'WHATS', ${sqlStr(destinoPreview.slice(0, 200))}, ${sqlStr((boletoPreview.pdfInfo?.BPA_CAMINHO_REL || '').slice(0, 300))}, ${sqlStr(mensagemPreview.slice(0, 3950))}, 'ENVIADO', ${sqlStr(tipoMsgPreview)}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ${sqlStr(`${login || 'SITE'}_WAME`.slice(0, 50))})
      `);
      await marcarEntregaFisica(boletoPreview, true);
      setModalPreviewAberto(false);
    } catch (err) {
      console.warn('Aviso ao registrar envio manual wa.me:', err);
    }
  }

  async function marcarEntregaFisica(boleto, silencioso = false) {
    const rec = Number(boleto.BOL_REC);
    if (!rec) {
      if (!silencioso) swal('Boleto sem recebimento vinculado', '', 'info');
      return;
    }
    try {
      const ex = await queryDataset(`SELECT FIRST 1 EB_CODIGO FROM ENTREGA_BOLETO WHERE EB_REC = ${rec}`);
      if (ex.length > 0) {
        await execDataset(`UPDATE ENTREGA_BOLETO SET EB_ESTADO = 'S', EB_DATA = CURRENT_DATE WHERE EB_REC = ${rec}`);
      } else {
        const novoEb = await nextGenId('GEN_EB');
        await execDataset(`
          INSERT INTO ENTREGA_BOLETO (EB_CODIGO, EB_REC, EB_DATA, EB_ESTADO)
          VALUES (${novoEb}, ${rec}, CURRENT_TIMESTAMP, 'S')
        `);
      }
      await carregarDados(true);
      if (!silencioso) {
        swal('Entrega registrada!', `${boleto.CLI_NOME} marcado como entregue.`, 'success');
      }
    } catch (err) {
      if (!silencioso) swal('Erro ao marcar entrega', err.message, 'error');
    }
  }

  // Cálculo de pendências prontas para lote
  const itensLotePendentes = useMemo(() => {
    const tarefas = [];
    boletos.forEach((b) => {
      if (!b.pdfInfo?.BPA_CAMINHO_REL) return;
      if (b.enviaWhats && b.telefoneEfetivo) {
        const stW = b.envioWhats?.BEF_STATUS;
        if (!stW || stW === 'ERRO') {
          tarefas.push({ boleto: b, canal: 'WHATS', destino: b.telefoneEfetivo });
        }
      }
      if (b.enviaEmail && b.emailEfetivo) {
        const stE = b.envioEmail?.BEF_STATUS;
        if (!stE || stE === 'ERRO') {
          tarefas.push({ boleto: b, canal: 'EMAIL', destino: b.emailEfetivo });
        }
      }
    });
    return tarefas;
  }, [boletos]);

  async function dispararLotePendentes() {
    if (itensLotePendentes.length === 0) {
      swal(
        'Nenhum envio pendente em lote',
        'Todos os boletos com PDF pronto e canal WhatsApp/E-mail configurado já foram enviados ou estão na fila.',
        'info'
      );
      return;
    }

    const qtdWhats = itensLotePendentes.filter((t) => t.canal === 'WHATS').length;
    const qtdEmail = itensLotePendentes.filter((t) => t.canal === 'EMAIL').length;

    const confirma = await swal({
      title: 'Enviar boletos pendentes do mês?',
      text: `Serão colocados na fila do robô: ${qtdWhats} envio(s) por WhatsApp e ${qtdEmail} envio(s) por E-mail (com PDF anexado). O robô respeitará o intervalo anti-bloqueio entre mensagens.`,
      icon: 'warning',
      buttons: ['Cancelar', 'Colocar na Fila'],
    });
    if (!confirma) return;

    setEnviandoLote(true);
    let sucessos = 0;
    let erros = 0;

    try {
      const BATCH_SIZE = 5;
      for (let i = 0; i < itensLotePendentes.length; i += BATCH_SIZE) {
        const slice = itensLotePendentes.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          slice.map((t) =>
            enfileirarEnvio({
              boleto: t.boleto,
              canal: t.canal,
              destino: t.destino,
              silencioso: true,
            })
          )
        );
        results.forEach((r) => {
          if (r.status === 'fulfilled' && r.value) sucessos++;
          else erros++;
        });
      }
      await carregarDados(true);
      swal(
        'Lote enfileirado!',
        `${sucessos} envio(s) colocados na fila${erros > 0 ? `, ${erros} falha(s)` : ''}. ${!roboOnline ? 'Atenção: inicie o robô local para iniciar o disparo.' : ''}`,
        sucessos > 0 ? 'success' : 'error'
      );
    } finally {
      setEnviandoLote(false);
    }
  }

  const boletosFiltrados = useMemo(() => {
    const termo = (busca || '').trim().toUpperCase();
    return boletos.filter((b) => {
      if (filtroCanal === 'WHATS' && !b.enviaWhats) return false;
      if (filtroCanal === 'EMAIL' && !b.enviaEmail) return false;
      if (filtroCanal === 'IMPRIMIR' && !b.imprimir) return false;
      if (filtroCanal === 'SEM_CANAL' && !b.semCanal) return false;

      const stW = b.envioWhats?.BEF_STATUS;
      const stE = b.envioEmail?.BEF_STATUS;
      const temErro = stW === 'ERRO' || stE === 'ERRO';
      const naFila = stW === 'FILA' || stW === 'ENVIANDO' || stE === 'FILA' || stE === 'ENVIANDO';
      const enviado =
        (b.enviaWhats ? stW === 'ENVIADO' : false) ||
        (b.enviaEmail ? stE === 'ENVIADO' : false) ||
        b.entregueFisico;

      if (filtroStatus === 'PENDENTES' && (enviado || naFila)) return false;
      if (filtroStatus === 'FILA' && !naFila) return false;
      if (filtroStatus === 'ENVIADOS' && !enviado) return false;
      if (filtroStatus === 'ERRO' && !temErro) return false;

      if (!termo) return true;
      return (
        String(b.CLI_NOME || '').toUpperCase().includes(termo) ||
        String(b.BOL_DUPLICATA || '').toUpperCase().includes(termo) ||
        String(b.CONT_CODIGO || '').toUpperCase().includes(termo) ||
        String(b.emailEfetivo || '').toUpperCase().includes(termo) ||
        String(b.telefoneEfetivo || '').toUpperCase().includes(termo)
      );
    });
  }, [boletos, busca, filtroCanal, filtroStatus]);

  const kpis = useMemo(() => {
    let comPdf = 0;
    let enviados = 0;
    let naFila = 0;
    let apenasImprimir = 0;

    boletos.forEach((b) => {
      if (b.pdfInfo) comPdf++;
      const stW = b.envioWhats?.BEF_STATUS;
      const stE = b.envioEmail?.BEF_STATUS;
      if (stW === 'FILA' || stW === 'ENVIANDO' || stE === 'FILA' || stE === 'ENVIANDO') {
        naFila++;
      }
      if (stW === 'ENVIADO' || stE === 'ENVIADO' || b.entregueFisico) {
        enviados++;
      }
      if (b.imprimir && !b.enviaWhats && !b.enviaEmail) {
        apenasImprimir++;
      }
    });

    return {
      total: boletos.length,
      comPdf,
      enviados,
      naFila,
      apenasImprimir,
    };
  }, [boletos]);

  function renderStatusCanal(label, envioObj) {
    if (!envioObj) {
      return (
        <Badge variant="secondary" size="sm" dot>
          {label}: Pendente
        </Badge>
      );
    }
    const st = String(envioObj.BEF_STATUS || '').toUpperCase();
    if (st === 'ENVIADO') {
      return (
        <Badge variant="success" size="sm" icon={CheckCircle2} title={`Enviado para ${envioObj.BEF_DESTINO || ''}`}>
          {label}: Enviado {formatarDataHoraCurta(envioObj.BEF_ENVIADO_EM)}
        </Badge>
      );
    }
    if (st === 'FILA' || st === 'ENVIANDO') {
      return (
        <Badge variant="indigo" size="sm" icon={Clock}>
          {label}: {st === 'ENVIANDO' ? 'Enviando...' : 'Na Fila'}
        </Badge>
      );
    }
    if (st === 'ERRO') {
      return (
        <Badge variant="destructive" size="sm" icon={XCircle} title={envioObj.BEF_ERRO || 'Erro no envio'}>
          {label}: Erro
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" size="sm">
        {label}: {st}
      </Badge>
    );
  }

  return (
    <>
      {/* Modal Modelos de Mensagem */}
      <Modal
        activate={modalModelosAberto}
        setActivate={setModalModelosAberto}
        className="max-w-3xl w-full"
      >
        <form onSubmit={salvarModelos} className="flex flex-col gap-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 pr-8">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Modelos de Mensagem &amp; Intervalo do Robô
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Variáveis disponíveis: <code className="font-mono">{'{SAUDACAO}'}</code>,{' '}
                <code className="font-mono">{'{CLIENTE}'}</code>,{' '}
                <code className="font-mono">{'{VALOR}'}</code>,{' '}
                <code className="font-mono">{'{VENCIMENTO}'}</code>,{' '}
                <code className="font-mono">{'{DUPLICATA}'}</code>,{' '}
                <code className="font-mono">{'{PIX_BLOCO}'}</code>
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
              Mensagem Padrão — Mensalidade
            </label>
            <Textarea
              rows={7}
              value={msgMensalidadeEdit}
              onChange={(e) => setMsgMensalidadeEdit(e.target.value)}
              className="text-xs leading-relaxed"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
              Mensagem Padrão — 2ª Via Atualizada
            </label>
            <Textarea
              rows={5}
              value={msgSegundaViaEdit}
              onChange={(e) => setMsgSegundaViaEdit(e.target.value)}
              className="text-xs leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-400 mb-1">
                Delay Mínimo WhatsApp (seg)
              </label>
              <Input
                type="number"
                min={5}
                max={120}
                value={delayMinEdit}
                onChange={(e) => setDelayMinEdit(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 dark:text-slate-400 mb-1">
                Delay Máximo WhatsApp (seg)
              </label>
              <Input
                type="number"
                min={5}
                max={180}
                value={delayMaxEdit}
                onChange={(e) => setDelayMaxEdit(e.target.value)}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" nome="Cancelar" onClick={() => setModalModelosAberto(false)} />
            <Button type="submit" variant="indigo" nome={salvandoModelos ? 'Salvando...' : 'Salvar Modelos'} disabled={salvandoModelos} />
          </div>
        </form>
      </Modal>

      {/* Modal Configurar Canal do Cliente */}
      <Modal
        activate={modalCanalAberto}
        setActivate={setModalCanalAberto}
        className="max-w-lg w-full"
      >
        <form onSubmit={salvarCanalCliente} className="flex flex-col gap-4">
          <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 pr-8">
            <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
              <Edit3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Canais de Entrega do Cliente
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {boletoEditandoCanal?.CLI_NOME}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={canalForm.whats}
                onChange={(e) => setCanalForm((p) => ({ ...p, whats: e.target.checked }))}
                className="rounded text-emerald-600"
              />
              <MessageCircle className="w-4 h-4 text-emerald-500" />
              <span>Enviar por WhatsApp</span>
            </label>

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={canalForm.email}
                onChange={(e) => setCanalForm((p) => ({ ...p, email: e.target.checked }))}
                className="rounded text-indigo-600"
              />
              <Mail className="w-4 h-4 text-indigo-500" />
              <span>Enviar por E-mail</span>
            </label>

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-semibold">
              <input
                type="checkbox"
                checked={canalForm.imprimir}
                onChange={(e) => setCanalForm((p) => ({ ...p, imprimir: e.target.checked }))}
                className="rounded text-amber-600"
              />
              <Printer className="w-4 h-4 text-amber-500" />
              <span>Imprimir</span>
            </label>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
              WhatsApp Específico p/ Boleto (opcional — cadastro: {boletoEditandoCanal?.CLI_CELULAR || boletoEditandoCanal?.CLI_FONE || 'vazio'})
            </label>
            <Input
              type="text"
              placeholder="Ex: (67) 99999-9999"
              value={canalForm.whatsOverride}
              onChange={(e) => setCanalForm((p) => ({ ...p, whatsOverride: e.target.value }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
              E-mail Específico p/ Boleto (opcional — cadastro: {boletoEditandoCanal?.CLI_EMAIL || 'vazio'})
            </label>
            <Input
              type="email"
              placeholder="Ex: financeiro@empresa.com.br"
              value={canalForm.emailOverride}
              onChange={(e) => setCanalForm((p) => ({ ...p, emailOverride: e.target.value }))}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
              Observação (ex.: carnê ano todo, vence dia 30)
            </label>
            <Input
              type="text"
              value={canalForm.obs}
              onChange={(e) => setCanalForm((p) => ({ ...p, obs: e.target.value }))}
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" nome="Cancelar" onClick={() => setModalCanalAberto(false)} />
            <Button type="submit" variant="indigo" nome={salvandoCanal ? 'Salvando...' : 'Salvar Canais'} disabled={salvandoCanal} />
          </div>
        </form>
      </Modal>

      {/* Modal Prévia / 2ª Via / wa.me */}
      <Modal
        activate={modalPreviewAberto}
        setActivate={setModalPreviewAberto}
        className="max-w-2xl w-full"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 pr-8">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                <Send className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  Prévia &amp; Envio do Boleto
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {boletoPreview?.CLI_NOME} &bull; Duplicata {boletoPreview?.BOL_DUPLICATA} &bull; R$ {formatarMoedaBR(boletoPreview?.BOL_VALOR)}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => atualizarTipoOuCanalPreview(tipoMsgPreview, 'WHATS')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  canalPreview === 'WHATS'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => atualizarTipoOuCanalPreview(tipoMsgPreview, 'EMAIL')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  canalPreview === 'EMAIL'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                E-mail
              </button>
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => atualizarTipoOuCanalPreview('MENSALIDADE', canalPreview)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  tipoMsgPreview === 'MENSALIDADE'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Mensalidade do Mês
              </button>
              <button
                type="button"
                onClick={() => atualizarTipoOuCanalPreview('SEGUNDA_VIA', canalPreview)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  tipoMsgPreview === 'SEGUNDA_VIA'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                2ª Via Atualizada
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
                {canalPreview === 'WHATS' ? 'Número WhatsApp' : 'E-mail de Destino'}
              </label>
              <Input
                type="text"
                value={destinoPreview}
                onChange={(e) => setDestinoPreview(e.target.value)}
                placeholder={canalPreview === 'WHATS' ? 'Ex: (67) 99999-9999' : 'Ex: cliente@email.com'}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
                PDF do Boleto (Dropbox)
              </label>
              <div className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between text-xs">
                <span className="truncate font-mono text-slate-700 dark:text-slate-300">
                  {boletoPreview?.pdfInfo?.BPA_NOME_ARQUIVO || 'PDF não indexado'}
                </span>
                {boletoPreview?.BOL_EMV && (
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(boletoPreview.BOL_EMV);
                      setCopiadoPix(true);
                      setTimeout(() => setCopiadoPix(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold text-[10px] shrink-0 cursor-pointer"
                  >
                    {copiadoPix ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiadoPix ? 'PIX Copiado' : 'Copiar PIX'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold uppercase text-slate-600 dark:text-slate-400">
              Mensagem Amigável (Editável)
            </label>
            <Textarea
              rows={9}
              value={mensagemPreview}
              onChange={(e) => setMensagemPreview(e.target.value)}
              className="text-xs leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            {canalPreview === 'WHATS' ? (
              <Button
                type="button"
                variant="outline"
                Icon={ExternalLink}
                nome="Abrir WhatsApp Web (wa.me)"
                onClick={abrirWhatsAppWebBackup}
              />
            ) : <div />}

            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" nome="Cancelar" onClick={() => setModalPreviewAberto(false)} />
              <Button
                type="button"
                variant="success"
                Icon={Send}
                nome={
                  canalPreview === 'WHATS'
                    ? 'Enviar PDF pelo Robô (WhatsApp)'
                    : 'Enviar PDF pelo Robô (E-mail)'
                }
                onClick={enviarPeloRoboDoModal}
                disabled={!boletoPreview?.pdfInfo}
              />
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal Conexão WhatsApp / QR Code */}
      <Modal
        activate={modalWhatsAberto}
        setActivate={setModalWhatsAberto}
        className="max-w-lg w-full"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 pr-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Conexão WhatsApp do Robô
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pareamento remoto direto pelo site (atualiza a cada 4s)
                </p>
              </div>
            </div>
            <Badge
              variant={
                configRobo?.BRC_WHATS_STATUS === 'CONECTADO'
                  ? 'success'
                  : configRobo?.BRC_WHATS_STATUS === 'QR_CODE'
                  ? 'indigo'
                  : 'warning'
              }
              size="sm"
            >
              {configRobo?.BRC_WHATS_STATUS || 'DESCONECTADO'}
            </Badge>
          </div>

          {!roboOnline && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Robô Offline:</strong> o serviço <code>robo-boletos</code> não respondeu nos últimos 90 segundos.
                Verifique se o container Docker está ativo em <code>portalsoft.net.br</code>.
              </div>
            </div>
          )}

          {configRobo?.BRC_WHATS_STATUS === 'CONECTADO' ? (
            <div className="p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-col items-center text-center gap-3">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 dark:text-emerald-400" />
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  WhatsApp Conectado e Pronto para Envios
                </div>
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-300 mt-1">
                  Número ativo: {configRobo?.BRC_WHATS_NUMERO || 'Conectado'}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  Icon={RotateCcw}
                  nome={enviandoCmdWhats ? 'Processando...' : 'Reconectar'}
                  onClick={() => enviarComandoWhats('WA_RECONECTAR')}
                  disabled={!roboOnline || enviandoCmdWhats}
                />
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  Icon={LogOut}
                  nome="Desconectar / Trocar Número"
                  onClick={() => enviarComandoWhats('WA_DESCONECTAR')}
                  disabled={!roboOnline || enviandoCmdWhats}
                />
              </div>
            </div>
          ) : configRobo?.BRC_WHATS_STATUS === 'QR_CODE' && qrDataUrl ? (
            <div className="flex flex-col items-center text-center gap-3 py-2">
              <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-sm">
                <img
                  src={qrDataUrl}
                  alt="QR Code WhatsApp"
                  className="w-60 h-60 object-contain"
                />
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300 max-w-sm leading-relaxed">
                No celular da empresa, abra <strong>WhatsApp → Aparelhos conectados → Conectar aparelho</strong> e aponte a câmera para o QR Code acima.
              </div>
              {configRobo?.SEGS_QR !== null && configRobo?.SEGS_QR !== undefined && (
                <span className="text-[11px] font-mono text-slate-400">
                  QR gerado há {Math.max(0, Number(configRobo.SEGS_QR))}s (renova automaticamente se expirar)
                </span>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                Icon={RotateCcw}
                nome={enviandoCmdWhats ? 'Gerando...' : 'Gerar Novo QR Code'}
                onClick={() => enviarComandoWhats('WA_RECONECTAR')}
                disabled={!roboOnline || enviandoCmdWhats}
              />
            </div>
          ) : (
            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col items-center text-center gap-3">
              <QrCode className="w-10 h-10 text-slate-400" />
              <div className="text-xs text-slate-600 dark:text-slate-300 max-w-sm">
                {configRobo?.BRC_WHATS_STATUS === 'QR_CODE'
                  ? 'Aguardando geração da imagem do QR Code pelo robô...'
                  : 'Sessão WhatsApp desconectada. Clique abaixo para iniciar uma nova conexão e exibir o QR Code.'}
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                Icon={RotateCcw}
                nome={enviandoCmdWhats ? 'Solicitando...' : 'Gerar QR Code / Conectar'}
                onClick={() => enviarComandoWhats('WA_RECONECTAR')}
                disabled={!roboOnline || enviandoCmdWhats}
              />
            </div>
          )}

          {configRobo?.BRC_CMD_STATUS && (
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-800">
              Último retorno do robô: {configRobo.BRC_CMD_STATUS}
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <Button type="button" variant="outline" nome="Fechar" onClick={() => setModalWhatsAberto(false)} />
          </div>
        </div>
      </Modal>

      {/* Conteúdo Principal */}
      <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto p-4 sm:p-6 transition-colors">
        {/* Header & Status do Robô */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2.5">
                <Send className="w-6 h-6 text-indigo-600 dark:text-indigo-400 shrink-0" />
                Entrega de Boletos
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Disparo por WhatsApp e E-mail com PDFs do Dropbox &bull;{' '}
                {origemDropboxApi ? 'Monitoramento Online via Dropbox API (24/7)' : 'Monitoramento via Robô'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="month"
                value={mesAno}
                onChange={(e) => setMesAno(e.target.value)}
                className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <Button
                variant="outline"
                size="default"
                Icon={Cloud}
                nome={sincronizandoDropbox ? 'Sincronizando...' : 'Sincronizar Dropbox'}
                onClick={solicitarSyncDropbox}
                disabled={sincronizandoDropbox || !roboOnline}
                title="Busca imediatamente novos PDFs gerados na pasta do Dropbox"
              />
              <Button
                variant="outline"
                size="default"
                Icon={Settings}
                nome="Modelos de Mensagem"
                onClick={abrirModalModelos}
              />
              <Button
                variant="outline"
                size="default"
                Icon={RefreshCw}
                nome="Atualizar"
                onClick={() => carregarDados(false)}
                disabled={carregando}
              />
              <Button
                variant="success"
                size="default"
                Icon={Send}
                nome={
                  enviandoLote
                    ? 'Enfileirando...'
                    : `Enviar Pendentes (${itensLotePendentes.length})`
                }
                onClick={dispararLotePendentes}
                disabled={carregando || enviandoLote || itensLotePendentes.length === 0}
              />
            </div>
          </div>

          {/* Barra do Robô & Chave Automação */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant={roboOnline ? 'success' : 'destructive'} size="md" icon={roboOnline ? Wifi : WifiOff}>
                {roboOnline
                  ? origemDropboxApi
                    ? 'Robô Online (Dropbox API)'
                    : 'Robô Online (Local)'
                  : 'Robô Offline'}
              </Badge>

              <button
                type="button"
                onClick={() => setModalWhatsAberto(true)}
                className="inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85 transition-opacity"
                title="Clique para abrir QR Code e gerenciar a conexão WhatsApp"
              >
                <Badge
                  variant={
                    configRobo?.BRC_WHATS_STATUS === 'CONECTADO'
                      ? 'success'
                      : configRobo?.BRC_WHATS_STATUS === 'QR_CODE'
                      ? 'indigo'
                      : 'warning'
                  }
                  size="md"
                  icon={MessageCircle}
                >
                  WhatsApp: {configRobo?.BRC_WHATS_STATUS || 'DESCONECTADO'}
                  {configRobo?.BRC_WHATS_NUMERO ? ` (${configRobo.BRC_WHATS_NUMERO})` : ''}
                </Badge>
              </button>

              <Button
                type="button"
                variant="outline"
                size="xs"
                Icon={QrCode}
                nome={configRobo?.BRC_WHATS_STATUS === 'CONECTADO' ? 'Gerenciar WhatsApp' : 'Conectar WhatsApp (QR)'}
                onClick={() => setModalWhatsAberto(true)}
              />

              <Badge
                variant={configRobo?.BRC_EMAIL_STATUS === 'OK' ? 'indigo' : 'secondary'}
                size="md"
                icon={Mail}
              >
                E-mail SMTP: {configRobo?.BRC_EMAIL_STATUS || 'NAO_CONFIGURADO'}
              </Badge>

              {configRobo?.BRC_ULTIMA_SYNC_PDF && (
                <span className="text-[11px] font-mono text-slate-400 ml-1">
                  Última sync PDF: {formatarDataHoraCurta(configRobo.BRC_ULTIMA_SYNC_PDF)}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={alternarAutoEnviar}
              className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                autoEnviarLigado
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70'
              }`}
            >
              <Power className={`w-3.5 h-3.5 ${autoEnviarLigado ? 'text-emerald-600' : 'text-slate-400'}`} />
              <span>
                Envio Automático (novos PDFs):{' '}
                <strong>{autoEnviarLigado ? 'LIGADO' : 'DESLIGADO'}</strong>
              </span>
            </button>
          </div>
        </div>

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Boletos no Mês</span>
            <div className="text-2xl font-bold font-mono text-slate-900 dark:text-slate-100 mt-1">{kpis.total}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] font-semibold uppercase text-slate-500">PDF Pronto</span>
            <div className="text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1">{kpis.comPdf}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Enviados / Entregues</span>
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{kpis.enviados}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Na Fila do Robô</span>
            <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">{kpis.naFila}</div>
          </div>
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 col-span-2 lg:col-span-1">
            <span className="text-[11px] font-semibold uppercase text-slate-500">Somente Imprimir</span>
            <div className="text-2xl font-bold font-mono text-slate-700 dark:text-slate-300 mt-1">{kpis.apenasImprimir}</div>
          </div>
        </div>

        {/* Barra de Busca e Filtros */}
        <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
            <Input
              type="text"
              placeholder="Buscar cliente, contrato, duplicata, telefone ou e-mail..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-9 h-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {[
                { id: 'TODOS', label: 'Todos Canais' },
                { id: 'WHATS', label: 'WhatsApp' },
                { id: 'EMAIL', label: 'E-mail' },
                { id: 'IMPRIMIR', label: 'Imprimir' },
                { id: 'SEM_CANAL', label: 'Sem Canal' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setFiltroCanal(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    filtroCanal === c.id
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {[
                { id: 'TODOS', label: 'Todos Status' },
                { id: 'PENDENTES', label: 'Pendentes' },
                { id: 'FILA', label: 'Na Fila' },
                { id: 'ENVIADOS', label: 'Enviados' },
                { id: 'ERRO', label: 'Com Erro' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setFiltroStatus(s.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    filtroStatus === s.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tabela de Boletos */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold uppercase text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Cliente / Contrato</th>
                  <th className="py-3 px-4">Vencimento / Valor</th>
                  <th className="py-3 px-4">PDF Dropbox</th>
                  <th className="py-3 px-4">Canais &amp; Contatos</th>
                  <th className="py-3 px-4">Status de Entrega</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {carregando ? (
                  <tr>
                    <td colSpan="6" className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="w-7 h-7 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                        <span className="text-sm font-medium">Carregando boletos do mês...</span>
                      </div>
                    </td>
                  </tr>
                ) : boletosFiltrados.length > 0 ? (
                  boletosFiltrados.map((b) => (
                    <tr
                      key={b.BOL_CODIGO}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors text-slate-800 dark:text-slate-200"
                    >
                      <td className="py-3 px-4">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {b.CLI_NOME}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] font-mono text-slate-500">
                          {b.CONT_CODIGO && <span>Contrato #{b.CONT_CODIGO}</span>}
                          <span>&bull; Dup: {b.BOL_DUPLICATA || `#${b.BOL_CODIGO}`}</span>
                        </div>
                        {b.BCC_OBS && (
                          <div className="mt-1">
                            <Badge variant="warning" size="sm">
                              {b.BCC_OBS}
                            </Badge>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-xs font-mono text-slate-700 dark:text-slate-300">
                          {formatarDataBR(b.BOL_VENCIMENTO)}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="text-sm font-bold font-mono text-slate-900 dark:text-slate-100">
                            R$ {formatarMoedaBR(b.BOL_VALOR)}
                          </span>
                          {b.BOL_EMV && (
                            <Badge variant="success" size="sm" title="Possui QR Code / PIX Copia e Cola">
                              PIX
                            </Badge>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        {b.pdfInfo ? (
                          <Badge variant="success" size="sm" icon={FileText} title={b.pdfInfo.BPA_CAMINHO_REL}>
                            PDF OK
                          </Badge>
                        ) : (
                          <Badge variant="secondary" size="sm" title="PDF ainda não detectado no Dropbox">
                            Sem PDF
                          </Badge>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1 mb-1">
                          {b.enviaWhats && (
                            <Badge variant="success" size="sm" icon={MessageCircle}>
                              Whats
                            </Badge>
                          )}
                          {b.enviaEmail && (
                            <Badge variant="indigo" size="sm" icon={Mail}>
                              E-mail
                            </Badge>
                          )}
                          {b.imprimir && (
                            <Badge variant="warning" size="sm" icon={Printer}>
                              Imprimir
                            </Badge>
                          )}
                          {b.semCanal && (
                            <Badge variant="secondary" size="sm">
                              Não definido
                            </Badge>
                          )}
                          <button
                            type="button"
                            onClick={() => abrirModalCanal(b)}
                            title="Editar canais e contatos deste cliente"
                            className="p-1 rounded text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 space-y-0.5 max-w-[230px]">
                          {b.telefoneEfetivo && <div className="truncate">Tel: {b.telefoneEfetivo}</div>}
                          {b.emailEfetivo && <div className="truncate">Mail: {b.emailEfetivo}</div>}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          {(b.enviaWhats || b.envioWhats) && renderStatusCanal('Whats', b.envioWhats)}
                          {(b.enviaEmail || b.envioEmail) && renderStatusCanal('E-mail', b.envioEmail)}
                          {b.imprimir && !b.enviaWhats && !b.enviaEmail && (
                            b.entregueFisico ? (
                              <Badge variant="success" size="sm" icon={CheckCheck}>
                                Impresso / Entregue
                              </Badge>
                            ) : (
                              <Badge variant="warning" size="sm" icon={Printer}>
                                Aguardando Impressão
                              </Badge>
                            )
                          )}
                          {b.semCanal && !b.envioWhats && !b.envioEmail && (
                            <span className="text-xs text-slate-400">Defina um canal</span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            variant="success"
                            size="sm"
                            Icon={MessageCircle}
                            nome="Whats"
                            title="Enviar PDF + Mensagem pelo robô (WhatsApp)"
                            onClick={() => handleDispararIndividual(b, 'WHATS')}
                            disabled={!b.pdfInfo || !b.telefoneEfetivo}
                          />
                          <Button
                            variant="indigo"
                            size="sm"
                            Icon={Mail}
                            nome="E-mail"
                            title="Enviar PDF + Mensagem pelo robô (E-mail)"
                            onClick={() => handleDispararIndividual(b, 'EMAIL')}
                            disabled={!b.pdfInfo || !b.emailEfetivo}
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            Icon={Eye}
                            nome="Prévia / 2ª Via"
                            onClick={() => abrirModalPreview(b)}
                          />
                          {b.imprimir && !b.entregueFisico && (
                            <Button
                              variant="secondary"
                              size="sm"
                              Icon={CheckCheck}
                              nome="Entregue"
                              onClick={() => marcarEntregaFisica(b)}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="6" className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center gap-2">
                        <AlertTriangle className="w-8 h-8 text-amber-500" />
                        <span className="text-sm font-medium">
                          Nenhum boleto encontrado para os filtros selecionados neste mês.
                        </span>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}

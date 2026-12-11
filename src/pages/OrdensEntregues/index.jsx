import React, { useState, useEffect, useMemo } from 'react';
import { 
  CheckCircle2, 
  Calendar, 
  Eye, 
  User, 
  CheckCheck,
  Search,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

import api from '../../services/api';
import Button from '../../componentes/Button';
import Badge from '../../componentes/Badge';
import { Input } from '../../componentes/Input';
import Modal from '../../componentes/Modal';
import OrdemDetalhe from '../OrdemDetalhe';
import DetalhesCliente from '../../componentes/DetalhesCliente';

function OrdensEntregues() {
    const [ordens, SetOrdens] = useState([]);
    const [ordemSelecionada, setOrdemSelecionada] = useState({});
    const [modalDetalheOrdemAtivo, setModalDetalheOrdemAtivo] = useState(false);
    const [modalClienteAtivo, setModalClienteAtivo] = useState(false);
    const [contratoSelecionado, setContratoSelecionado] = useState(0);
    const [clienteSelecionado, setClienteSelecionado] = useState({});
    const [busca, setBusca] = useState('');
    const [filtroDias, setFiltroDias] = useState(null);
    const [dataInicio, setDataInicio] = useState('');
    const [dataFinal, setDataFinal] = useState('');
    const [paginaAtual, setPaginaAtual] = useState(1);
    const [itensPorPagina, setItensPorPagina] = useState(15);

    const LIMITE_BUSCA_API = 200;

    async function CarregaDadosOrdens() {
        try {
            let response = await api.get(`/Ordens/entregues/${LIMITE_BUSCA_API}`);
            SetOrdens(response.data || []);
        } catch (error) {
            console.error("Erro ao carregar ordens entregues:", error);
            SetOrdens([]);
        }
    }

    useEffect(() => {
        SetOrdens([]);
        CarregaDadosOrdens();
        setModalDetalheOrdemAtivo(false);
        setModalClienteAtivo(false);
    }, []);

    useEffect(() => {
        if (contratoSelecionado > 0) {
            mostraDadosCliente();
        }
    }, [contratoSelecionado]);

    const SelecionaOrdem = (ordem) => {
        setModalDetalheOrdemAtivo(true);
        setOrdemSelecionada(ordem);
    };

    const mostraDadosCliente = async () => {
        try {
            let response = await api.get(`/Clientes?contrato=${contratoSelecionado}`);
            if (response.data && response.data.length > 0) {
                setClienteSelecionado(response.data[0]);
                setModalClienteAtivo(true);
            }
        } catch (e) {
            console.error("Erro ao buscar dados do cliente:", e);
        }
    };

    const handleFiltroDias = (dias) => {
        setFiltroDias(dias);
        setDataInicio('');
        setDataFinal('');
        setPaginaAtual(1);
    };

    const handleDataInicio = (valor) => {
        setDataInicio(valor);
        setFiltroDias('custom');
        setPaginaAtual(1);
    };

    const handleDataFinal = (valor) => {
        setDataFinal(valor);
        setFiltroDias('custom');
        setPaginaAtual(1);
    };

    const ordensFiltradas = useMemo(() => {
        const termo = busca.trim().toLowerCase();
        let dataLimite = null;
        if (typeof filtroDias === 'number') {
            dataLimite = new Date();
            dataLimite.setHours(0, 0, 0, 0);
            if (filtroDias > 0) {
                dataLimite.setDate(dataLimite.getDate() - filtroDias);
            }
        }

        const inicioCustom = dataInicio ? new Date(`${dataInicio}T00:00:00`) : null;
        const finalCustom = dataFinal ? new Date(`${dataFinal}T23:59:59`) : null;

        return ordens.filter((ordem) => {
            if (termo) {
                const nomeMatch = (ordem.cli_nome || '').toLowerCase().includes(termo);
                const codigoMatch = String(ordem.ord_codigo || '').toLowerCase().includes(termo);
                if (!nomeMatch && !codigoMatch) return false;
            }
            if (dataLimite) {
                if (!ordem.novo_prazoe) return false;
                const dataEntrega = new Date(ordem.novo_prazoe);
                if (Number.isNaN(dataEntrega.getTime()) || dataEntrega < dataLimite) return false;
            }
            if (inicioCustom || finalCustom) {
                if (!ordem.novo_prazoe) return false;
                const dataEntrega = new Date(ordem.novo_prazoe);
                if (Number.isNaN(dataEntrega.getTime())) return false;
                if (inicioCustom && dataEntrega < inicioCustom) return false;
                if (finalCustom && dataEntrega > finalCustom) return false;
            }
            return true;
        });
    }, [ordens, busca, filtroDias, dataInicio, dataFinal]);

    const totalPaginas = Math.max(1, Math.ceil(ordensFiltradas.length / itensPorPagina));
    const paginaSegura = Math.min(paginaAtual, totalPaginas);
    const ordensPaginadas = useMemo(() => {
        const inicio = (paginaSegura - 1) * itensPorPagina;
        return ordensFiltradas.slice(inicio, inicio + itensPorPagina);
    }, [ordensFiltradas, paginaSegura, itensPorPagina]);

    return (
        <div className="flex flex-col min-h-full gap-6 w-full max-w-7xl mx-auto p-4 sm:p-6 pb-12 transition-colors">
            {/* Modal Detalhe da Ordem */}
            <Modal activate={modalDetalheOrdemAtivo} setActivate={setModalDetalheOrdemAtivo} className="max-w-4xl w-full">
                {modalDetalheOrdemAtivo && <OrdemDetalhe ordem={ordemSelecionada} />}
            </Modal>

            {/* Modal Detalhes do Cliente */}
            <Modal activate={modalClienteAtivo} setActivate={setModalClienteAtivo} className="max-w-md w-full">
                {modalClienteAtivo && <DetalhesCliente cliente={clienteSelecionado} />}
            </Modal>

            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl shadow-xs border border-slate-200 dark:border-slate-800">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2.5">
                        <CheckCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        Ordens Entregues
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Histórico de ordens de serviço finalizadas e entregues
                    </p>
                </div>
            </div>

            {/* Barra de Filtros */}
            <div className="flex flex-col gap-3 bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="relative flex-1 min-w-[220px] max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                        <Input
                            type="text"
                            placeholder="Buscar por cliente ou #OS..."
                            value={busca}
                            onChange={(e) => {
                                setBusca(e.target.value);
                                setPaginaAtual(1);
                            }}
                            className="pl-9 h-8 text-xs"
                        />
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400">
                        Exibindo <span className="font-semibold text-slate-800 dark:text-slate-200">{ordensFiltradas.length}</span> de <span className="font-semibold text-slate-800 dark:text-slate-200">{ordens.length}</span> registros
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                            <Calendar className="w-4 h-4" />
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Período:</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[
                                { label: 'Todos', value: null },
                                { label: 'Hoje', value: 0 },
                                { label: '7 dias', value: 7 },
                                { label: '30 dias', value: 30 },
                                { label: '90 dias', value: 90 },
                            ].map((opt) => (
                                <Button
                                    key={opt.label}
                                    size="sm"
                                    variant={filtroDias === opt.value ? "indigo" : "outline"}
                                    onClick={() => handleFiltroDias(opt.value)}
                                    className="text-xs font-semibold"
                                >
                                    {opt.label}
                                </Button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">De:</span>
                        <input
                            type="date"
                            value={dataInicio}
                            onChange={(e) => handleDataInicio(e.target.value)}
                            className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Até:</span>
                        <input
                            type="date"
                            value={dataFinal}
                            onChange={(e) => handleDataFinal(e.target.value)}
                            className="h-8 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>
                </div>
            </div>

            {/* Tabela de Dados */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden shrink-0">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold uppercase text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                            <tr>
                                <th className="py-3.5 px-4">Data Entrega</th>
                                <th className="py-3.5 px-4">Ordem</th>
                                <th className="py-3.5 px-4">Cliente</th>
                                <th className="py-3.5 px-4 text-center">Status</th>
                                <th className="py-3.5 px-4">Data Abertura</th>
                                <th className="py-3.5 px-4">Programador</th>
                                <th className="py-3.5 px-4">Quem Abriu</th>
                                <th className="py-3.5 px-4">Quem Testará</th>
                                <th className="py-3.5 px-4">Quem Entregará</th>
                                <th className="py-3.5 px-4 text-center">Ação</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {ordensPaginadas.length > 0 ? (
                                ordensPaginadas.map((ordem, index) => (
                                    <tr
                                        key={ordem.ord_codigo || index}
                                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors text-slate-800 dark:text-slate-200"
                                    >
                                        <td className="py-3 px-4 text-sm font-medium whitespace-nowrap">
                                            {ordem.novo_prazoe ? new Date(ordem.novo_prazoe).toLocaleDateString('pt-BR') : '-'}
                                        </td>
                                        <td className="py-3 px-4 text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                            #{ordem.ord_codigo}
                                        </td>
                                        <td className="py-3 px-4 text-sm font-medium whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => setContratoSelecionado(ordem.contrato)}
                                                className="flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 font-semibold transition-colors hover:underline text-left cursor-pointer"
                                                title="Clique para ver dados do cliente"
                                            >
                                                <User className="w-3.5 h-3.5 shrink-0" />
                                                <span>{ordem.cli_nome}</span>
                                            </button>
                                        </td>
                                        <td className="py-3 px-4 text-sm text-center whitespace-nowrap">
                                            <Badge variant="success" size="sm" icon={CheckCircle2}>
                                                Entregue
                                            </Badge>
                                        </td>
                                        <td className="py-3 px-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                            {ordem.dataAbertura ? new Date(ordem.dataAbertura).toLocaleDateString('pt-BR') : '-'}
                                        </td>
                                        <td className="py-3 px-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                            {ordem.programador || '-'}
                                        </td>
                                        <td className="py-3 px-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                            {ordem.quemAbriu || '-'}
                                        </td>
                                        <td className="py-3 px-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                            {ordem.fun_teste || '-'}
                                        </td>
                                        <td className="py-3 px-4 text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                            {ordem.fun_entrega || '-'}
                                        </td>
                                        <td className="py-3 px-4 text-sm text-center whitespace-nowrap">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                Icon={Eye}
                                                nome="Detalhes"
                                                onClick={() => SelecionaOrdem(ordem)}
                                            />
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={10} className="py-12 text-center text-slate-500 dark:text-slate-400">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <CheckCircle2 className="w-8 h-8 text-slate-400" />
                                            <span className="text-sm font-medium">Nenhuma ordem de serviço entregue encontrada</span>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Paginação */}
                {ordensFiltradas.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>Itens por página:</span>
                            <select
                                value={itensPorPagina}
                                onChange={(e) => {
                                    setItensPorPagina(Number(e.target.value));
                                    setPaginaAtual(1);
                                }}
                                className="h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-xs font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                                {[15, 25, 50, 100].map((qtd) => (
                                    <option key={qtd} value={qtd}>{qtd}</option>
                                ))}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                Página <span className="font-semibold text-slate-800 dark:text-slate-200">{paginaSegura}</span> de <span className="font-semibold text-slate-800 dark:text-slate-200">{totalPaginas}</span>
                            </span>
                            <Button
                                size="sm"
                                variant="outline"
                                Icon={ChevronLeft}
                                disabled={paginaSegura <= 1}
                                onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
                                nome="Anterior"
                            />
                            <Button
                                size="sm"
                                variant="outline"
                                disabled={paginaSegura >= totalPaginas}
                                onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
                            >
                                <span>Próxima</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default OrdensEntregues;
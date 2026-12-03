// Base de conhecimento fiscal estruturada para a PortalIA
// Cobre NF-e (mod. 55) e NFC-e (mod. 65) nos regimes CRT Simples Nacional (1, 2, 4) e Regime Normal (3),
// correlacionando regras da SEFAZ com as tabelas reais do sistema Mercados (Firebird 2.5).

export const FISCAL_TABLES_WHITELIST = [
  'EMPRESA',
  'PRODUTOS',
  'CFOP',
  'NCM_IBPT',
  'EQUIVALENCIAS_CST_ICMS',
  'IMPOSTOS',
  'NFC',
  'NFC_PAGAMENTOS',
  'NFC_PRO',
  'NOTAS_FISCAIS',
  'OBSERVACOES_NF',
  'INFORMACOES_COMPLEMENTARES',
  'TRIBUTACOES',
];

export const FISCAL_KNOWLEDGE_BASE = `
### BASE DE CONHECIMENTO FISCAL — NF-e (Mod. 55) e NFC-e (Mod. 65)

#### 1. MAPEAMENTO DAS TABELAS FISCAIS DO SISTEMA MERCADOS (FIREBIRD 2.5)
Ao diagnosticar erros fiscais no sistema Mercados, correlacione o erro/tag XML com os campos reais do banco:
- **EMPRESA**: \`EMP_CRT\` ('1'=Simples Nacional, '2'=Simples Nacional - Excesso de sublimite, '3'=Regime Normal, '4'=MEI), \`EMP_ID_CSC\`, \`EMP_CSC\` (token da NFC-e), \`EMP_INSCEST\`, \`EMP_CODMUN_IBGE\`, \`EMP_CODUF_IBGE\`, \`EMP_UF\`, \`EMP_CNAE\`.
- **PRODUTOS**: \`PRO_CST\` (armazena CST ICMS ou CSOSN conforme CRT), \`PRO_SIT_TRIB\`, \`PRO_CFOP\`, \`PRO_NCM\`, \`PRO_CEST\`, \`PRO_ALIQICMS_OPINT\`, \`PRO_PERC_RED_OPINT\` (percentual de redução de base de cálculo), \`PRO_FCP\` ('S'/'N'), \`PRO_GTIN\` (cEAN), \`PRO_EXCECAO_NCM\`.
- **NFC / NFC_PRO** (NFC-e mod. 65): \`NFC_MODELO\`, \`NFC_SERIE\`, \`NFC_CFOP\`, \`NFC_OPER_CONSUM_FINAL\`, \`NFC_COMP_PRESENTE\`, \`NFC_SITUACAO_NFCE\`, \`NFC_CHAVE_NFCE\`, \`NFC_CPF_CLIENTE\`; itens em \`NFC_PRO\`: \`NP_CFOP\`, \`NP_CST_ICMS\`, \`NP_ALIQ_ICMS\`, \`NP_BC_ICMS\`.
- **NOTAS_FISCAIS** (NF-e mod. 55): \`NOT_MODELO\`, \`NOT_SERIE\`, \`NOT_CFOP\`, \`NOT_OPER_CONSUM_FINAL\`, \`NOT_COMP_PRESENTE\`, \`NOT_SITUACAO_NFE\`, \`NOT_CHAVE_NFE\`, \`NOT_NF_REFERENCIADAS\`, \`NOT_IND_EMISSAO\`.
- **TABELAS AUXILIARES**: \`CFOP\` (\`CFO_CFOP\`, \`CFO_EQUIVALENTE\`, \`CFO_FORA_ESTADO\`), \`EQUIVALENCIAS_CST_ICMS\` (\`ECI_CFOP_FORNECEDOR\`, \`ECI_CST_FORNECEDOR\`, \`ECI_CST_EQUIVALENTE\`, \`ECI_CFOP_EQUIVALENTE\`), \`NCM_IBPT\` (\`NI_NCM\`, \`NI_INICIO_VIGENCIA\`, \`NI_FIM_VIGENCIA\`).

---

#### 2. MATRIZ CRT 1 / 2 / 4 — SIMPLES NACIONAL E MEI
- **Regra de Ouro (CRT 1 e 4):** O emissor do Simples Nacional (CRT 1) ou MEI (CRT 4) utiliza obrigatoriamente **CSOSN** no grupo de ICMS (3 dígitos: \`101, 102, 103, 201, 202, 203, 300, 400, 500, 900\`). **JAMAIS** enviar CST de Regime Normal (2 dígitos como 00, 20, 60) no CRT 1 — isso causa **Rejeição 590**.
- **CRT 2 (Simples Nacional - Excesso de Sublimite):** Quando a empresa ultrapassa o sublimite estadual de faturamento do ICMS, ela continua no Simples para tributos federais, porém na NF-e/NFC-e passa a destacar o ICMS como Regime Normal usando **CST ICMS** (2 dígitos) no grupo ICMS, respeitando a legislação da UF.
- **Combinações típicas no varejo/mercados (CRT 1):**
  - **Mercadoria tributada normalmente:** \`CFOP 5102\` (ou \`6102\` interestadual na NF-e) + \`CSOSN 102\` (sem permissão de crédito / consumidor final) ou \`CSOSN 101\` (NF-e para contribuinte com aproveitamento de crédito, preenchendo \`pCredSN\` e \`vCredICMSSN\`).
  - **Mercadoria com Substituição Tributária (ICMS retido anteriormente):** \`CFOP 5405\` (interna) ou \`6404\` (interestadual conforme regra) + \`CSOSN 500\` + **\`CEST\` preenchido obrigatoriamente** (inclusive em NFC-e quando houver ST).
  - **Isenta / Não tributada / Imune:** \`CSOSN 300\` (imune) ou \`CSOSN 400\` (não tributada pelo Simples Nacional), conforme enquadramento contábil.
  - **Com cobrança de ST pelo remetente (indústria/substituto):** \`CSOSN 201\`, \`202\` ou \`203\` (com \`vBCST\`, \`pICMSST\`, \`vICMSST\` e \`CEST\`).
  - **Devoluções / Outros:** \`CFOP 5202/6202\` (tributado) ou \`5411/6411\` (ST) com \`CSOSN 900\` quando for necessário destacar base/ICMS/ST em devolução para fornecedor do Regime Normal (ou conforme orientação da contabilidade).
- **Cálculo de ICMS no CRT 1:** Em \`CSOSN 102, 103, 300, 400 e 500\`, \`vBC\`, \`pICMS\` e \`vICMS\` não são destacados na tag própria do ICMS normal (ficam zerados/omitidos).
- **PIS / COFINS no Simples Nacional:** Em geral usa-se \`CST 49\` (Outras Operações de Saída) ou \`CST 99\`; em produtos monofásicos/alíquota zero (bebidas frias, medicamentos, autopeças, combustíveis, etc.), a contabilidade frequentemente orienta usar \`CST 04\` / \`06\` para não pagar PIS/COFINS em duplicidade no PGDAS-D.

---

#### 3. MATRIZ CRT 3 — REGIME NORMAL (LUCRO PRESUMIDO / LUCRO REAL)
- **Regra de Ouro (CRT 3):** Utiliza obrigatoriamente **CST ICMS** (2 dígitos: \`00, 10, 20, 30, 40, 41, 50, 51, 60, 70, 90\`). **JAMAIS** enviar CSOSN no CRT 3 — isso causa **Rejeição 591**.
- **Principais CSTs de ICMS e campos obrigatórios:**
  - **CST 00 (Tributada integralmente):** \`orig\`, \`CST=00\`, \`modBC\`, \`vBC\`, \`pICMS\`, \`vICMS\`.
  - **CST 20 (Com redução de base de cálculo):** \`orig\`, \`CST=20\`, \`modBC\`, \`pRedBC\` (\`PRO_PERC_RED_OPINT\`), \`vBC\`, \`pICMS\`, \`vICMS\`. Atenção à exigência de \`vICMSDeson\` + \`motDesICMS\` em algumas UFs.
  - **CST 40 / 41 / 50 (Isenta / Não tributada / Suspensão):** verificar se a UF exige \`vICMSDeson\` e \`motDesICMS\`.
  - **CST 60 (ICMS cobrado anteriormente por ST):** usar com \`CFOP 5405\` (varejo/venda interna) e \`CEST\` preenchido; em algumas operações/UFs exige \`vBCSTRet\`, \`pST\`, \`vICMSSTRet\` (ou campos de ICMS efetivo \`vBCEfet\`, \`pICMSEfet\`, \`vICMSEfet\` para consumidor final).
  - **CST 10 / 70 (Tributada com cobrança de ICMS por ST):** destaca ICMS próprio + ST (\`modBCST\`, \`pMVAST\`, \`vBCST\`, \`pICMSST\`, \`vICMSST\`) e exige \`CEST\`.
  - **CST 90 (Outros):** uso residual (devoluções específicas, ajustes) conforme orientação contábil.
- **FCP (Fundo de Combate à Pobreza):** Quando \`PRO_FCP = 'S'\` e o produto/UF possuir FCP, preencher \`vBCFCP\`, \`pFCP\` e \`vFCP\` (e \`vBCFCPST\`, \`pFCPST\`, \`vFCPST\` quando houver ST) e somar corretamente no \`ICMSTot\`.
- **PIS / COFINS no Regime Normal:** \`CST 01\` (tributado à alíquota básica: 0,65%/1,65% PIS e 3,00%/7,60% COFINS, conforme Presumido ou Real), \`CST 04\` (monofásico), \`CST 06\` (alíquota zero), \`CST 07\` (isento), \`CST 08\` (sem incidência), \`CST 49\` (outras saídas).
- **IPI:** Destacar quando o emitente for equiparado a indústria/importador ou em devoluções com destaque de IPI.

---

#### 4. DIFERENÇAS CRÍTICAS: NFC-e (Mod. 65) vs NF-e (Mod. 55)
- **NFC-e (Modelo 65):**
  1. Somente operações **internas** (\`idDest = 1\`). CFOP deve iniciar com \`5\` (ex.: \`5102\`, \`5405\`). CFOP iniciando com \`6\` gera **Rejeição 773**.
  2. Sempre consumidor final (\`indFinal = 1\`) e venda presencial (\`indPres = 1\`) ou entrega em domicílio na mesma UF (\`indPres = 4\`).
  3. Exige **CSC** e **IdToken (ID CSC)** corretos em \`EMPRESA.EMP_ID_CSC\` e \`EMP_CSC\` compatíveis com o ambiente (Produção vs Homologação). Erro gera Rejeição \`462/463/464\`.
  4. Grupo de pagamentos (\`detPag\` / \`tPag\` / \`vPag\` / \`vTroco\`) é obrigatório e a soma deve fechar com \`vNF\`.
  5. Atenção ao limite estadual de valor da venda sem CPF/CNPJ do consumidor e à vedação de destaque de IPI na NFC-e.
- **NF-e (Modelo 55):**
  1. Aceita operações internas (\`CFOP 5xxx\`, \`idDest = 1\`), interestaduais (\`CFOP 6xxx\`, \`idDest = 2\`) e exportação (\`7xxx\`, \`idDest = 3\`).
  2. Em operação **interestadual para consumidor final não contribuinte (\`indIEDest = 9\`)** emitida por **CRT 3**, é obrigatório informar o grupo **DIFAL** (\`ICMSUFDest\` — gera **Rejeição 694** se faltar).
  3. Exige **NCM válido com 8 dígitos** na tabela vigente (\`NCM_IBPT\`).
  4. Em notas de devolução/ajuste/complementar (\`finNFe <> 1\`), exige \`NFref\` (\`NOT_NF_REFERENCIADAS\`) com a chave de 44 dígitos da nota referenciada.

---

#### 5. CATÁLOGO DAS PRINCIPAIS REJEIÇÕES SEFAZ (CAUSA, CONFERÊNCIA E ORIENTAÇÃO)
- **Rejeição 204 / 539 (Duplicidade de NF-e/NFC-e):** Número + Série + Modelo já autorizado anteriormente (539 = com diferença na chave de acesso, ex.: data/cNF/valor diferente). Conferir última numeração autorizada no portal SEFAZ/sistema, consultar chave e avançar o próximo número ou inutilizar faixa se necessário.
- **Rejeição 215 / 225 (Falha no Schema XML):** Alguma tag obrigatória está vazia, fora do padrão ou com tamanho inválido (ex.: NCM com menos de 8 dígitos, CEP inválido, IE inválida, endereço sem número, caractere especial \`&\`/\`<\`/\`>\` não escapado, campo obrigatório em branco no cliente ou produto).
- **Rejeição 301 / 302 (Uso Denegado / Irregularidade Fiscal):** Emitente (301) ou destinatário (302) com Inscrição Estadual suspensa, baixada ou irregular na SEFAZ. O número dessa nota fica **denegado** e não pode ser reutilizado; é preciso consultar o SINTEGRA/CCC antes de emitir nova numeração.
- **Rejeição 462 / 463 / 464 (Erro de CSC / QR-Code NFC-e):** Código de Segurança do Contribuinte (\`EMP_CSC\`) ou \`EMP_ID_CSC\` (ex.: enviado \`1\` em vez de \`000001\` ou vice-versa, ou token revogado na SEFAZ, ou usando token de Homologação em Produção).
- **Rejeição 478 / 778 / 779 (NCM inexistente ou fora de vigência):** O \`PRO_NCM\` do produto foi extinto ou substituído pela tabela NCM da Receita Federal/SEFAZ. Conferir na tabela vigente / \`NCM_IBPT\` e atualizar o cadastro do produto junto à contabilidade.
- **Rejeição 528 / 529 / 564 / 600 / 610 (Divergência nos Totais / Arredondamento):** A soma de \`vProd\`, \`vDesc\`, \`vFrete\`, \`vICMS\`, \`vICMSST\` ou \`vFCP\` dos itens difere do bloco \`ICMSTot\` (\`vNF\`). Comum por arredondamento de quantidade x valor unitário ou desconto mal rateado.
- **Rejeição 590 (Informado CST para emissor do Simples Nacional):** \`EMP_CRT = 1\` (Simples), mas algum produto está com CST de 2 dígitos em \`PRO_CST\` (ou \`EMP_CRT\` foi cadastrado errado). Conferir o CRT real da empresa no SINTEGRA/Cartão CNPJ e ajustar \`EMPRESA.EMP_CRT\` ou o \`PRO_CST\` dos produtos para CSOSN (3 dígitos).
- **Rejeição 591 (Informado CSOSN para emissor que não é do Simples):** \`EMP_CRT = 3\` (Regime Normal), mas o item está enviando CSOSN (3 dígitos como 102/500) em vez de CST ICMS (2 dígitos como 00/20/60). Verificar se a empresa mudou de regime tributário (desenquadrou do Simples para Normal) ou se o cadastro do produto ficou com CSOSN antigo.
- **Rejeição 611 (cEAN / GTIN inválido):** \`PRO_GTIN\` preenchido com código de barras interno (balança/etiqueta própria) ou dígito verificador incorreto. Se não houver GTIN oficial GS1, enviar \`SEM GTIN\`.
- **Rejeição 694 (Não informado grupo de ICMS para UF de destino - DIFAL):** Emissão CRT 3 interestadual para consumidor final não contribuinte sem a tag \`ICMSUFDest\`. Conferir \`indIEDest\` do destinatário (se tem IE, informar corretamente; se não contribuinte, calcular DIFAL).
- **Rejeição 704 (NFC-e com data/hora de emissão atrasada):** Relógio do computador/servidor atrasado mais de 5 minutos em relação ao horário oficial da SEFAZ ou fuso horário errado no Windows.
- **Rejeição 773 / 774 (NFC-e operação interestadual / destinatário inválido):** Tentativa de emitir NFC-e (mod. 65) usando CFOP \`6xxx\` ou destinatário com UF diferente da do emitente (\`idDest <> 1\`). Para vendas interestaduais é obrigatório emitir **NF-e (mod. 55)**.
- **Rejeição 806 (Operação com ICMS-ST sem informação do CEST):** Item usando CSOSN \`201/202/203/500\` ou CST \`10/30/60/70\` com \`PRO_CEST\` vazio ou com menos de 7 dígitos.
- **Rejeição 851 / 852 / 897 (Pagamento / Código numérico):** Soma dos pagamentos (\`vPag\`) diferente de \`vNF\` (lembrando de \`vTroco\` quando dinheiro > total) ou erro no código numérico \`cNF\`.
- **Rejeição 938 (Falta vBCST/pST ou FCP):** Faltando campos de FCP (\`vBCFCP\`, \`pFCP\`, \`vFCP\`) ou campos de retenção (\`vBCSTRet\`, \`pST\`, \`vICMSSubstituto\`, \`vICMSSTRet\`) exigidos pela UF para CST 60/CSOSN 500.
- **Certificado Digital (A1/A3):** Verificar validade do certificado, cadeia de certificação ICP-Brasil instalada no Windows, protocolo TLS 1.2 habilitado no sistema/Windows, ou leitora/PIN no caso de token A3.

---

#### 6. REFORMA TRIBUTÁRIA (IBS / CBS / IS — NT 2025.002)
- Tanto empresas do **Simples Nacional (CRT 1/2/4)** quanto do **Regime Normal (CRT 3)** passam a conviver com os novos grupos de **IBS** e **CBS** conforme o cronograma de transição da NT 2025.002 (campos \`CST\` específico de IBS/CBS e \`cClassTrib\`).
- Sempre valide se há atualização recente de Nota Técnica (usando Busca Web quando ativada) e oriente confirmar o \`cClassTrib\` e alíquotas de transição com o contador do cliente.

---

#### 7. AUDITORIA DE XML ANEXADO E PROTOCOLO OBRIGATÓRIO DE RESPOSTA
- **Quando um XML de NF-e ou NFC-e for enviado:** inspecione e liste primeiro o resumo identificado (\`<mod>\` 55/65, \`<CRT>\`, \`<idDest>\`, \`<indFinal>\`, \`<finNFe>\`) e aponte divergências item a item (CRT x CST/CSOSN, CFOP x modelo/UF, NCM, CEST, GTIN, DIFAL, totais \`ICMSTot\` x \`detPag\`).
- **Em toda resposta fiscal/rejeição/erro de NF-e ou NFC-e, estruture obrigatoriamente em DOIS BLOCOS exatos:**

### 🔧 Diagnóstico Técnico (Suporte / Sistema)
Explique a causa raiz técnica, informe se envolve **CRT 1/2/4 (Simples)** ou **CRT 3 (Normal)**, cite as tags XML e os campos do banco/sistema Mercados a conferir (ex.: \`EMPRESA.EMP_CRT\`, \`PRODUTOS.PRO_CST\`, \`PRO_CFOP\`, \`PRO_NCM\`, \`PRO_CEST\`, \`EMP_CSC\`) e, quando útil, forneça um \`SELECT\` Firebird 2.5 para localizar os produtos/notas afetados.

### 💬 Orientação Pronta para o Cliente
Escreva um texto claro, cordial, objetivo e sem jargão técnico excessivo (pronto para copiar e enviar no WhatsApp ao cliente ou repassar ao contador dele), explicando o motivo do erro e exatamente o que ele deve ajustar ou confirmar com a contabilidade. Sempre reforce que a definição tributária final (CST/CSOSN, CFOP, NCM e alíquota) deve ser confirmada com o contador da empresa.
`;

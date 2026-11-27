import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calculator,
  Database,
  History,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  Trash2,
  RotateCcw,
  Save,
  Building2,
  FileSpreadsheet,
  Plus,
  ChevronDown,
  ChevronRight,
  Scale,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { EmpresaCliente } from '../types';
import { formatarCnpjMascara } from '../utils/formatters';

const API_BASE = '/api';

declare global {
  interface Window {
    RTC?: any;
  }
}

interface DocumentoAjusteNfse {
  id: string;
  tpAjusteBC: string;
  vAjusteAplic: string;
  xTpAjusteBC: string;
}

interface SimulacaoRtcDB {
  id: number;
  empresaId: number | null;
  empresa?: EmpresaCliente | null;
  titulo: string;
  regime: string;
  regApIBSCBSSN: string;
  tipoDocumento: string;
  dataFatoGerador: string;
  ufOrigem: string;
  ufDestino: string;
  municipioCodigo: string;
  municipioNome: string;
  tpEnteGov: string;
  natureza: string;
  codigoNcmNbs: string;
  descricaoNcmNbs: string;
  cst: string;
  cClassTrib: string;
  descricaoClassTrib: string;
  valorOperacao: string;
  aliquotaCbs: string;
  aliquotaIbsUf: string;
  aliquotaIbsMun: string;
  temImpostoSeletivo: boolean;
  valorIbsUf: string;
  valorIbsMun: string;
  valorIbsTotal: string;
  valorCbs: string;
  valorIs: string;
  valorTotalGeral: string;
  versaoBase: string;
  perfilJson: string;
  resultadoJson: string;
  createdAt: string;
}

interface TabelaBaseRtcDB {
  id: number;
  nomeTabela: string;
  versaoMigracao: string;
  descricaoMigracao: string;
  totalRegistros: number;
  colunasJson: string;
  amostraJson: string;
  updatedAt: string;
}

export function CalculadoraRtcView({ empresas }: { empresas: EmpresaCliente[] }) {
  const RTC = typeof window !== 'undefined' ? window.RTC : null;
  const Repo = RTC?.Repo;
  const Calc = RTC?.Calculadora;
  const Decimal = RTC?.Decimal;
  const BaseCalculo = RTC?.BaseCalculo;
  const BaseNfse = RTC?.BaseNfse;
  const Motor = RTC?.Motor;

  const [subAba, setSubAba] = useState<'calculadora' | 'historico_db' | 'base_receita'>('calculadora');

  // Estado do Banco de Dados (Simulações salvas e Tabelas da Receita sincronizadas no Supabase)
  const [carregandoPainel, setCarregandoPainel] = useState(false);
  const [salvandoCalculo, setSalvandoCalculo] = useState(false);
  const [simulacoesSalvas, setSimulacoesSalvas] = useState<SimulacaoRtcDB[]>([]);
  const [tabelasReceitaDb, setTabelasReceitaDb] = useState<TabelaBaseRtcDB[]>([]);
  const [resumoDb, setResumoDb] = useState({
    totalSimulacoes: 0,
    totalTabelasReceita: 36,
    totalRegistrosReceita: 0,
    somaIbs: '0.00',
    somaCbs: '0.00',
    somaIs: '0.00',
    somaGeral: '0.00',
  });
  const [filtroEmpresaHistorico, setFiltroEmpresaHistorico] = useState<string>('TODAS');
  const [feedbackDb, setFeedbackDb] = useState<{ tipo: 'sucesso' | 'erro'; texto: string } | null>(null);

  // Vínculo opcional com empresa cliente do banco de dados
  const [empresaSelecionadaId, setEmpresaSelecionadaId] = useState<string>('');
  const [tituloSimulacao, setTituloSimulacao] = useState<string>('');
  const [salvarAutomaticoNoBanco, setSalvarAutomaticoNoBanco] = useState<boolean>(true);

  // Seção 1: Contribuinte e operação
  const [regime, setRegime] = useState<string>('REGULAR');
  const [regap, setRegap] = useState<string>('');
  const [tipoDocumento, setTipoDocumento] = useState<string>('55');
  const [data, setData] = useState<string>('2027-03-01');
  const [ufOrigem, setUfOrigem] = useState<string>('SP');
  const [uf, setUf] = useState<string>('SP');
  const [municipio, setMunicipio] = useState<string>('3550308');
  const [tpEnteGov, setTpEnteGov] = useState<string>('');

  // Seção 2: Bem ou serviço
  const [natureza, setNatureza] = useState<'ncm' | 'nbs'>('ncm');
  const [cod, setCod] = useState<string>('03061710');
  const [cst, setCst] = useState<string>('200');
  const [cClassTrib, setCClassTrib] = useState<string>('200034');
  const [baseCalculo, setBaseCalculo] = useState<string>('1.000,00');
  const [quantidade, setQuantidade] = useState<string>('1');
  const [unidade, setUnidade] = useState<string>('UN');
  const [regCst, setRegCst] = useState<string>('000');
  const [regClass, setRegClass] = useState<string>('000001');

  // Seção 3: Alíquotas nominais (%)
  const [aCbs, setACbs] = useState<string>('8,8');
  const [aIbsUf, setAIbsUf] = useState<string>('17,7');
  const [aIbsMun, setAIbsMun] = useState<string>('0');

  // Seção 4: Imposto Seletivo
  const [temIS, setTemIS] = useState<boolean>(false);
  const [isCst, setIsCst] = useState<string>('000');
  const [isClass, setIsClass] = useState<string>('000001');
  const [isBase, setIsBase] = useState<string>('');
  const [isInf, setIsInf] = useState<string>('');
  const [isAdV, setIsAdV] = useState<string>('');
  const [isAdR, setIsAdR] = useState<string>('');
  const [isQtd, setIsQtd] = useState<string>('');
  const [isUn, setIsUn] = useState<string>('');

  // Seção 5: Componentes da base de cálculo (NF-e / NFC-e)
  const [componentes, setComponentes] = useState<Record<string, string>>({});
  const [mostrarComponentes, setMostrarComponentes] = useState<boolean>(false);

  // Seção 6: NFS-e: base de cálculo e Simples Nacional
  const [nfSit, setNfSit] = useState<string>('comum');
  const [nfServ, setNfServ] = useState<string>('');
  const [nfDesc, setNfDesc] = useState<string>('');
  const [nfIss, setNfIss] = useState<string>('');
  const [nfPis, setNfPis] = useState<string>('');
  const [nfCof, setNfCof] = useState<string>('');
  const [lcPct, setLcPct] = useState<string>('');
  const [lcTot, setLcTot] = useState<string>('');
  const [lcDesc, setLcDesc] = useState<string>('');
  const [lcAj, setLcAj] = useState<string>('');
  const [docsAjuste, setDocsAjuste] = useState<DocumentoAjusteNfse[]>([]);

  // Resultado do Cálculo
  const [resultadoCalc, setResultadoCalc] = useState<any | null>(null);
  const [camposComErro, setCamposComErro] = useState<Set<string>>(new Set());

  const carregarPainelBanco = useCallback(async () => {
    setCarregandoPainel(true);
    try {
      const resp = await fetch(`${API_BASE}/rtc/painel`);
      if (resp.ok) {
        const dados = await resp.json();
        setSimulacoesSalvas(dados.simulacoes || []);
        setTabelasReceitaDb(dados.tabelasBase || []);
        if (dados.resumo) setResumoDb(dados.resumo);
      }
    } catch (err) {
      console.error('Erro ao carregar painel RTC:', err);
    } finally {
      setCarregandoPainel(false);
    }
  }, []);

  useEffect(() => {
    carregarPainelBanco();
  }, [carregarPainelBanco]);

  // Helpers de formatação fiel ao src/ui/app.js
  const brl = useCallback(
    (s: any) => {
      if (s == null || !Decimal) return '—';
      try {
        return Number(Decimal.de(s).setScale(2, 'HALF_EVEN').toString()).toLocaleString('pt-BR', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
      } catch {
        return String(s);
      }
    },
    [Decimal]
  );

  const pctTxt = useCallback(
    (s: any) => {
      if (s == null || !Decimal) return '—';
      try {
        return (
          Number(Decimal.de(s).setScale(4, 'HALF_EVEN').toString()).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 4,
          }) + '%'
        );
      } catch {
        return String(s) + '%';
      }
    },
    [Decimal]
  );

  const metaBase = useMemo(() => {
    if (!Repo) return { ultimaMigracao: 'V0059', descricao: 'Base Oficial Calculadora RTC Receita Federal' };
    return Repo.meta();
  }, [Repo]);

  const listaUfs = useMemo(() => {
    if (!Repo) return [];
    return [...Repo.listarUfs()].sort((a: any, b: any) => a.sigla.localeCompare(b.sigla));
  }, [Repo]);

  const listaMunicipios = useMemo(() => {
    if (!Repo || !uf) return [];
    return [...Repo.municipiosDaUf(uf)].sort((a: any, b: any) => a.nome.localeCompare(b.nome));
  }, [Repo, uf]);

  // Garante que o município selecionado pertença à UF atual
  useEffect(() => {
    if (listaMunicipios.length > 0 && !listaMunicipios.some((m: any) => String(m.codigo) === String(municipio))) {
      const spDefault = listaMunicipios.find((m: any) => m.nome.toLowerCase() === 'são paulo');
      setMunicipio(String(spDefault ? spDefault.codigo : listaMunicipios[0].codigo));
    }
  }, [listaMunicipios, municipio]);

  const anoFato = useMemo(() => Number((data || '2027-03-01').slice(0, 4)), [data]);
  const permiteAliquotasNominais = useMemo(
    () => anoFato >= (Motor?.ANO_LIMITE_ALIQUOTAS_NOMINAIS || 2027),
    [anoFato, Motor]
  );

  const listaCstIbsCbs = useMemo(() => {
    if (!Repo) return [];
    return Repo.listarCst(2, data || '2027-03-01');
  }, [Repo, data]);

  const listaCstIs = useMemo(() => {
    if (!Repo) return [];
    return Repo.listarCst(1, data || '2027-03-01');
  }, [Repo, data]);

  const obterClassesDeCst = useCallback(
    (cstAlvo: string) => {
      if (!Repo) return [];
      const tp = tipoDocumento !== '' ? Repo.tipoDfePorTipo(Number(tipoDocumento), data || '2027-03-01') : null;
      return Repo.listarClassificacoes(2, data || '2027-03-01', cstAlvo).filter(
        (c: any) => !tp || Repo.classificacaoVinculadaTipoDfe(c.id, tp.id, data || '2027-03-01')
      );
    },
    [Repo, tipoDocumento, data]
  );

  const listaClassTrib = useMemo(() => obterClassesDeCst(cst), [obterClassesDeCst, cst]);

  useEffect(() => {
    if (listaClassTrib.length > 0 && !listaClassTrib.some((c: any) => c.codigo === cClassTrib)) {
      setCClassTrib(listaClassTrib[0].codigo);
    }
  }, [listaClassTrib, cClassTrib]);

  const infoClassTribAtual = useMemo(() => {
    if (!Repo || !cClassTrib) return { exigeRegular: false, descricaoExtra: '' };
    const cl = Repo.buscarClassificacao(cClassTrib, 2, data || '2027-03-01');
    if (!cl) return { exigeRegular: false, descricaoExtra: '' };
    const t = Repo.buscarTratamentoClassificacao(cl.id, data || '2027-03-01');
    const exigeRegular = !!(t && t.inExigeGrupoDesoneracao);
    const pr = Repo.percentualReducao(cl.id, 2, data || '2027-03-01');
    const itemLista = Repo.listarClassificacoes(2, data || '2027-03-01', cl.cst).find(
      (x: any) => x.codigo === cl.codigo
    );
    const descricaoExtra =
      `Tipo de alíquota: ${itemLista?.tipoAliquota || '—'}` +
      (pr && !pr.isZero() ? ` · redução de ${pr.toString()}%` : '');
    return { exigeRegular, descricaoExtra, classificacao: cl };
  }, [Repo, cClassTrib, data]);

  const listaCstRegular = useMemo(
    () => listaCstIbsCbs.filter((c: any) => !['550', '800', '810', '820', '830'].includes(c.codigo)),
    [listaCstIbsCbs]
  );

  const listaClassRegular = useMemo(() => obterClassesDeCst(regCst), [obterClassesDeCst, regCst]);

  useEffect(() => {
    if (listaClassRegular.length > 0 && !listaClassRegular.some((c: any) => c.codigo === regClass)) {
      setRegClass(listaClassRegular[0].codigo);
    }
  }, [listaClassRegular, regClass]);

  const listaClassIs = useMemo(() => {
    if (!Repo) return [];
    return Repo.listarClassificacoes(1, data || '2027-03-01', isCst);
  }, [Repo, data, isCst]);

  useEffect(() => {
    if (listaClassIs.length > 0 && !listaClassIs.some((c: any) => c.codigo === isClass)) {
      setIsClass(listaClassIs[0].codigo);
    }
  }, [listaClassIs, isClass]);

  // Busca NCM / NBS e verificação de incidência de Imposto Seletivo
  const sugestoesCod = useMemo(() => {
    if (!Repo) return [];
    const v = cod.trim();
    const isNbs = natureza === 'nbs';
    if ((/^\d+$/.test(v) && v.length >= 2) || v.length >= 3) {
      return isNbs ? Repo.buscarNbs(v, data || '2027-03-01', 25) : Repo.buscarNcm(v, data || '2027-03-01', 25);
    }
    return [];
  }, [Repo, cod, natureza, data]);

  const descricaoCodigoExato = useMemo(() => {
    const v = cod.trim();
    const exato = sugestoesCod.find((a: any) => a.codigo === v);
    return exato ? exato.descricao : '';
  }, [sugestoesCod, cod]);

  const incidenciaIsDetectada = useMemo(() => {
    if (!Repo) return false;
    const v = cod.trim();
    if (natureza === 'ncm' && /^\d{8}$/.test(v)) {
      return (
        Repo.existeNcmAdValorem(v, Repo.TRIBUTO.IS, data || '2027-03-01') ||
        Repo.aliquotaAdRemProduto(v, Repo.TRIBUTO.IS, data || '2027-03-01') != null
      );
    }
    return false;
  }, [Repo, cod, natureza, data]);

  useEffect(() => {
    if (incidenciaIsDetectada && !temIS) {
      setTemIS(true);
    }
  }, [incidenciaIsDetectada]);

  // Ao selecionar uma empresa cliente do banco de dados, preenche automaticamente UF, Município e Regime
  const selecionarEmpresaCarteira = (idStr: string) => {
    setEmpresaSelecionadaId(idStr);
    if (!idStr) return;
    const emp = empresas.find((e) => String(e.id) === idStr);
    if (!emp) return;

    if (emp.regimeTributario === 'MEI') {
      setRegime('MEI');
      setRegap('');
    } else if (emp.regimeTributario === 'SIMPLES_NACIONAL') {
      setRegime('SN_ME_EPP');
      if (!regap) setRegap('3');
    } else {
      setRegime('REGULAR');
      setRegap('');
    }

    if (emp.uf && Repo?.ufExiste(emp.uf)) {
      setUfOrigem(emp.uf);
      setUf(emp.uf);
      const muns = Repo.municipiosDaUf(emp.uf);
      const encontrado = muns.find(
        (m: any) => m.nome.toLowerCase() === (emp.municipio || '').trim().toLowerCase()
      );
      if (encontrado) {
        setMunicipio(String(encontrado.codigo));
      } else if (muns.length > 0) {
        setMunicipio(String(muns[0].codigo));
      }
    }
    setTituloSimulacao(`Apuração RTC — ${emp.razaoSocial}`);
  };

  const alterarNatureza = (novaNat: 'ncm' | 'nbs') => {
    setNatureza(novaNat);
    setCod('');
    if (novaNat === 'nbs' && tipoDocumento !== '91') {
      setTipoDocumento('91');
    } else if (novaNat === 'ncm' && tipoDocumento === '91') {
      setTipoDocumento('55');
    }
  };

  // Monta o objeto perfil exatamente no formato esperado por RTC.Calculadora.calcular(perfil)
  const montarPerfilCalculo = useCallback(() => {
    const isNbs = natureza === 'nbs';
    const tpDocNum = tipoDocumento === '' ? null : Number(tipoDocumento);
    const p: any = {
      regime,
      regApIBSCBSSN: regap,
      tipoDocumento: tpDocNum,
      data: data || '2027-03-01',
      ufOrigem,
      uf,
      municipio,
      tpEnteGov,
      item: {
        ncm: isNbs ? '' : cod.trim(),
        nbs: isNbs ? cod.trim() : '',
        cst,
        cClassTrib,
        baseCalculo,
        quantidade,
        unidade,
        componentes: { ...componentes },
        aliquotasNominais: {
          cbs: permiteAliquotasNominais ? aCbs : '',
          ibsEstadual: permiteAliquotasNominais ? aIbsUf : '',
          ibsMunicipal: permiteAliquotasNominais ? aIbsMun : '',
          impostoSeletivo: {
            adValorem: isAdV,
            adRem: isAdR,
          },
        },
      },
    };

    if (infoClassTribAtual.exigeRegular) {
      p.item.tributacaoRegular = { cst: regCst, cClassTrib: regClass };
    }
    if (temIS) {
      p.item.impostoSeletivo = {
        cst: isCst,
        cClassTrib: isClass,
        baseCalculo: isBase || baseCalculo,
        impostoInformado: isInf,
        quantidade: isQtd || quantidade,
        unidade: isUn || unidade,
      };
    } else {
      delete p.item.aliquotasNominais.impostoSeletivo;
    }

    if (tpDocNum === 91 && nfServ.trim() !== '') {
      const conv = (x: string) => {
        if (!x || x.trim() === '' || !Decimal) return x;
        try {
          return Decimal.deTextoBR(x).toString();
        } catch {
          return x;
        }
      };
      p.nfse = {
        situacao: nfSit,
        vServ: conv(nfServ),
        vDescIncond: conv(nfDesc),
        vISSQN: conv(nfIss),
        vPIS: conv(nfPis),
        vCOFINS: conv(nfCof),
        documentos: docsAjuste.map((d) => ({
          tpAjusteBC: d.tpAjusteBC,
          vAjusteAplic: conv(d.vAjusteAplic),
          xTpAjusteBC: d.xTpAjusteBC,
        })),
      };
      if (nfSit === 'locacao9903') {
        p.nfse.locacao = {
          pCopropriedade: conv(lcPct),
          vTotOper: conv(lcTot),
          vDescIncondTot: conv(lcDesc),
          somaAjustesLocImoveis: conv(lcAj),
        };
      }
    }

    return p;
  }, [
    natureza,
    tipoDocumento,
    regime,
    regap,
    data,
    ufOrigem,
    uf,
    municipio,
    tpEnteGov,
    cod,
    cst,
    cClassTrib,
    baseCalculo,
    quantidade,
    unidade,
    componentes,
    permiteAliquotasNominais,
    aCbs,
    aIbsUf,
    aIbsMun,
    isAdV,
    isAdR,
    infoClassTribAtual.exigeRegular,
    regCst,
    regClass,
    temIS,
    isCst,
    isClass,
    isBase,
    isInf,
    isQtd,
    isUn,
    nfServ,
    nfSit,
    nfDesc,
    nfIss,
    nfPis,
    nfCof,
    docsAjuste,
    lcPct,
    lcTot,
    lcDesc,
    lcAj,
    Decimal,
  ]);

  const executarCalculo = async (salvarNoBanco: boolean) => {
    setFeedbackDb(null);
    const perfil = montarPerfilCalculo();

    // 1. Executa o cálculo no motor local imediatamente para resposta instantânea
    let resLocal: any = null;
    if (Calc) {
      resLocal = Calc.calcular(perfil);
      setResultadoCalc(resLocal);
      const errSet = new Set<string>();
      for (const e of resLocal.erros || []) {
        if (e.campo) errSet.add(e.campo);
      }
      setCamposComErro(errSet);
    }

    // 2. Se solicitado (ou se o cálculo foi válido e salvarAutomatico está ativo), persiste no Supabase PostgreSQL
    if (salvarNoBanco && (!resLocal || resLocal.ok)) {
      setSalvandoCalculo(true);
      try {
        const munObj = listaMunicipios.find((m: any) => String(m.codigo) === String(municipio));
        const empObj = empresas.find((e) => String(e.id) === empresaSelecionadaId);
        const tituloFinal =
          tituloSimulacao.trim() ||
          (empObj
            ? `${empObj.razaoSocial} — ${natureza.toUpperCase()} ${cod}`
            : `Simulação ${natureza.toUpperCase()} ${cod} (cClassTrib ${cClassTrib})`);

        const resp = await fetch(`${API_BASE}/rtc/calcular`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            perfil,
            salvarNoBanco: true,
            empresaId: empresaSelecionadaId ? Number(empresaSelecionadaId) : null,
            titulo: tituloFinal,
            natureza,
            descricaoNcmNbs: descricaoCodigoExato,
            municipioNome: munObj ? munObj.nome : '',
          }),
        });
        const dados = await resp.json();
        if (resp.ok) {
          if (!resLocal) setResultadoCalc(dados);
          if (dados.simulacaoSalva) {
            setFeedbackDb({
              tipo: 'sucesso',
              texto: `Simulação #${dados.simulacaoSalva.id} calculada e salva no banco de dados Supabase com sucesso!`,
            });
            await carregarPainelBanco();
          }
        } else {
          setFeedbackDb({
            tipo: 'erro',
            texto: dados.erro || 'Erro ao gravar simulação no banco de dados.',
          });
        }
      } catch (err: any) {
        setFeedbackDb({
          tipo: 'erro',
          texto: `Cálculo executado localmente, mas houve falha ao sincronizar com o servidor: ${err.message}`,
        });
      } finally {
        setSalvandoCalculo(false);
      }
    }
  };

  // Presets de Exemplo Oficiais
  const carregarExemplo = (tipo: 'cesta_basica_2027' | 'teste_2026' | 'imposto_seletivo' | 'nfse_simples') => {
    setFeedbackDb(null);
    setCamposComErro(new Set());
    setComponentes({});
    setDocsAjuste([]);

    if (tipo === 'cesta_basica_2027') {
      setRegime('REGULAR');
      setRegap('');
      setData('2027-03-01');
      setTipoDocumento('55');
      setNatureza('ncm');
      setUfOrigem('SP');
      setUf('SP');
      setMunicipio('3550308');
      setTpEnteGov('');
      setCod('03061710');
      setCst('200');
      setCClassTrib('200034');
      setBaseCalculo('1.000,00');
      setQuantidade('1');
      setUnidade('UN');
      setACbs('8,8');
      setAIbsUf('17,7');
      setAIbsMun('0');
      setTemIS(false);
      setTituloSimulacao('Exemplo Oficial Receita — Redução de Alíquota (NCM 03061710)');
    } else if (tipo === 'teste_2026') {
      setRegime('REGULAR');
      setRegap('');
      setData('2026-06-01');
      setTipoDocumento('55');
      setNatureza('ncm');
      setUfOrigem('SP');
      setUf('SP');
      setMunicipio('3550308');
      setTpEnteGov('');
      setCod('03061710');
      setCst('000');
      setCClassTrib('000001');
      setBaseCalculo('10.000,00');
      setQuantidade('1');
      setUnidade('UN');
      setACbs('');
      setAIbsUf('');
      setAIbsMun('');
      setTemIS(false);
      setTituloSimulacao('Ano-Teste 2026 — Alíquotas Oficiais Receita (CBS 0,9% / IBS 0,1%)');
    } else if (tipo === 'imposto_seletivo') {
      setRegime('REGULAR');
      setRegap('');
      setData('2027-03-01');
      setTipoDocumento('55');
      setNatureza('ncm');
      setUfOrigem('SP');
      setUf('SP');
      setMunicipio('3550308');
      setTpEnteGov('');
      setCod('22021000');
      setCst('000');
      setCClassTrib('000001');
      setBaseCalculo('5.000,00');
      setQuantidade('100');
      setUnidade('UN');
      setACbs('8,8');
      setAIbsUf('17,7');
      setAIbsMun('0');
      setTemIS(true);
      setIsCst('000');
      setIsClass('000001');
      setIsBase('5.000,00');
      setIsInf('');
      setIsAdV('10');
      setIsAdR('0');
      setIsQtd('100');
      setIsUn('UN');
      setTituloSimulacao('Simulação Imposto Seletivo + IBS/CBS (Bebidas NCM 22021000)');
    }
  };

  const limparFormulario = () => {
    setFeedbackDb(null);
    setResultadoCalc(null);
    setCamposComErro(new Set());
    setEmpresaSelecionadaId('');
    setTituloSimulacao('');
    setRegime('REGULAR');
    setRegap('');
    setTipoDocumento('55');
    setData('2027-03-01');
    setUfOrigem('SP');
    setUf('SP');
    setMunicipio('3550308');
    setTpEnteGov('');
    setNatureza('ncm');
    setCod('');
    setCst('000');
    setCClassTrib('000001');
    setBaseCalculo('');
    setQuantidade('1');
    setUnidade('UN');
    setACbs('');
    setAIbsUf('');
    setAIbsMun('');
    setTemIS(false);
    setIsBase('');
    setIsInf('');
    setIsAdV('');
    setIsAdR('');
    setIsQtd('');
    setIsUn('');
    setComponentes({});
    setNfServ('');
    setNfDesc('');
    setNfIss('');
    setNfPis('');
    setNfCof('');
    setDocsAjuste([]);
  };

  const recarregarSimulacaoDoBanco = (sim: SimulacaoRtcDB) => {
    try {
      const p = JSON.parse(sim.perfilJson);
      const r = JSON.parse(sim.resultadoJson);
      setEmpresaSelecionadaId(sim.empresaId ? String(sim.empresaId) : '');
      setTituloSimulacao(sim.titulo);
      setRegime(p.regime || 'REGULAR');
      setRegap(String(p.regApIBSCBSSN || ''));
      setTipoDocumento(p.tipoDocumento != null ? String(p.tipoDocumento) : '');
      setData(p.data || '2027-03-01');
      setUfOrigem(p.ufOrigem || 'SP');
      setUf(p.uf || 'SP');
      setMunicipio(String(p.municipio || '3550308'));
      setTpEnteGov(String(p.tpEnteGov || ''));

      const it = p.item || {};
      const isNbs = Boolean(it.nbs);
      setNatureza(isNbs ? 'nbs' : 'ncm');
      setCod(it.nbs || it.ncm || '');
      setCst(it.cst || '000');
      setCClassTrib(it.cClassTrib || '000001');
      setBaseCalculo(it.baseCalculo || '');
      setQuantidade(it.quantidade || '1');
      setUnidade(it.unidade || 'UN');
      setComponentes(it.componentes || {});

      if (it.aliquotasNominais) {
        setACbs(it.aliquotasNominais.cbs || '');
        setAIbsUf(it.aliquotasNominais.ibsEstadual || '');
        setAIbsMun(it.aliquotasNominais.ibsMunicipal || '');
        if (it.aliquotasNominais.impostoSeletivo) {
          setIsAdV(it.aliquotasNominais.impostoSeletivo.adValorem || '');
          setIsAdR(it.aliquotasNominais.impostoSeletivo.adRem || '');
        }
      }

      if (it.impostoSeletivo) {
        setTemIS(true);
        setIsCst(it.impostoSeletivo.cst || '000');
        setIsClass(it.impostoSeletivo.cClassTrib || '000001');
        setIsBase(it.impostoSeletivo.baseCalculo || '');
        setIsInf(it.impostoSeletivo.impostoInformado || '');
        setIsQtd(it.impostoSeletivo.quantidade || '');
        setIsUn(it.impostoSeletivo.unidade || '');
      } else {
        setTemIS(false);
      }

      setResultadoCalc(r);
      setSubAba('calculadora');
      setFeedbackDb({
        tipo: 'sucesso',
        texto: `Simulação #${sim.id} ("${sim.titulo}") carregada do banco de dados Supabase!`,
      });
    } catch (err) {
      console.error('Erro ao recarregar simulação:', err);
    }
  };

  const excluirSimulacaoBanco = async (id: number) => {
    try {
      const resp = await fetch(`${API_BASE}/rtc/simulacoes/${id}`, { method: 'DELETE' });
      if (resp.ok) {
        setSimulacoesSalvas((prev) => prev.filter((s) => s.id !== id));
        await carregarPainelBanco();
      }
    } catch (err) {
      console.error('Erro ao excluir simulação:', err);
    }
  };

  const simulacoesFiltradas = useMemo(() => {
    if (filtroEmpresaHistorico === 'TODAS') return simulacoesSalvas;
    return simulacoesSalvas.filter((s) => String(s.empresaId) === filtroEmpresaHistorico);
  }, [simulacoesSalvas, filtroEmpresaHistorico]);

  const renderCardTributo = (t: any) => {
    if (!t) return null;
    const off = t.apurado === false;
    return (
      <div
        key={t.nome}
        className={`rounded-2xl border p-5 bg-white shadow-sm transition-all ${
          off ? 'opacity-65 border-slate-300 border-t-4 border-t-slate-400' : 'border-slate-200 border-t-4 border-t-amber-500'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="font-bold text-slate-900 text-base">{t.nome}</h4>
          {off && (
            <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              Fora da apuração regular
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-y-2 text-xs">
          <dt className="text-slate-500">Base de cálculo</dt>
          <dd className="text-right font-semibold text-slate-800 tabular-nums">R$ {brl(t.base)}</dd>

          <dt className="text-slate-500">Alíquota nominal</dt>
          <dd className="text-right font-semibold text-slate-800 tabular-nums">{pctTxt(t.aliquotaPct)}</dd>

          {t.reducaoPct != null && (
            <>
              <dt className="text-slate-500">Redução de alíquota</dt>
              <dd className="text-right font-semibold text-emerald-700 tabular-nums">{pctTxt(t.reducaoPct)}</dd>
            </>
          )}

          {t.aliquotaEfetivaPct != null && t.reducaoPct != null && (
            <>
              <dt className="text-slate-500">Alíquota efetiva</dt>
              <dd className="text-right font-semibold text-blue-700 tabular-nums">{pctTxt(t.aliquotaEfetivaPct)}</dd>
            </>
          )}

          {t.diferimento && (
            <>
              <dt className="text-slate-500">Diferido ({pctTxt(t.diferimento.pct)})</dt>
              <dd className="text-right font-semibold text-amber-700 tabular-nums">R$ {brl(t.diferimento.valor)}</dd>
            </>
          )}

          {t.tributacaoRegular && (
            <>
              <dt className="text-slate-500">
                Trib. Regular (CST {t.tributacaoRegular.cst} / {t.tributacaoRegular.cClassTrib})
              </dt>
              <dd className="text-right font-semibold text-slate-700 tabular-nums">
                {pctTxt(t.tributacaoRegular.aliquotaPct)} (R$ {brl(t.tributacaoRegular.valor)})
              </dd>
            </>
          )}

          <dt className="text-slate-700 font-bold pt-2 border-t border-slate-100">Valor devido</dt>
          <dd className="text-right text-lg font-extrabold text-slate-900 pt-1.5 border-t border-slate-100 tabular-nums">
            R$ {brl(t.valorDevido)}
          </dd>
        </dl>

        {t.tratamento && (
          <p className="text-[11px] text-slate-500 mt-3 bg-slate-50 p-2 rounded-lg border border-slate-100">
            {t.tratamento}
          </p>
        )}

        {t.memoria && t.memoria.length > 0 && (
          <details className="mt-3 text-xs group">
            <summary className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1">
              <span>Memória de cálculo ({t.memoria.length} etapas)</span>
            </summary>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="p-2">Etapa</th>
                    <th className="p-2">Fórmula (Receita Federal)</th>
                    <th className="p-2 text-right">Resultado (8 casas)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {t.memoria.map((m: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-2 font-medium text-slate-800">
                        {m.campo}
                        {m.nota && <div className="text-[10px] text-slate-400 font-normal">{m.nota}</div>}
                      </td>
                      <td className="p-2">
                        <code className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200/60 font-mono text-[10px] break-all">
                          {m.expressao}
                        </code>
                      </td>
                      <td className="p-2 text-right font-mono font-semibold text-slate-800">{m.resultado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    );
  };

  const renderCardIS = (t: any) => {
    if (!t) {
      return (
        <div className="rounded-2xl border border-slate-200 border-t-4 border-t-slate-300 p-5 bg-white/70 opacity-75">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h4 className="font-bold text-slate-800 text-base">IS — Imposto Seletivo</h4>
            <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500">
              Sem incidência informada
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-y-2 text-xs">
            <dt className="text-slate-600 font-bold pt-2">Valor devido</dt>
            <dd className="text-right text-lg font-extrabold text-slate-700 pt-1.5 tabular-nums">R$ 0,00</dd>
          </dl>
        </div>
      );
    }

    return (
      <div className="rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 p-5 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="font-bold text-slate-900 text-base">IS — Imposto Seletivo</h4>
          <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800">
            Apurado
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-y-2 text-xs">
          <dt className="text-slate-500">Base de cálculo</dt>
          <dd className="text-right font-semibold text-slate-800 tabular-nums">R$ {brl(t.base)}</dd>

          <dt className="text-slate-500">Alíquota ad valorem</dt>
          <dd className="text-right font-semibold text-slate-800 tabular-nums">{pctTxt(t.aliquotaAdValoremPct)}</dd>

          {t.aliquotaAdRem != null && (
            <>
              <dt className="text-slate-500">Alíquota ad rem (R$/un.)</dt>
              <dd className="text-right font-semibold text-slate-800 tabular-nums">{t.aliquotaAdRem}</dd>
            </>
          )}

          <dt className="text-slate-700 font-bold pt-2 border-t border-slate-100">Valor devido</dt>
          <dd className="text-right text-lg font-extrabold text-slate-900 pt-1.5 border-t border-slate-100 tabular-nums">
            R$ {brl(t.valorDevido)}
          </dd>
        </dl>

        {t.tratamento && (
          <p className="text-[11px] text-slate-500 mt-3 bg-slate-50 p-2 rounded-lg border border-slate-100">
            {t.tratamento}
          </p>
        )}

        {t.memoria && t.memoria.length > 0 && (
          <details className="mt-3 text-xs">
            <summary className="cursor-pointer font-semibold text-blue-600 hover:text-blue-700">
              Memória de cálculo ({t.memoria.length} etapas)
            </summary>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="p-2">Etapa</th>
                    <th className="p-2">Fórmula (Receita Federal)</th>
                    <th className="p-2 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {t.memoria.map((m: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-2 font-medium text-slate-800">{m.campo}</td>
                      <td className="p-2">
                        <code className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200/60 font-mono text-[10px]">
                          {m.expressao}
                        </code>
                      </td>
                      <td className="p-2 text-right font-mono font-semibold text-slate-800">{m.resultado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* CABEÇALHO BRANDING ALENCON RTC + KPIs DO BANCO DE DADOS SUPABASE */}
      <div className="rounded-2xl bg-gradient-to-r from-[#040A2F] via-[#0B1747] to-slate-900 text-white p-6 border-b-4 border-[#C8A951] shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#C8A951]/20 border border-[#C8A951] flex items-center justify-center text-[#C8A951] shrink-0">
              <Calculator className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-xl font-extrabold tracking-tight">
                  <span>Alen</span>
                  <span className="text-[#C8A951]">con</span> · Calculadora IBS · CBS · Imposto Seletivo
                </h3>
                <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#C8A951] text-[#040A2F]">
                  Reforma Tributária ({metaBase.ultimaMigracao || 'V0059'})
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">
                Motor oficial <em>calculadora-rtc-regime-regular</em> da Receita Federal (BigDecimal 8 casas HALF_EVEN +
                JEXL) integrado à carteira de clientes e ao banco de dados PostgreSQL Supabase.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'calculadora', label: 'Calculadora Oficial RTC', icone: <Calculator className="w-4 h-4" /> },
              {
                id: 'historico_db',
                label: `Simulações no Banco (${resumoDb.totalSimulacoes})`,
                icone: <History className="w-4 h-4" />,
              },
              {
                id: 'base_receita',
                label: `Tabelas Receita no Supabase (${resumoDb.totalTabelasReceita})`,
                icone: <Database className="w-4 h-4" />,
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubAba(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                  subAba === tab.id
                    ? 'bg-[#C8A951] text-[#040A2F] shadow-md'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {tab.icone}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* KPIs rápidos do Banco de Dados */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10 text-xs">
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <span className="text-slate-400 block">Simulações Salvas (Supabase)</span>
            <strong className="text-lg font-extrabold text-white">{resumoDb.totalSimulacoes} apurações</strong>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <span className="text-slate-400 block">Total IBS Simulado (UF + Mun.)</span>
            <strong className="text-lg font-extrabold text-blue-300">R$ {brl(resumoDb.somaIbs)}</strong>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <span className="text-slate-400 block">Total CBS + Imposto Seletivo</span>
            <strong className="text-lg font-extrabold text-emerald-300">
              R$ {brl(Number(resumoDb.somaCbs) + Number(resumoDb.somaIs))}
            </strong>
          </div>
          <div className="bg-white/5 rounded-xl p-3 border border-white/10">
            <span className="text-slate-400 block">Regras Receita Sincronizadas</span>
            <strong className="text-lg font-extrabold text-[#C8A951]">
              {resumoDb.totalTabelasReceita} tabelas ({resumoDb.totalRegistrosReceita.toLocaleString('pt-BR')} linhas)
            </strong>
          </div>
        </div>
      </div>

      {feedbackDb && (
        <div
          className={`rounded-2xl p-4 border flex items-center justify-between gap-3 text-sm ${
            feedbackDb.tipo === 'sucesso'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedbackDb.tipo === 'sucesso' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span className="font-medium">{feedbackDb.texto}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackDb(null)}
            className="text-xs font-bold underline opacity-75 hover:opacity-100"
          >
            Fechar
          </button>
        </div>
      )}

      {/* ========================================================================
          SUB-ABA 1: CALCULADORA OFICIAL (6 SEÇÕES + MEMÓRIA DE CÁLCULO)
         ======================================================================== */}
      {subAba === 'calculadora' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* COLUNA ESQUERDA: FORMULÁRIO COMPLETO (SEÇÕES 1 A 6) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executarCalculo(salvarAutomaticoNoBanco);
            }}
            className="lg:col-span-6 space-y-5"
          >
            {/* VÍNCULO COM EMPRESA CLIENTE DO BANCO DE DADOS */}
            <section className="bg-white rounded-2xl border border-blue-200 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>Vínculo com Cliente da Carteira (Banco de Dados Supabase)</span>
                </h3>
                <span className="text-[10px] font-semibold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                  Auto-preenchimento
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Empresa Cliente (opcional)
                  </label>
                  <select
                    value={empresaSelecionadaId}
                    onChange={(e) => selecionarEmpresaCarteira(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Simulação avulsa (sem vínculo de cliente)</option>
                    {empresas.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.razaoSocial} ({formatarCnpjMascara(emp.cnpj)} · {emp.uf})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Identificação / Título para salvar no Banco
                  </label>
                  <input
                    type="text"
                    value={tituloSimulacao}
                    onChange={(e) => setTituloSimulacao(e.target.value)}
                    placeholder="Ex.: Simulação NF-e Mercadoria Março/2027"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={salvarAutomaticoNoBanco}
                    onChange={(e) => setSalvarAutomaticoNoBanco(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Gravar cálculo automaticamente no histórico do Supabase (`simulacoes_rtc`)</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => carregarExemplo('cesta_basica_2027')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
                  >
                    Exemplo 2027 (Redução)
                  </button>
                  <button
                    type="button"
                    onClick={() => carregarExemplo('teste_2026')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100"
                  >
                    Exemplo 2026 (0,9% / 0,1%)
                  </button>
                  <button
                    type="button"
                    onClick={() => carregarExemplo('imposto_seletivo')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-purple-50 text-purple-800 border border-purple-200 hover:bg-purple-100"
                  >
                    Exemplo Imposto Seletivo
                  </button>
                </div>
              </div>
            </section>

            {/* SEÇÃO 1: CONTRIBUINTE E OPERAÇÃO */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#040A2F] flex items-center gap-2.5 mb-4">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-extrabold">
                  1
                </span>
                <span>Contribuinte e operação</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Regime tributário do contribuinte
                  </label>
                  <select
                    value={regime}
                    onChange={(e) => setRegime(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('regime') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    {Calc &&
                      Object.entries(Calc.REGIMES).map(([k, v]: [string, any]) => (
                        <option key={k} value={k}>
                          {v.nome}
                        </option>
                      ))}
                  </select>
                  <small className="text-[11px] text-slate-500 mt-1 block">
                    {regime === 'REGULAR'
                      ? 'A Receita só implementa o regime regular; Lucro Real e Lucro Presumido têm o mesmo cálculo de IBS/CBS.'
                      : 'Interpretação: o regime define quais tributos o cálculo regular apura (veja Rastreabilidade).'}
                  </small>
                </div>

                {Calc?.REGIMES?.[regime]?.regAp && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Regime de apuração do IBS/CBS no Simples Nacional
                    </label>
                    <select
                      value={regap}
                      onChange={(e) => setRegap(e.target.value)}
                      className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                        camposComErro.has('regApIBSCBSSN') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                      }`}
                    >
                      <option value="">Selecione…</option>
                      <option value="1">1 — IBS e CBS pelo Simples Nacional (recolhidos no DAS)</option>
                      <option value="2">2 — CBS pelo Simples + IBS regular</option>
                      <option value="3">3 — IBS e CBS regulares (fora do DAS)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Documento fiscal</label>
                  <select
                    value={tipoDocumento}
                    onChange={(e) => setTipoDocumento(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('tipoDocumento') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    <option value="55">NF-e (55)</option>
                    <option value="65">NFC-e (65)</option>
                    <option value="91">NFS-e (91)</option>
                    <option value="">Não informar</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Data do fato gerador</label>
                  <input
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('data') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">UF de origem</label>
                  <select
                    value={ufOrigem}
                    onChange={(e) => setUfOrigem(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                  >
                    {listaUfs.map((u: any) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">UF de destino</label>
                  <select
                    value={uf}
                    onChange={(e) => setUf(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('uf') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    {listaUfs.map((u: any) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Município de destino (IBGE)</label>
                  <select
                    value={municipio}
                    onChange={(e) => setMunicipio(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('municipio') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    {listaMunicipios.map((m: any) => (
                      <option key={m.codigo} value={String(m.codigo)}>
                        {m.nome} (IBGE {m.codigo})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Compra governamental (ente adquirente)
                  </label>
                  <select
                    value={tpEnteGov}
                    onChange={(e) => setTpEnteGov(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                  >
                    <option value="">Não é compra governamental</option>
                    <option value="1">1 — União</option>
                    <option value="2">2 — Estado</option>
                    <option value="3">3 — Distrito Federal</option>
                    <option value="4">4 — Município</option>
                    <option value="5">5 — Consórcio público</option>
                    <option value="6">6 — Comitê Gestor do IBS</option>
                  </select>
                </div>
              </div>
            </section>

            {/* SEÇÃO 2: BEM OU SERVIÇO */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#040A2F] flex items-center gap-2.5 mb-4">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-extrabold">
                  2
                </span>
                <span>Bem ou serviço</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Natureza</label>
                  <select
                    value={natureza}
                    onChange={(e) => alterarNatureza(e.target.value as 'ncm' | 'nbs')}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                  >
                    <option value="ncm">Mercadoria (NCM — 8 dígitos)</option>
                    <option value="nbs">Serviço (NBS — 9 dígitos)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Código {natureza.toUpperCase()} (código ou descrição)
                  </label>
                  <input
                    type="text"
                    list="datalist-rtc-cod"
                    value={cod}
                    onChange={(e) => setCod(e.target.value)}
                    placeholder={natureza === 'ncm' ? "Ex.: 03061710 ou 'camarão'" : 'Ex.: 101011000'}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('ncm') || camposComErro.has('nbs')
                        ? 'border-red-500 bg-red-50'
                        : 'border-slate-300'
                    }`}
                  />
                  <datalist id="datalist-rtc-cod">
                    {sugestoesCod.map((a: any) => (
                      <option key={a.codigo} value={a.codigo}>
                        {a.descricao.slice(0, 90)}
                      </option>
                    ))}
                  </datalist>
                </div>

                {descricaoCodigoExato && (
                  <div className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs text-slate-700">
                    <strong>{natureza.toUpperCase()} {cod}:</strong> {descricaoCodigoExato}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CST (IBS/CBS)</label>
                  <select
                    value={cst}
                    onChange={(e) => setCst(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('cst') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    {listaCstIbsCbs.map((c: any) => (
                      <option key={c.codigo} value={c.codigo}>
                        {c.codigo} — {c.descricao}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Valor da operação / Base (R$)
                  </label>
                  <input
                    type="text"
                    value={baseCalculo}
                    onChange={(e) => setBaseCalculo(e.target.value)}
                    placeholder="1.000,00"
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('baseCalculo') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">cClassTrib (IBS/CBS)</label>
                  <select
                    value={cClassTrib}
                    onChange={(e) => setCClassTrib(e.target.value)}
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium ${
                      camposComErro.has('cClassTrib') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  >
                    {listaClassTrib.length === 0 ? (
                      <option value="">Nenhum cClassTrib disponível para este CST/documento</option>
                    ) : (
                      listaClassTrib.map((c: any) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.codigo} — {c.descricao}
                        </option>
                      ))
                    )}
                  </select>
                  {infoClassTribAtual.descricaoExtra && (
                    <small className="text-[11px] text-blue-700 font-medium mt-1 block">
                      {infoClassTribAtual.descricaoExtra}
                    </small>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quantidade</label>
                  <input
                    type="text"
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    placeholder="1"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Unidade</label>
                  <input
                    type="text"
                    value={unidade}
                    maxLength={6}
                    onChange={(e) => setUnidade(e.target.value)}
                    placeholder="UN"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                  />
                </div>
              </div>

              {/* SUBGRUPO: TRIBUTAÇÃO REGULAR (QUANDO EXIGIDA POR SUSPENSÃO/DESONERAÇÃO) */}
              {infoClassTribAtual.exigeRegular && (
                <div className="mt-4 pt-4 border-t border-dashed border-amber-300 bg-amber-50/50 rounded-xl p-3.5">
                  <h4 className="text-xs font-bold text-amber-900 mb-2.5">
                    Tributação regular (obrigatória para este cClassTrib — suspensão/desoneração)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">CST regular</label>
                      <select
                        value={regCst}
                        onChange={(e) => setRegCst(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs bg-white"
                      >
                        {listaCstRegular.map((c: any) => (
                          <option key={c.codigo} value={c.codigo}>
                            {c.codigo} — {c.descricao}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">cClassTrib regular</label>
                      <select
                        value={regClass}
                        onChange={(e) => setRegClass(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs bg-white"
                      >
                        {listaClassRegular.map((c: any) => (
                          <option key={c.codigo} value={c.codigo}>
                            {c.codigo} — {c.descricao}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* SEÇÃO 3: ALÍQUOTAS NOMINAIS (%) */}
            <section
              className={`bg-white rounded-2xl border border-slate-200 p-5 shadow-sm transition-opacity ${
                permiteAliquotasNominais ? 'opacity-100' : 'opacity-60'
              }`}
            >
              <h3 className="text-sm font-bold text-[#040A2F] flex items-center gap-2.5 mb-2">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-extrabold">
                  3
                </span>
                <span>
                  Alíquotas nominais (em %) <small className="font-normal text-slate-500">— obrigatórias a partir de 2027</small>
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 mb-3">
                A base da Receita <strong>não traz</strong> as alíquotas padrão de IBS/CBS por UF/município para 2027+.
                Em <strong>2026</strong> o sistema usa automaticamente as alíquotas de teste da Receita (CBS 0,9% e IBS
                0,1%).
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">CBS (%)</label>
                  <input
                    type="text"
                    disabled={!permiteAliquotasNominais}
                    value={permiteAliquotasNominais ? aCbs : '0,9 (Ref. 2026)'}
                    onChange={(e) => setACbs(e.target.value)}
                    placeholder="Ex.: 8,8"
                    className={`w-full h-10 px-3 rounded-xl border text-xs font-medium disabled:bg-slate-100 ${
                      camposComErro.has('aliquotasNominais') ? 'border-red-500 bg-red-50' : 'border-slate-300'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">IBS estadual (%)</label>
                  <input
                    type="text"
                    disabled={!permiteAliquotasNominais}
                    value={permiteAliquotasNominais ? aIbsUf : '0,1 (Ref. 2026)'}
                    onChange={(e) => setAIbsUf(e.target.value)}
                    placeholder="Ex.: 17,7"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium disabled:bg-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">IBS municipal (%)</label>
                  <input
                    type="text"
                    disabled={!permiteAliquotasNominais}
                    value={permiteAliquotasNominais ? aIbsMun : '0 (Ref. 2026)'}
                    onChange={(e) => setAIbsMun(e.target.value)}
                    placeholder="Ex.: 0"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium disabled:bg-slate-100"
                  />
                </div>
              </div>
            </section>

            {/* SEÇÃO 4: IMPOSTO SELETIVO */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-sm font-bold text-[#040A2F] flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-extrabold">
                    4
                  </span>
                  <span>Imposto Seletivo (IS)</span>
                </h3>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={temIS}
                    onChange={(e) => setTemIS(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Informar grupo de Imposto Seletivo</span>
                </label>
              </div>

              {incidenciaIsDetectada && (
                <div className="mb-3 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900 font-medium">
                  ⚠ A base da Receita aponta incidência de Imposto Seletivo para este NCM ({cod}). Informe as alíquotas
                  abaixo.
                </div>
              )}

              {temIS && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-3 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">CST do IS</label>
                    <select
                      value={isCst}
                      onChange={(e) => setIsCst(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    >
                      {listaCstIs.map((c: any) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.codigo} — {c.descricao}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">cClassTrib do IS</label>
                    <select
                      value={isClass}
                      onChange={(e) => setIsClass(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    >
                      {listaClassIs.map((c: any) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.codigo} — {c.descricao}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Base de cálculo do IS (R$)
                    </label>
                    <input
                      type="text"
                      value={isBase}
                      onChange={(e) => setIsBase(e.target.value)}
                      placeholder={baseCalculo || '1.000,00'}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      IS já incluído na base (R$) <small className="font-normal text-slate-400">(opcional)</small>
                    </label>
                    <input
                      type="text"
                      value={isInf}
                      onChange={(e) => setIsInf(e.target.value)}
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Alíquota ad valorem (%)</label>
                    <input
                      type="text"
                      value={isAdV}
                      onChange={(e) => setIsAdV(e.target.value)}
                      placeholder="Ex.: 10"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Alíquota ad rem (R$ por unidade)
                    </label>
                    <input
                      type="text"
                      value={isAdR}
                      onChange={(e) => setIsAdR(e.target.value)}
                      placeholder="Ex.: 0"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Quantidade tributável</label>
                    <input
                      type="text"
                      value={isQtd}
                      onChange={(e) => setIsQtd(e.target.value)}
                      placeholder={quantidade || '1'}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Unidade</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={isUn}
                      onChange={(e) => setIsUn(e.target.value)}
                      placeholder={unidade || 'UN'}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                </div>
              )}
            </section>

            {/* SEÇÃO 5: COMPONENTES DA BASE DE CÁLCULO (NF-e / NFC-e) */}
            {(tipoDocumento === '55' || tipoDocumento === '65') && (
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setMostrarComponentes(!mostrarComponentes)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <h3 className="text-sm font-bold text-[#040A2F] flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-extrabold">
                      5
                    </span>
                    <span>Componentes da base de cálculo (opcional — NF-e / NFC-e)</span>
                  </h3>
                  {mostrarComponentes ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>

                {mostrarComponentes && (
                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <p className="text-[11px] text-slate-500 mb-3">
                      Se preencher algum componente, a base é calculada por eles (soma vProd, vFrete, vSeg, vOutro…;
                      subtrai vDesc e tributos que saem da base) e o campo "Valor da operação" pode ficar em branco.
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {(BaseCalculo?.ELEMENTOS || []).map((e: any) => (
                        <div key={e.tag}>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {e.tag}{' '}
                            <span
                              className={`text-[10px] font-normal ${
                                e.operacao === 'SOMA' ? 'text-emerald-600' : 'text-red-600'
                              }`}
                            >
                              ({e.operacao === 'SOMA' ? 'soma' : 'subtrai'})
                            </span>
                          </label>
                          <input
                            type="text"
                            value={componentes[e.tag] || ''}
                            onChange={(ev) =>
                              setComponentes((prev) => ({ ...prev, [e.tag]: ev.target.value }))
                            }
                            placeholder="0,00"
                            className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* SEÇÃO 6: NFS-e: BASE DE CÁLCULO E SIMPLES NACIONAL */}
            {tipoDocumento === '91' && (
              <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <h3 className="text-sm font-bold text-[#040A2F] flex items-center gap-2.5 mb-3">
                  <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-extrabold">
                    6
                  </span>
                  <span>NFS-e: base de cálculo e Simples Nacional</span>
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Situação da operação</label>
                    <select
                      value={nfSit}
                      onChange={(e) => setNfSit(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    >
                      <option value="comum">Comum</option>
                      <option value="salaoParceiro">Salão parceiro</option>
                      <option value="locacao9903">Locação de imóveis (99.03)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Valor do serviço (R$)</label>
                    <input
                      type="text"
                      value={nfServ}
                      onChange={(e) => setNfServ(e.target.value)}
                      placeholder="1.000,00"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Desconto incondicionado (R$)
                    </label>
                    <input
                      type="text"
                      value={nfDesc}
                      onChange={(e) => setNfDesc(e.target.value)}
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ISSQN (R$)</label>
                    <input
                      type="text"
                      value={nfIss}
                      onChange={(e) => setNfIss(e.target.value)}
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">PIS (R$)</label>
                    <input
                      type="text"
                      value={nfPis}
                      onChange={(e) => setNfPis(e.target.value)}
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">COFINS (R$)</label>
                    <input
                      type="text"
                      value={nfCof}
                      onChange={(e) => setNfCof(e.target.value)}
                      placeholder="0,00"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium"
                    />
                  </div>
                </div>

                {nfSit === 'locacao9903' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">% de copropriedade</label>
                      <input
                        type="text"
                        value={lcPct}
                        onChange={(e) => setLcPct(e.target.value)}
                        placeholder="100"
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Valor total da operação (R$)
                      </label>
                      <input
                        type="text"
                        value={lcTot}
                        onChange={(e) => setLcTot(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Desconto incondicionado total (R$)
                      </label>
                      <input
                        type="text"
                        value={lcDesc}
                        onChange={(e) => setLcDesc(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Ajustes de locação (R$)
                      </label>
                      <input
                        type="text"
                        value={lcAj}
                        onChange={(e) => setLcAj(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="mt-4 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700">Documentos de ajuste</span>
                    <button
                      type="button"
                      onClick={() =>
                        setDocsAjuste((prev) => [
                          ...prev,
                          {
                            id: String(Date.now() + Math.random()),
                            tpAjusteBC: '101',
                            vAjusteAplic: '',
                            xTpAjusteBC: '',
                          },
                        ])
                      }
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adicionar documento de ajuste</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {docsAjuste.map((docItem, idx) => (
                      <div key={docItem.id} className="grid grid-cols-12 gap-2 items-end bg-slate-50 p-2.5 rounded-xl">
                        <div className="col-span-5">
                          <label className="block text-[10px] font-semibold text-slate-600">Tipo</label>
                          <select
                            value={docItem.tpAjusteBC}
                            onChange={(e) =>
                              setDocsAjuste((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, tpAjusteBC: e.target.value } : d))
                              )
                            }
                            className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs bg-white"
                          >
                            {Object.entries(BaseNfse?.AJUSTES || {}).map(([k, v]: [string, any]) => (
                              <option key={k} value={k}>
                                {k} — {v[0]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[10px] font-semibold text-slate-600">Valor (R$)</label>
                          <input
                            type="text"
                            value={docItem.vAjusteAplic}
                            onChange={(e) =>
                              setDocsAjuste((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, vAjusteAplic: e.target.value } : d))
                              )
                            }
                            className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs bg-white"
                          />
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[10px] font-semibold text-slate-600">Descrição (199)</label>
                          <input
                            type="text"
                            value={docItem.xTpAjusteBC}
                            onChange={(e) =>
                              setDocsAjuste((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, xTpAjusteBC: e.target.value } : d))
                              )
                            }
                            className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs bg-white"
                          />
                        </div>
                        <div className="col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setDocsAjuste((prev) => prev.filter((_, i) => i !== idx))}
                            className="h-9 px-2 text-red-600 hover:bg-red-50 rounded-lg"
                            title="Remover ajuste"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* BOTÕES DE AÇÃO */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={salvandoCalculo}
                className="h-12 px-6 rounded-xl bg-[#040A2F] hover:bg-[#0B1747] text-[#C8A951] border-2 border-[#C8A951] font-bold text-sm shadow-lg flex items-center gap-2.5 transition-all"
              >
                <Calculator className="w-5 h-5" />
                <span>
                  {salvandoCalculo
                    ? 'Calculando e Salvando...'
                    : salvarAutomaticoNoBanco
                    ? 'Calcular e Salvar no Banco'
                    : 'Calcular Tributos (IBS · CBS · IS)'}
                </span>
              </button>

              {!salvarAutomaticoNoBanco && (
                <button
                  type="button"
                  onClick={() => executarCalculo(true)}
                  disabled={salvandoCalculo}
                  className="h-12 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>Calcular & Salvar no Supabase</span>
                </button>
              )}

              <button
                type="button"
                onClick={limparFormulario}
                className="h-12 px-4 rounded-xl bg-white border border-slate-300 hover:border-[#C8A951] text-slate-700 font-semibold text-xs flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Limpar</span>
              </button>
            </div>
          </form>

          {/* COLUNA DIREITA: SAÍDA / MEMÓRIA DE CÁLCULO / DETALHAMENTO POR TRIBUTO */}
          <div className="lg:col-span-6 space-y-5">
            {!resultadoCalc ? (
              <div className="bg-white rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                  <Scale className="w-7 h-7" />
                </div>
                <h4 className="font-bold text-slate-800 text-base">
                  Pronto para Calcular IBS, CBS e Imposto Seletivo
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  Preencha os parâmetros ao lado ou clique em <strong>"Calcular e Salvar no Banco"</strong> para
                  executar o motor oficial da Receita Federal e visualizar a memória de cálculo completa com as fórmulas
                  JEXL.
                </p>
              </div>
            ) : (
              <>
                {/* ERROS DE VALIDAÇÃO OU REGRA TRIBUTÁRIA */}
                {!resultadoCalc.ok && (
                  <div className="bg-red-50 border-l-4 border-red-600 rounded-2xl p-5 space-y-2">
                    <div className="flex items-center gap-2 text-red-900 font-bold text-sm">
                      <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                      <span>Não foi possível calcular. Corrija os pontos abaixo:</span>
                    </div>
                    <ul className="space-y-1.5 text-xs text-red-800 list-disc list-inside">
                      {(resultadoCalc.erros || []).map((e: any, idx: number) => (
                        <li key={idx}>
                          {e.mensagem}{' '}
                          {e.codigo && <span className="font-mono text-[11px] opacity-80">({e.codigo})</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* AVISOS DA REGRA TRIBUTÁRIA */}
                {(resultadoCalc.avisos || []).map((aviso: string, idx: number) => (
                  <div
                    key={idx}
                    className="bg-amber-50 border-l-4 border-[#C8A951] rounded-xl p-4 text-xs text-amber-950 font-medium"
                  >
                    {aviso}
                  </div>
                ))}

                {/* RESUMO DOS TRIBUTOS APURADOS */}
                {resultadoCalc.ok && resultadoCalc.resultado && (
                  <>
                    <div className="rounded-2xl bg-[#040A2F] text-white p-6 shadow-lg border border-[#1d2a66]">
                      <div className="text-xs text-slate-300 mb-3">
                        {resultadoCalc.resultado.regime} ·{' '}
                        <span className="text-[#C8A951] font-semibold">
                          cClassTrib {resultadoCalc.resultado.classificacao?.cClassTrib}
                        </span>{' '}
                        — {resultadoCalc.resultado.classificacao?.descricao}
                      </div>

                      <div className="divide-y divide-[#1d2a66] text-sm">
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-slate-300">IBS (UF + Município)</span>
                          <span className="font-bold tabular-nums">
                            R$ {brl(resultadoCalc.resultado.totais?.IBS)}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-slate-300">CBS (Contribuição sobre Bens e Serviços)</span>
                          <span className="font-bold tabular-nums">
                            R$ {brl(resultadoCalc.resultado.totais?.CBS)}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-slate-300">Imposto Seletivo (IS)</span>
                          <span className="font-bold tabular-nums">
                            R$ {brl(resultadoCalc.resultado.totais?.IS)}
                          </span>
                        </div>
                        <div className="pt-3.5 mt-1 border-t-2 border-[#C8A951] flex items-center justify-between text-xl font-extrabold text-[#C8A951]">
                          <span>Total Apurado</span>
                          <span className="tabular-nums">
                            R$ {brl(resultadoCalc.resultado.totais?.geral)}
                          </span>
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-400 mt-3">
                        Total = soma simples dos tributos apurados. Valores exibidos com 2 casas; o cálculo interno usa
                        8 casas decimais (HALF_EVEN).
                      </p>
                    </div>

                    {resultadoCalc.resultado.baseNfse && (
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900">
                        <strong>Bases NFS-e:</strong> RG (IBS/CBS): R$ {brl(resultadoCalc.resultado.baseNfse.baseRG)} ·
                        SN (Simples Nacional):{' '}
                        {resultadoCalc.resultado.baseNfse.baseSN == null
                          ? 'não se aplica'
                          : `R$ ${brl(resultadoCalc.resultado.baseNfse.baseSN)}`}
                      </div>
                    )}

                    {resultadoCalc.resultado.basesComponentes && (
                      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900">
                        <strong>Bases pelos componentes:</strong> RG: R${' '}
                        {brl(resultadoCalc.resultado.basesComponentes.RG)} · IS: R${' '}
                        {brl(resultadoCalc.resultado.basesComponentes.IS)} · SN: R${' '}
                        {brl(resultadoCalc.resultado.basesComponentes.SN)}
                      </div>
                    )}

                    {/* CARDS DOS 4 TRIBUTOS COM MEMÓRIA DE CÁLCULO */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {renderCardTributo(resultadoCalc.resultado.IBSUF)}
                      {renderCardTributo(resultadoCalc.resultado.IBSMun)}
                      {renderCardTributo(resultadoCalc.resultado.CBS)}
                      {renderCardIS(resultadoCalc.resultado.IS)}
                    </div>

                    {/* COMPRA GOVERNAMENTAL */}
                    {resultadoCalc.resultado.gIBSCBS?.gTribCompraGov && (
                      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                        <h4 className="font-bold text-slate-900 text-sm mb-3">
                          Compra governamental (após redistribuição entre entes)
                        </h4>
                        <dl className="grid grid-cols-2 gap-y-2 text-xs">
                          <dt className="text-slate-500">CBS</dt>
                          <dd className="text-right font-semibold">
                            {pctTxt(resultadoCalc.resultado.gIBSCBS.gTribCompraGov.pAliqCBS)} → R${' '}
                            {brl(resultadoCalc.resultado.gIBSCBS.gTribCompraGov.vTribCBS)}
                          </dd>
                          <dt className="text-slate-500">IBS UF</dt>
                          <dd className="text-right font-semibold">
                            {pctTxt(resultadoCalc.resultado.gIBSCBS.gTribCompraGov.pAliqIBSUF)} → R${' '}
                            {brl(resultadoCalc.resultado.gIBSCBS.gTribCompraGov.vTribIBSUF)}
                          </dd>
                          <dt className="text-slate-500">IBS Município</dt>
                          <dd className="text-right font-semibold">
                            {pctTxt(resultadoCalc.resultado.gIBSCBS.gTribCompraGov.pAliqIBSMun)} → R${' '}
                            {brl(resultadoCalc.resultado.gIBSCBS.gTribCompraGov.vTribIBSMun)}
                          </dd>
                        </dl>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          SUB-ABA 2: HISTÓRICO DE SIMULAÇÕES SALVAS NO SUPABASE (`simulacoes_rtc`)
         ======================================================================== */}
      {subAba === 'historico_db' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-slate-50/60">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Histórico de Apurações & Simulações Salvas no Banco (`simulacoes_rtc`)
              </h3>
              <p className="text-xs text-slate-500">
                Todas as simulações ficam armazenadas no PostgreSQL Supabase com RLS ativo e memória de cálculo
                completa. Clique em "Carregar na Calculadora" para reabrir qualquer operação.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={filtroEmpresaHistorico}
                onChange={(e) => setFiltroEmpresaHistorico(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-300 text-xs font-medium bg-white"
              >
                <option value="TODAS">Todas as empresas ({simulacoesSalvas.length})</option>
                {empresas.map((emp) => (
                  <option key={emp.id} value={String(emp.id)}>
                    {emp.razaoSocial}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={carregarPainelBanco}
                className="h-10 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${carregandoPainel ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase text-[11px]">
                  <th className="py-3 px-4">ID / Data</th>
                  <th className="py-3 px-4">Título / Empresa Cliente</th>
                  <th className="py-3 px-4">Operação (NCM/NBS · CST · cClassTrib)</th>
                  <th className="py-3 px-4 text-right">Base (R$)</th>
                  <th className="py-3 px-4 text-right">IBS Total</th>
                  <th className="py-3 px-4 text-right">CBS</th>
                  <th className="py-3 px-4 text-right">IS</th>
                  <th className="py-3 px-4 text-right">Total Geral</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {simulacoesFiltradas.map((sim) => (
                  <tr key={sim.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-slate-800">#{sim.id}</div>
                      <div className="text-[11px] text-slate-400">Fato: {sim.dataFatoGerador}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{sim.titulo}</div>
                      <div className="text-[11px] text-slate-500">
                        {sim.empresa ? `${sim.empresa.razaoSocial} (${sim.ufDestino})` : `Simulação Avulsa (${sim.ufDestino} — ${sim.municipioNome || sim.municipioCodigo})`}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-800">
                        {sim.natureza.toUpperCase()} {sim.codigoNcmNbs} · CST {sim.cst} · cClass {sim.cClassTrib}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">
                        {sim.descricaoClassTrib || sim.descricaoNcmNbs}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                      R$ {brl(sim.valorOperacao)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-blue-700 tabular-nums">
                      R$ {brl(sim.valorIbsTotal)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                      R$ {brl(sim.valorCbs)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold text-amber-700 tabular-nums">
                      R$ {brl(sim.valorIs)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-extrabold text-slate-900 tabular-nums">
                      R$ {brl(sim.valorTotalGeral)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => recarregarSimulacaoDoBanco(sim)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold text-xs"
                        >
                          Carregar na Calculadora
                        </button>
                        <button
                          type="button"
                          onClick={() => excluirSimulacaoBanco(sim.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          title="Excluir simulação"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {simulacoesFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-400">
                      Nenhuma simulação encontrada para o filtro selecionado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================================
          SUB-ABA 3: TABELAS DA RECEITA FEDERAL NO SUPABASE & RASTREABILIDADE
         ======================================================================== */}
      {subAba === 'base_receita' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="font-bold text-slate-900 text-base mb-1">
              Catálogo Oficial da Receita Federal Sincronizado no Banco Supabase (`tabelas_base_rtc`)
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Todas as 36 tabelas geradas a partir das migrações Flyway (até <strong>V0059</strong>) do repositório
              oficial <em>calculadora-rtc-regime-regular</em> estão indexadas no nosso banco PostgreSQL.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {tabelasReceitaDb.map((tb) => {
                let cols: string[] = [];
                try {
                  cols = JSON.parse(tb.colunasJson);
                } catch {
                  cols = [];
                }
                return (
                  <div
                    key={tb.id}
                    className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/60 hover:bg-white transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-slate-900 truncate">{tb.nomeTabela}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 shrink-0">
                        {tb.totalRegistros.toLocaleString('pt-BR')} reg.
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1.5 truncate" title={cols.join(', ')}>
                      Colunas ({cols.length}): {cols.slice(0, 3).join(', ')}
                      {cols.length > 3 ? '…' : ''}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-3 text-xs text-slate-700 leading-relaxed">
            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <span>Rastreabilidade: O que veio da Receita Federal × O que foi interpretado</span>
            </h4>
            <ul className="list-disc list-inside space-y-1.5">
              <li>
                <strong>Fórmulas JEXL e Aritmética BigDecimal:</strong> Extraídas diretamente da tabela{' '}
                <code>TRATAMENTO_TRIBUTARIO</code> (migração V0059), executadas com 8 casas internas e arredondamento{' '}
                <code>HALF_EVEN</code> / <code>DECIMAL128</code>.
              </li>
              <li>
                <strong>Alíquotas de 2026 vs 2027+:</strong> Em 2026 o motor utiliza as alíquotas de referência da
                própria base da Receita (CBS 0,9%, IBS-UF 0,1%, IBS-Mun 0%). A partir de 2027 as alíquotas nominais são
                informadas na Seção 3.
              </li>
              <li>
                <strong>Mapeamento de Regimes (Regular, Simples Nacional ME/EPP, MEI):</strong> Conforme documentado em{' '}
                <code>RASTREABILIDADE.md</code>, a Receita implementa o regime regular e a base da NFS-e para o Simples
                Nacional (opções 1, 2 e 3 de <code>regApIBSCBSSN</code>).
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}


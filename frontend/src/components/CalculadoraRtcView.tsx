import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Calculator,
  History,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Trash2,
  RotateCcw,
  Plus,
  ChevronDown,
  ChevronRight,
  Sparkles,
  FileText,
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

interface SimulacaoRtcItem {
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

export function CalculadoraRtcView({ empresas }: { empresas: EmpresaCliente[] }) {
  const RTC = typeof window !== 'undefined' ? window.RTC : null;
  const Repo = RTC?.Repo;
  const Calc = RTC?.Calculadora;
  const Decimal = RTC?.Decimal;
  const BaseCalculo = RTC?.BaseCalculo;
  const BaseNfse = RTC?.BaseNfse;
  const Motor = RTC?.Motor;

  const [abaInterna, setAbaInterna] = useState<'calculadora' | 'historico'>('calculadora');
  const [historico, setHistorico] = useState<SimulacaoRtcItem[]>([]);
  const [filtroCliente, setFiltroCliente] = useState<string>('TODAS');

  // Cliente selecionado (opcional, integrado diretamente na Seção 1)
  const [empresaSelecionadaId, setEmpresaSelecionadaId] = useState<string>('');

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

  const carregarHistoricoSilencioso = useCallback(async () => {
    try {
      const resp = await fetch(`${API_BASE}/rtc/painel`);
      if (resp.ok) {
        const dados = await resp.json();
        setHistorico(dados.simulacoes || []);
      }
    } catch {
      // Silencioso
    }
  }, []);

  useEffect(() => {
    carregarHistoricoSilencioso();
  }, [carregarHistoricoSilencioso]);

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
    if (!Repo) return { ultimaMigracao: 'V0059', descricao: 'Base de dados da Receita Federal' };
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

  // Calcula o exemplo inicial automaticamente ao abrir a tela para que a coluna da direita nunca fique vazia
  useEffect(() => {
    if (Calc && !resultadoCalc) {
      const resInicial = Calc.calcular(montarPerfilCalculo());
      setResultadoCalc(resInicial);
    }
  }, [Calc, resultadoCalc, montarPerfilCalculo]);

  const executarCalculo = async () => {
    const perfil = montarPerfilCalculo();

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

    // Persiste silenciosamente em segundo plano quando o cálculo é válido
    if (!resLocal || resLocal.ok) {
      try {
        const munObj = listaMunicipios.find((m: any) => String(m.codigo) === String(municipio));
        const empObj = empresas.find((e) => String(e.id) === empresaSelecionadaId);
        const tituloAuto = empObj
          ? `${empObj.razaoSocial} — ${natureza.toUpperCase()} ${cod}`
          : `Apuração ${natureza.toUpperCase()} ${cod} (cClassTrib ${cClassTrib})`;

        const resp = await fetch(`${API_BASE}/rtc/calcular`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            perfil,
            salvarNoBanco: true,
            empresaId: empresaSelecionadaId ? Number(empresaSelecionadaId) : null,
            titulo: tituloAuto,
            natureza,
            descricaoNcmNbs: descricaoCodigoExato,
            municipioNome: munObj ? munObj.nome : '',
          }),
        });
        if (resp.ok) {
          const dados = await resp.json();
          if (!resLocal) setResultadoCalc(dados);
          carregarHistoricoSilencioso();
        }
      } catch {
        // Silencioso: o cálculo local já foi exibido na tela
      }
    }
  };

  const carregarExemplo = () => {
    setCamposComErro(new Set());
    setComponentes({});
    setDocsAjuste([]);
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

    if (Calc) {
      const pExemplo = {
        regime: 'REGULAR',
        regApIBSCBSSN: '',
        tipoDocumento: 55,
        data: '2027-03-01',
        ufOrigem: 'SP',
        uf: 'SP',
        municipio: '3550308',
        tpEnteGov: '',
        item: {
          ncm: '03061710',
          nbs: '',
          cst: '200',
          cClassTrib: '200034',
          baseCalculo: '1.000,00',
          quantidade: '1',
          unidade: 'UN',
          componentes: {},
          aliquotasNominais: {
            cbs: '8,8',
            ibsEstadual: '17,7',
            ibsMunicipal: '0',
          },
        },
      };
      setResultadoCalc(Calc.calcular(pExemplo));
    }
  };

  const limparFormulario = () => {
    setResultadoCalc(null);
    setCamposComErro(new Set());
    setEmpresaSelecionadaId('');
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

  const reabrirCalculoHistorico = (sim: SimulacaoRtcItem) => {
    try {
      const p = JSON.parse(sim.perfilJson);
      const r = JSON.parse(sim.resultadoJson);
      setEmpresaSelecionadaId(sim.empresaId ? String(sim.empresaId) : '');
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
      setAbaInterna('calculadora');
    } catch (err) {
      console.error('Erro ao reabrir cálculo:', err);
    }
  };

  const excluirDoHistorico = async (id: number) => {
    try {
      const resp = await fetch(`${API_BASE}/rtc/simulacoes/${id}`, { method: 'DELETE' });
      if (resp.ok) {
        setHistorico((prev) => prev.filter((s) => s.id !== id));
      }
    } catch {
      // Silencioso
    }
  };

  const historicoFiltrado = useMemo(() => {
    if (filtroCliente === 'TODAS') return historico;
    return historico.filter((s) => String(s.empresaId) === filtroCliente);
  }, [historico, filtroCliente]);

  const renderCardTributo = (t: any) => {
    if (!t) return null;
    const off = t.apurado === false;
    return (
      <article
        key={t.nome}
        className={`rounded-xl border p-4 bg-white shadow-sm ${
          off
            ? 'opacity-65 border-slate-200 border-t-4 border-t-slate-400'
            : 'border-slate-200 border-t-4 border-t-[#C8A951]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h4 className="font-bold text-[#040A2F] text-sm">{t.nome}</h4>
          {off && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              fora da apuração regular
            </span>
          )}
        </div>

        <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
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
                Trib. regular ({t.tributacaoRegular.cst}/{t.tributacaoRegular.cClassTrib})
              </dt>
              <dd className="text-right font-semibold text-slate-700 tabular-nums">
                {pctTxt(t.tributacaoRegular.aliquotaPct)} · R$ {brl(t.tributacaoRegular.valor)}
              </dd>
            </>
          )}

          <dt className="text-slate-700 font-bold pt-2 mt-1 border-t border-slate-100">Valor devido</dt>
          <dd className="text-right text-lg font-extrabold text-[#040A2F] pt-1.5 mt-1 border-t border-slate-100 tabular-nums">
            R$ {brl(t.valorDevido)}
          </dd>
        </dl>

        {t.tratamento && <p className="text-[11px] text-slate-500 mt-2">{t.tratamento}</p>}

        {t.memoria && t.memoria.length > 0 && (
          <details className="mt-2.5 text-xs">
            <summary className="cursor-pointer font-semibold text-[#040A2F] hover:text-blue-700">
              Memória de cálculo
            </summary>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="p-1.5">Etapa</th>
                    <th className="p-1.5">Fórmula (da Receita)</th>
                    <th className="p-1.5 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {t.memoria.map((m: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-1.5 font-medium text-slate-800">
                        {m.campo}
                        {m.nota && <div className="text-[10px] text-slate-400 font-normal">{m.nota}</div>}
                      </td>
                      <td className="p-1.5">
                        <code className="px-1.5 py-0.5 rounded bg-[#f3f1e8] text-slate-800 font-mono text-[10px] break-all">
                          {m.expressao}
                        </code>
                      </td>
                      <td className="p-1.5 text-right font-mono font-semibold text-slate-800">{m.resultado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </article>
    );
  };

  const renderCardIS = (t: any) => {
    if (!t) {
      return (
        <article className="rounded-xl border border-slate-200 border-t-4 border-t-slate-300 p-4 bg-white opacity-65">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h4 className="font-bold text-[#040A2F] text-sm">IS</h4>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
              sem incidência informada
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
            <dt className="text-slate-700 font-bold pt-1">Valor devido</dt>
            <dd className="text-right text-lg font-extrabold text-[#040A2F] tabular-nums">R$ 0,00</dd>
          </dl>
        </article>
      );
    }

    return (
      <article className="rounded-xl border border-slate-200 border-t-4 border-t-[#C8A951] p-4 bg-white shadow-sm">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <h4 className="font-bold text-[#040A2F] text-sm">IS — Imposto Seletivo</h4>
        </div>
        <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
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

          <dt className="text-slate-700 font-bold pt-2 mt-1 border-t border-slate-100">Valor devido</dt>
          <dd className="text-right text-lg font-extrabold text-[#040A2F] pt-1.5 mt-1 border-t border-slate-100 tabular-nums">
            R$ {brl(t.valorDevido)}
          </dd>
        </dl>

        {t.tratamento && <p className="text-[11px] text-slate-500 mt-2">{t.tratamento}</p>}

        {t.memoria && t.memoria.length > 0 && (
          <details className="mt-2.5 text-xs">
            <summary className="cursor-pointer font-semibold text-[#040A2F] hover:text-blue-700">
              Memória de cálculo
            </summary>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="p-1.5">Etapa</th>
                    <th className="p-1.5">Fórmula (da Receita)</th>
                    <th className="p-1.5 text-right">Resultado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {t.memoria.map((m: any, idx: number) => (
                    <tr key={idx}>
                      <td className="p-1.5 font-medium text-slate-800">{m.campo}</td>
                      <td className="p-1.5">
                        <code className="px-1.5 py-0.5 rounded bg-[#f3f1e8] text-slate-800 font-mono text-[10px]">
                          {m.expressao}
                        </code>
                      </td>
                      <td className="p-1.5 text-right font-mono font-semibold text-slate-800">{m.resultado}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* TOPO FIEL AO DESIGN ORIGINAL DA CALCULADORA ALENCON */}
      <div className="rounded-2xl bg-[#040A2F] text-white px-6 py-4 border-b-4 border-[#C8A951] shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5 flex-wrap">
          <div className="leading-none">
            <div className="text-2xl font-extrabold tracking-tight">
              <span>Alen</span>
              <span className="text-[#C8A951]">con</span>
            </div>
            <small className="block text-[9px] tracking-[0.25em] uppercase text-slate-300 mt-1">
              Além da contabilidade
            </small>
          </div>
          <div className="h-8 w-px bg-white/15 hidden sm:block" />
          <div>
            <h3 className="text-lg font-bold text-white leading-snug">
              Calculadora IBS · CBS · Imposto Seletivo
            </h3>
            <p className="text-xs text-[#b9c0e0]">
              Base de dados da Receita: {metaBase.ultimaMigracao || 'V0059'} —{' '}
              {metaBase.descricao || 'calculadora-rtc-regime-regular'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAbaInterna('calculadora')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
              abaInterna === 'calculadora'
                ? 'bg-[#C8A951] text-[#040A2F]'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Calculadora</span>
          </button>

          {historico.length > 0 && (
            <button
              type="button"
              onClick={() => setAbaInterna('historico')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                abaInterna === 'historico'
                  ? 'bg-[#C8A951] text-[#040A2F]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Histórico ({historico.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* ========================================================================
          TELA PRINCIPAL DA CALCULADORA (LAYOUT 2 COLUNAS FIEL AO INDEX.HTML)
         ======================================================================== */}
      {abaInterna === 'calculadora' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* COLUNA ESQUERDA: FORMULÁRIO (SEÇÕES 1 A 6) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executarCalculo();
            }}
            className="lg:col-span-5 space-y-4"
          >
            {/* SEÇÃO 1: CONTRIBUINTE E OPERAÇÃO */}
            <section className="bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm">
              <h2 className="text-sm font-bold text-[#040A2F] flex items-center gap-2 mb-3">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-bold shrink-0">
                  1
                </span>
                <span>Contribuinte e operação</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {empresas.length > 0 && (
                  <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Cliente da carteira (opcional — preenche UF, município e regime)</span>
                    <select
                      value={empresaSelecionadaId}
                      onChange={(e) => selecionarEmpresaCarteira(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] bg-slate-50/70 text-xs font-normal text-slate-800 focus:outline-none focus:border-[#C8A951]"
                    >
                      <option value="">Preenchimento manual avulso</option>
                      {empresas.map((emp) => (
                        <option key={emp.id} value={String(emp.id)}>
                          {emp.razaoSocial} ({formatarCnpjMascara(emp.cnpj)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Regime tributário do contribuinte</span>
                  <select
                    value={regime}
                    onChange={(e) => setRegime(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 focus:outline-none focus:border-[#C8A951] ${
                      camposComErro.has('regime') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  >
                    {Calc &&
                      Object.entries(Calc.REGIMES).map(([k, v]: [string, any]) => (
                        <option key={k} value={k}>
                          {v.nome}
                        </option>
                      ))}
                  </select>
                  <small className="text-[11px] font-normal text-slate-500">
                    {regime === 'REGULAR'
                      ? 'A Receita só implementa o regime regular; Lucro Real e Lucro Presumido têm o mesmo cálculo de IBS/CBS.'
                      : 'Interpretação: o regime define quais tributos o cálculo regular apura.'}
                  </small>
                </label>

                {Calc?.REGIMES?.[regime]?.regAp && (
                  <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Regime de apuração do IBS/CBS no Simples</span>
                    <select
                      value={regap}
                      onChange={(e) => setRegap(e.target.value)}
                      className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                        camposComErro.has('regApIBSCBSSN') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                      }`}
                    >
                      <option value="">Selecione…</option>
                      <option value="1">1 — IBS e CBS pelo Simples Nacional</option>
                      <option value="2">2 — CBS pelo Simples + IBS regular</option>
                      <option value="3">3 — IBS e CBS regulares</option>
                    </select>
                  </label>
                )}

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Documento fiscal</span>
                  <select
                    value={tipoDocumento}
                    onChange={(e) => setTipoDocumento(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('tipoDocumento') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  >
                    <option value="55">NF-e (55)</option>
                    <option value="65">NFC-e (65)</option>
                    <option value="91">NFS-e (91)</option>
                    <option value="">Não informar</option>
                  </select>
                </label>

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Data do fato gerador</span>
                  <input
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('data') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  />
                </label>

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>UF de origem</span>
                  <select
                    value={ufOrigem}
                    onChange={(e) => setUfOrigem(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                  >
                    {listaUfs.map((u: any) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>UF de destino</span>
                  <select
                    value={uf}
                    onChange={(e) => setUf(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('uf') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  >
                    {listaUfs.map((u: any) => (
                      <option key={u.sigla} value={u.sigla}>
                        {u.sigla} — {u.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Município de destino</span>
                  <select
                    value={municipio}
                    onChange={(e) => setMunicipio(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('municipio') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  >
                    {listaMunicipios.map((m: any) => (
                      <option key={m.codigo} value={String(m.codigo)}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Compra governamental (ente adquirente)</span>
                  <select
                    value={tpEnteGov}
                    onChange={(e) => setTpEnteGov(e.target.value)}
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                  >
                    <option value="">Não é compra governamental</option>
                    <option value="1">União</option>
                    <option value="2">Estado</option>
                    <option value="3">Distrito Federal</option>
                    <option value="4">Município</option>
                    <option value="5">Consórcio público</option>
                    <option value="6">Comitê Gestor do IBS</option>
                  </select>
                </label>
              </div>
            </section>

            {/* SEÇÃO 2: BEM OU SERVIÇO */}
            <section className="bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm">
              <h2 className="text-sm font-bold text-[#040A2F] flex items-center gap-2 mb-3">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-bold shrink-0">
                  2
                </span>
                <span>Bem ou serviço</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Natureza</span>
                  <select
                    value={natureza}
                    onChange={(e) => alterarNatureza(e.target.value as 'ncm' | 'nbs')}
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                  >
                    <option value="ncm">Mercadoria (NCM)</option>
                    <option value="nbs">Serviço (NBS)</option>
                  </select>
                </label>

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Código {natureza.toUpperCase()} (código ou descrição)</span>
                  <input
                    type="text"
                    list="lista-cod-rtc"
                    value={cod}
                    onChange={(e) => setCod(e.target.value)}
                    placeholder="ex.: 22021000 ou 'camarão'"
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('ncm') || camposComErro.has('nbs')
                        ? 'border-red-600 bg-red-50'
                        : 'border-[#c9c5b5]'
                    }`}
                  />
                  <datalist id="lista-cod-rtc">
                    {sugestoesCod.map((a: any) => (
                      <option key={a.codigo} value={a.codigo}>
                        {a.descricao.slice(0, 90)}
                      </option>
                    ))}
                  </datalist>
                </label>

                {descricaoCodigoExato && (
                  <div className="sm:col-span-2 text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200">
                    {descricaoCodigoExato}
                  </div>
                )}

                <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>CST (IBS/CBS)</span>
                  <select
                    value={cst}
                    onChange={(e) => setCst(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('cst') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  >
                    {listaCstIbsCbs.map((c: any) => (
                      <option key={c.codigo} value={c.codigo}>
                        {c.codigo} — {c.descricao}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>cClassTrib (IBS/CBS)</span>
                  <select
                    value={cClassTrib}
                    onChange={(e) => setCClassTrib(e.target.value)}
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('cClassTrib') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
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
                    <small className="text-[11px] font-normal text-slate-500">
                      {infoClassTribAtual.descricaoExtra}
                    </small>
                  )}
                </label>

                <label className="sm:col-span-2 flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Valor da operação / base de cálculo (R$)</span>
                  <input
                    type="text"
                    value={baseCalculo}
                    onChange={(e) => setBaseCalculo(e.target.value)}
                    placeholder="1.000,00"
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 ${
                      camposComErro.has('baseCalculo') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  />
                </label>

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Quantidade</span>
                  <input
                    type="text"
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    placeholder="1"
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                  />
                </label>

                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>Unidade</span>
                  <input
                    type="text"
                    value={unidade}
                    maxLength={6}
                    onChange={(e) => setUnidade(e.target.value)}
                    placeholder="UN"
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                  />
                </label>
              </div>

              {infoClassTribAtual.exigeRegular && (
                <div className="mt-3.5 pt-3 border-t border-dashed border-[#e3dfd2]">
                  <h3 className="text-xs font-bold text-[#040A2F] mb-2">
                    Tributação regular (obrigatória para este cClassTrib — suspensão/desoneração)
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5">
                    <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                      <span>CST regular</span>
                      <select
                        value={regCst}
                        onChange={(e) => setRegCst(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                      >
                        {listaCstRegular.map((c: any) => (
                          <option key={c.codigo} value={c.codigo}>
                            {c.codigo} — {c.descricao}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                      <span>cClassTrib regular</span>
                      <select
                        value={regClass}
                        onChange={(e) => setRegClass(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                      >
                        {listaClassRegular.map((c: any) => (
                          <option key={c.codigo} value={c.codigo}>
                            {c.codigo} — {c.descricao}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}
            </section>

            {/* SEÇÃO 3: ALÍQUOTAS NOMINAIS */}
            <section
              className={`bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm ${
                permiteAliquotasNominais ? 'opacity-100' : 'opacity-60'
              }`}
            >
              <h2 className="text-sm font-bold text-[#040A2F] flex items-center gap-2 mb-1.5">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-bold shrink-0">
                  3
                </span>
                <span>
                  Alíquotas nominais (em %) <small className="font-normal text-slate-500">— obrigatórias a partir de 2027</small>
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 mb-3">
                A base da Receita <b>não traz</b> as alíquotas padrão de IBS/CBS por UF/município. Informe as que valem
                para a operação. Em 2026 o sistema usa as alíquotas de teste da própria Receita (CBS 0,9% e IBS 0,1%).
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>CBS (%)</span>
                  <input
                    type="text"
                    disabled={!permiteAliquotasNominais}
                    value={permiteAliquotasNominais ? aCbs : ''}
                    onChange={(e) => setACbs(e.target.value)}
                    placeholder="ex.: 8,8"
                    className={`h-9 px-2.5 rounded-lg border text-xs font-normal text-slate-800 disabled:bg-slate-100 ${
                      camposComErro.has('aliquotasNominais') ? 'border-red-600 bg-red-50' : 'border-[#c9c5b5]'
                    }`}
                  />
                </label>
                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>IBS estadual (%)</span>
                  <input
                    type="text"
                    disabled={!permiteAliquotasNominais}
                    value={permiteAliquotasNominais ? aIbsUf : ''}
                    onChange={(e) => setAIbsUf(e.target.value)}
                    placeholder="ex.: 17,7"
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800 disabled:bg-slate-100"
                  />
                </label>
                <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                  <span>IBS municipal (%)</span>
                  <input
                    type="text"
                    disabled={!permiteAliquotasNominais}
                    value={permiteAliquotasNominais ? aIbsMun : ''}
                    onChange={(e) => setAIbsMun(e.target.value)}
                    placeholder="ex.: 0"
                    className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800 disabled:bg-slate-100"
                  />
                </label>
              </div>
            </section>

            {/* SEÇÃO 4: IMPOSTO SELETIVO */}
            <section className="bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm">
              <h2 className="text-sm font-bold text-[#040A2F] flex items-center gap-2 mb-2.5">
                <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-bold shrink-0">
                  4
                </span>
                <span>Imposto Seletivo</span>
              </h2>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#040A2F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={temIS}
                  onChange={(e) => setTemIS(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Informar grupo de Imposto Seletivo</span>
              </label>

              {incidenciaIsDetectada && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                  ⚠ A base da Receita aponta incidência de Imposto Seletivo para este NCM. Marque a opção e informe as
                  alíquotas.
                </p>
              )}

              {temIS && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-100">
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>CST do IS</span>
                    <select
                      value={isCst}
                      onChange={(e) => setIsCst(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    >
                      {listaCstIs.map((c: any) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.codigo} — {c.descricao}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>cClassTrib do IS</span>
                    <select
                      value={isClass}
                      onChange={(e) => setIsClass(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    >
                      {listaClassIs.map((c: any) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.codigo} — {c.descricao}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Base de cálculo do IS (R$)</span>
                    <input
                      type="text"
                      value={isBase}
                      onChange={(e) => setIsBase(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    />
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>IS já incluído na base (R$)</span>
                    <input
                      type="text"
                      value={isInf}
                      onChange={(e) => setIsInf(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    />
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Alíquota ad valorem (%)</span>
                    <input
                      type="text"
                      value={isAdV}
                      onChange={(e) => setIsAdV(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    />
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Alíquota ad rem (R$/un.)</span>
                    <input
                      type="text"
                      value={isAdR}
                      onChange={(e) => setIsAdR(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    />
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Quantidade tributável</span>
                    <input
                      type="text"
                      value={isQtd}
                      onChange={(e) => setIsQtd(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    />
                  </label>

                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Unidade</span>
                    <input
                      type="text"
                      maxLength={6}
                      value={isUn}
                      onChange={(e) => setIsUn(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal text-slate-800"
                    />
                  </label>
                </div>
              )}
            </section>

            {/* SEÇÃO 5: COMPONENTES DA BASE DE CÁLCULO (NF-e / NFC-e) */}
            {(tipoDocumento === '55' || tipoDocumento === '65') && (
              <section className="bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm">
                <button
                  type="button"
                  onClick={() => setMostrarComponentes(!mostrarComponentes)}
                  className="w-full flex items-center justify-between text-left"
                >
                  <h2 className="text-sm font-bold text-[#040A2F] flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-bold shrink-0">
                      5
                    </span>
                    <span>Componentes da base de cálculo (opcional — NF-e/NFC-e)</span>
                  </h2>
                  {mostrarComponentes ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>

                {mostrarComponentes && (
                  <div className="mt-3 pt-3 border-t border-slate-100">
                    <p className="text-[11px] text-slate-500 mb-3">
                      Se preencher algum componente, a base é calculada por eles (soma vProd, vFrete, vSeg, vOutro…;
                      subtrai vDesc, tributos que saem da base) e o campo “valor da operação” deve ficar em branco ou
                      igual ao calculado.
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(BaseCalculo?.ELEMENTOS || []).map((e: any) => (
                        <label key={e.tag} className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                          <span>
                            {e.tag}{' '}
                            <small className="font-normal text-slate-500">
                              {e.operacao === 'SOMA' ? 'soma' : 'subtrai'}
                            </small>
                          </span>
                          <input
                            type="text"
                            value={componentes[e.tag] || ''}
                            onChange={(ev) =>
                              setComponentes((prev) => ({ ...prev, [e.tag]: ev.target.value }))
                            }
                            className="h-8 px-2 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* SEÇÃO 6: NFS-e: BASE DE CÁLCULO E SIMPLES NACIONAL */}
            {tipoDocumento === '91' && (
              <section className="bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm">
                <h2 className="text-sm font-bold text-[#040A2F] flex items-center gap-2 mb-3">
                  <span className="w-6 h-6 rounded-full bg-[#040A2F] text-[#C8A951] inline-flex items-center justify-center text-xs font-bold shrink-0">
                    6
                  </span>
                  <span>NFS-e: base de cálculo e Simples Nacional</span>
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Situação da operação</span>
                    <select
                      value={nfSit}
                      onChange={(e) => setNfSit(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                    >
                      <option value="comum">Comum</option>
                      <option value="salaoParceiro">Salão parceiro</option>
                      <option value="locacao9903">Locação de imóveis (99.03)</option>
                    </select>
                  </label>
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Valor do serviço (R$)</span>
                    <input
                      type="text"
                      value={nfServ}
                      onChange={(e) => setNfServ(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                    />
                  </label>
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>Desconto incondicionado (R$)</span>
                    <input
                      type="text"
                      value={nfDesc}
                      onChange={(e) => setNfDesc(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                    />
                  </label>
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>ISSQN (R$)</span>
                    <input
                      type="text"
                      value={nfIss}
                      onChange={(e) => setNfIss(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                    />
                  </label>
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>PIS (R$)</span>
                    <input
                      type="text"
                      value={nfPis}
                      onChange={(e) => setNfPis(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                    />
                  </label>
                  <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                    <span>COFINS (R$)</span>
                    <input
                      type="text"
                      value={nfCof}
                      onChange={(e) => setNfCof(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                    />
                  </label>
                </div>

                {nfSit === 'locacao9903' && (
                  <div className="grid grid-cols-2 gap-2.5 mt-3 pt-3 border-t border-slate-100">
                    <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                      <span>% de copropriedade</span>
                      <input
                        type="text"
                        value={lcPct}
                        onChange={(e) => setLcPct(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                      />
                    </label>
                    <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                      <span>Valor total da operação (R$)</span>
                      <input
                        type="text"
                        value={lcTot}
                        onChange={(e) => setLcTot(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                      />
                    </label>
                    <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                      <span>Desconto incondicionado total (R$)</span>
                      <input
                        type="text"
                        value={lcDesc}
                        onChange={(e) => setLcDesc(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                      />
                    </label>
                    <label className="flex flex-col text-xs font-semibold text-[#040A2F] gap-1">
                      <span>Ajustes de locação (R$)</span>
                      <input
                        type="text"
                        value={lcAj}
                        onChange={(e) => setLcAj(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-[#c9c5b5] text-xs font-normal"
                      />
                    </label>
                  </div>
                )}

                <div className="mt-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold text-[#040A2F]">Documentos de ajuste</h3>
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
                      className="px-2.5 py-1 rounded-lg border border-[#c9c5b5] bg-white hover:border-[#C8A951] text-xs font-semibold text-[#040A2F]"
                    >
                      + Adicionar documento de ajuste
                    </button>
                  </div>

                  <div className="space-y-2">
                    {docsAjuste.map((docItem, idx) => (
                      <div key={docItem.id} className="grid grid-cols-12 gap-2 items-end">
                        <div className="col-span-5">
                          <label className="block text-[10px] font-semibold text-[#040A2F]">Tipo</label>
                          <select
                            value={docItem.tpAjusteBC}
                            onChange={(e) =>
                              setDocsAjuste((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, tpAjusteBC: e.target.value } : d))
                              )
                            }
                            className="w-full h-8 px-2 rounded-lg border border-[#c9c5b5] text-xs"
                          >
                            {Object.entries(BaseNfse?.AJUSTES || {}).map(([k, v]: [string, any]) => (
                              <option key={k} value={k}>
                                {k} — {v[0]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[10px] font-semibold text-[#040A2F]">Valor (R$)</label>
                          <input
                            type="text"
                            value={docItem.vAjusteAplic}
                            onChange={(e) =>
                              setDocsAjuste((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, vAjusteAplic: e.target.value } : d))
                              )
                            }
                            className="w-full h-8 px-2 rounded-lg border border-[#c9c5b5] text-xs"
                          />
                        </div>
                        <div className="col-span-3">
                          <label className="block text-[10px] font-semibold text-[#040A2F]">Descrição (199)</label>
                          <input
                            type="text"
                            value={docItem.xTpAjusteBC}
                            onChange={(e) =>
                              setDocsAjuste((prev) =>
                                prev.map((d, i) => (i === idx ? { ...d, xTpAjusteBC: e.target.value } : d))
                              )
                            }
                            className="w-full h-8 px-2 rounded-lg border border-[#c9c5b5] text-xs"
                          />
                        </div>
                        <div className="col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setDocsAjuste((prev) => prev.filter((_, i) => i !== idx))}
                            className="h-8 px-2 text-red-600 hover:bg-red-50 rounded-lg"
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

            {/* BOTÕES FIÉIS AO ORIGINAL: CALCULAR / CARREGAR EXEMPLO / LIMPAR */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-[#040A2F] hover:bg-[#0B1747] text-[#C8A951] border-2 border-[#C8A951] font-bold text-sm cursor-pointer transition-all"
              >
                Calcular
              </button>
              <button
                type="button"
                onClick={carregarExemplo}
                className="px-4 py-2.5 rounded-lg bg-white hover:border-[#C8A951] text-[#040A2F] border border-[#c9c5b5] font-bold text-sm cursor-pointer transition-all"
              >
                Carregar exemplo
              </button>
              <button
                type="button"
                onClick={limparFormulario}
                className="px-4 py-2.5 rounded-lg bg-white hover:border-[#C8A951] text-[#040A2F] border border-[#c9c5b5] font-bold text-sm cursor-pointer transition-all"
              >
                Limpar
              </button>
            </div>
          </form>

          {/* COLUNA DIREITA (STICKY): RESULTADO E MEMÓRIA DE CÁLCULO */}
          <section className="lg:col-span-7 lg:sticky lg:top-6 space-y-4">
            {!resultadoCalc ? (
              <div className="bg-white rounded-xl border-2 border-dashed border-[#e3dfd2] p-10 text-center text-slate-500 text-sm">
                O resultado aparece aqui depois de calcular.
              </div>
            ) : (
              <>
                {!resultadoCalc.ok && (
                  <div className="space-y-2">
                    <div className="rounded-lg bg-[#fdecea] border-l-4 border-[#b3261e] text-[#5c1612] p-3.5 text-xs font-bold">
                      Não foi possível calcular. Corrija os pontos abaixo:
                    </div>
                    {(resultadoCalc.erros || []).map((e: any, idx: number) => (
                      <div
                        key={idx}
                        className="rounded-lg bg-[#fdecea] border-l-4 border-[#b3261e] text-[#5c1612] p-3 text-xs"
                      >
                        {e.mensagem} {e.codigo && <small>({e.codigo})</small>}
                      </div>
                    ))}
                  </div>
                )}

                {resultadoCalc.ok && resultadoCalc.resultado && (
                  <div className="rounded-xl bg-[#040A2F] text-white p-5 shadow-md">
                    <small className="text-xs text-[#b9c0e0] block mb-2">
                      {resultadoCalc.resultado.regime} · cClassTrib{' '}
                      {resultadoCalc.resultado.classificacao?.cClassTrib} —{' '}
                      {resultadoCalc.resultado.classificacao?.descricao}
                    </small>

                    <div className="divide-y divide-[#1d2a66] text-sm">
                      <div className="py-1.5 flex items-center justify-between">
                        <span>IBS (UF + município)</span>
                        <span className="font-semibold tabular-nums">
                          R$ {brl(resultadoCalc.resultado.totais?.IBS)}
                        </span>
                      </div>
                      <div className="py-1.5 flex items-center justify-between">
                        <span>CBS</span>
                        <span className="font-semibold tabular-nums">
                          R$ {brl(resultadoCalc.resultado.totais?.CBS)}
                        </span>
                      </div>
                      <div className="py-1.5 flex items-center justify-between">
                        <span>Imposto Seletivo</span>
                        <span className="font-semibold tabular-nums">
                          R$ {brl(resultadoCalc.resultado.totais?.IS)}
                        </span>
                      </div>
                      <div className="pt-2.5 mt-1.5 border-t-2 border-[#C8A951] flex items-center justify-between text-xl font-bold text-[#C8A951]">
                        <span>Total</span>
                        <span className="tabular-nums">R$ {brl(resultadoCalc.resultado.totais?.geral)}</span>
                      </div>
                    </div>

                    <small className="text-[11px] text-[#b9c0e0] block mt-2.5">
                      Total = soma simples dos tributos apurados (interpretação). Valores exibidos com 2 casas; o cálculo
                      usa 8.
                    </small>
                  </div>
                )}

                {(resultadoCalc.avisos || []).map((aviso: string, idx: number) => (
                  <div
                    key={idx}
                    className="rounded-lg bg-[#fff8e1] border-l-4 border-[#C8A951] text-[#4d3b00] p-3 text-xs"
                  >
                    {aviso}
                  </div>
                ))}

                {resultadoCalc.ok && resultadoCalc.resultado && (
                  <>
                    {resultadoCalc.resultado.baseNfse && (
                      <div className="rounded-lg bg-[#fff8e1] border-l-4 border-[#C8A951] text-[#4d3b00] p-3 text-xs">
                        Bases NFS-e — RG (IBS/CBS): R$ {brl(resultadoCalc.resultado.baseNfse.baseRG)} · SN (Simples):{' '}
                        {resultadoCalc.resultado.baseNfse.baseSN == null
                          ? 'não se aplica'
                          : 'R$ ' + brl(resultadoCalc.resultado.baseNfse.baseSN)}
                      </div>
                    )}

                    {resultadoCalc.resultado.basesComponentes && (
                      <div className="rounded-lg bg-[#fff8e1] border-l-4 border-[#C8A951] text-[#4d3b00] p-3 text-xs">
                        Bases pelos componentes — RG: R$ {brl(resultadoCalc.resultado.basesComponentes.RG)} · IS: R${' '}
                        {brl(resultadoCalc.resultado.basesComponentes.IS)} · SN: R${' '}
                        {brl(resultadoCalc.resultado.basesComponentes.SN)}
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {renderCardTributo(resultadoCalc.resultado.IBSUF)}
                      {renderCardTributo(resultadoCalc.resultado.IBSMun)}
                      {renderCardTributo(resultadoCalc.resultado.CBS)}
                      {renderCardIS(resultadoCalc.resultado.IS)}
                    </div>

                    {resultadoCalc.resultado.gIBSCBS?.gTribCompraGov && (
                      <div className="bg-white rounded-xl border border-[#e3dfd2] p-4 shadow-sm">
                        <h3 className="text-xs font-bold text-[#040A2F] mb-2">
                          Compra governamental (após redistribuição entre entes)
                        </h3>
                        <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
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
                          <dt className="text-slate-500">IBS município</dt>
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
          </section>
        </div>
      )}

      {/* ========================================================================
          HISTÓRICO DE CÁLCULOS REALIZADOS (LIMPO, SEM MENÇÕES TÉCNICAS A BANCO)
         ======================================================================== */}
      {abaInterna === 'historico' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Histórico de Apurações Calculadas</h3>
              <p className="text-xs text-slate-500">
                Selecione uma apuração anterior para reabri-la na calculadora com a memória de cálculo completa.
              </p>
            </div>
            <select
              value={filtroCliente}
              onChange={(e) => setFiltroCliente(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="TODAS">Todos os clientes ({historico.length})</option>
              {empresas.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {emp.razaoSocial}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase text-[11px]">
                  <th className="py-3 px-4">Fato Gerador</th>
                  <th className="py-3 px-4">Descrição / Cliente</th>
                  <th className="py-3 px-4">Classificação (NCM/NBS · CST · cClassTrib)</th>
                  <th className="py-3 px-4 text-right">Base (R$)</th>
                  <th className="py-3 px-4 text-right">IBS</th>
                  <th className="py-3 px-4 text-right">CBS</th>
                  <th className="py-3 px-4 text-right">IS</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {historicoFiltrado.map((sim) => (
                  <tr key={sim.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 whitespace-nowrap font-medium text-slate-700">{sim.dataFatoGerador}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{sim.titulo}</div>
                      <div className="text-[11px] text-slate-500">
                        {sim.empresa ? sim.empresa.razaoSocial : `${sim.ufDestino} — ${sim.municipioNome || sim.municipioCodigo}`}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">
                        {sim.natureza.toUpperCase()} {sim.codigoNcmNbs} · CST {sim.cst} · cClass {sim.cClassTrib}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">{sim.descricaoClassTrib}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">R$ {brl(sim.valorOperacao)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-blue-700 tabular-nums">
                      R$ {brl(sim.valorIbsTotal)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-700 tabular-nums">
                      R$ {brl(sim.valorCbs)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-amber-700 tabular-nums">
                      R$ {brl(sim.valorIs)}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-slate-900 tabular-nums">
                      R$ {brl(sim.valorTotalGeral)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => reabrirCalculoHistorico(sim)}
                          className="px-2.5 py-1 rounded-lg bg-[#040A2F] text-[#C8A951] font-semibold text-xs hover:bg-[#0B1747]"
                        >
                          Abrir
                        </button>
                        <button
                          type="button"
                          onClick={() => excluirDoHistorico(sim.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          title="Remover"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

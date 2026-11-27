/*
 * Motor de cálculo de IBS, CBS e Imposto Seletivo.
 *
 * Porta para JavaScript das classes Java da Receita Federal:
 *   ProcessamentoItemService  -> validações e escolha do tratamento (processarItem / obterTratamento)
 *   CalculoTributoService     -> orquestração IS -> CBS/IBS, compra governamental (calcularItem)
 *   CalculoCbsIbsService      -> cálculo de CBS, IBS-UF e IBS-Município (calcularCbsIbs)
 *   CalculoImpostoSeletivoService -> cálculo do IS (calcularIS)
 *   BaseCalculoUnificadaService   -> bases RG/IS/SN a partir dos componentes (ver base_calculo.js)
 *
 * Esta camada NÃO conhece a tela. Entrada e saída são objetos simples (JSON). Erros de regra de negócio
 * são lançados como ErroRegra com um `codigo`, para a tela mostrar mensagens claras.
 * Convenção do original: alíquotas "nominais" entram em PERCENTUAL (ex.: 8.5 = 8,5%) e são divididas por 100 internamente.
 *
 * Comentários "// JAVA:" apontam o trecho original que está sendo reproduzido.
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});
  const { Decimal, Arred, Expressao, Repo } = RTC;
  const Z = Decimal.ZERO;
  const T = Repo.TRIBUTO;
  const ANO_LIMITE_ALIQUOTAS_NOMINAIS = 2027; // JAVA: ProcessamentoItemService.ANO_LIMITE_SUPERIOR_ALIQUOTAS_NOMINAIS

  // Constantes de monofasia do Java (CalculoCbsIbsService). Só entram nos tratamentos de combustíveis,
  // que o próprio Java recusa (possuiAjuste -> ErroFaltaImplementacao). Mantidas por rastreabilidade.
  const PBIO = Decimal.de("30"), PDIF = Decimal.de("100"), VARIACAO_EAC = Decimal.de("5");
  const ALIQUOTA_EAC = Decimal.de("0.1922"), ALIQUOTA_GASOLINA_TIPO_A = Decimal.de("0.7925");

  class ErroRegra extends Error {
    constructor(codigo, mensagem, campo) { super(mensagem); this.name = "ErroRegra"; this.codigo = codigo; this.campo = campo || null; }
  }
  const erro = (c, m, campo) => new ErroRegra(c, m, campo);

  const NOME_TRIBUTO = { [T.IS]: "IS", [T.CBS]: "CBS", [T.IBS_ESTADUAL]: "IBS-UF", [T.IBS_MUNICIPAL]: "IBS-Município" };
  const vazio = (s) => s == null || String(s).trim() === "";
  const D = (v) => (v == null || v === "" ? null : Decimal.de(v));
  const ano = (data) => Number(String(data).slice(0, 4));
  const pct = (d) => (d == null ? null : d.movePointRight(2)); // JAVA: movePointRight(2)

  // ---------------------------------------------------------------------------------------------
  // Tipo de ente governamental (JAVA: TipoEnteGovernamental.java)
  // ---------------------------------------------------------------------------------------------
  const ENTES = {
    1: { nome: "União", eq: "UNIAO" }, 2: { nome: "Estado", eq: "ESTADO" }, 3: { nome: "Distrito Federal", eq: "ESTADO" },
    4: { nome: "Município", eq: "MUNICIPIO" }, 5: { nome: "Consórcio Público", eq: "MUNICIPIO" }, 6: { nome: "Comitê Gestor do IBS", eq: "MUNICIPIO" },
  };

  // ---------------------------------------------------------------------------------------------
  // Contexto de variáveis das fórmulas (JAVA: ofEntries(entry(VAR, valor)...) — null vira ZERO)
  // ---------------------------------------------------------------------------------------------
  function ctxBase(s) {
    return {
      quantidade: s.quantidade, aliquota: s.resultadoAliquota, aliquotaEfetiva: s.resultadoAliquotaEfetiva,
      baseCalculoInformada: s.baseCalculoInformada, impostoSeletivoInformado: s.impostoSeletivoInformado,
      impostoSeletivoCalculado: s.impostoSeletivoCalculado, percentualReducao: s.valorPercentualReducao,
      aliquotaPadraoOuReferencia: null, aliquotaReferencia: null, aliquotaAdValorem: s.aliquotaAdValorem, aliquotaAdRem: s.aliquotaAdRem,
      ajuste: null, redutor: null, aliquotaAdRemPrincipal: s.adRemPrincipal, aliquotaAdRemSecundaria: s.adRemSecundaria,
      variacaoPontoPercentual: s.variacaoPP, pBio: s.pBio, percentualDiferimento: s.pDif,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // IMPOSTO SELETIVO — JAVA: CalculoImpostoSeletivoService.calcularImpostoSeletivo
  // ---------------------------------------------------------------------------------------------
  function calcularIS(item, tratamentoClassificacao, aliquotaIS) {
    const tr = Repo.tratamentoTributario(tratamentoClassificacao.idTratamentoTributario);
    const is = item.impostoSeletivo;
    const memoria = [];
    const s = {
      quantidade: D(is.quantidade), baseCalculoInformada: D(is.baseCalculo),
      impostoSeletivoInformado: D(is.impostoInformado) || Z, impostoSeletivoCalculado: Z,
      aliquotaAdValorem: aliquotaIS.aliquotaAdValorem ? Arred.dividirPorCem(aliquotaIS.aliquotaAdValorem) : null,
      aliquotaAdRem: aliquotaIS.aliquotaAdRem, resultadoAliquota: null, resultadoAliquotaEfetiva: null, valorPercentualReducao: null,
    };
    const baseCalculo = Expressao.avaliar(tr.expressaoBaseCalculo, ctxBase(s));
    memoria.push({ campo: "Base de cálculo", expressao: tr.expressaoBaseCalculo, resultado: baseCalculo });
    const tributoCalculado = Expressao.avaliar(tr.expressaoTributoCalculado, { ...ctxBase(s), baseCalculo });
    memoria.push({ campo: "Tributo calculado", expressao: tr.expressaoTributoCalculado, resultado: tributoCalculado });
    let tributoDevido = null;
    if (!vazio(tr.expressaoTributoDevido)) {
      tributoDevido = Expressao.avaliar(tr.expressaoTributoDevido, { ...ctxBase(s), baseCalculo, tributoCalculado });
      memoria.push({ campo: "Tributo devido", expressao: tr.expressaoTributoDevido, resultado: tributoDevido });
    }
    return {
      cst: is.cst, cClassTrib: is.cClassTrib, quantidade: s.quantidade, unidade: is.unidade,
      valor: tributoDevido, // vIS
      aliquotaAdValoremPct: s.aliquotaAdValorem ? pct(s.aliquotaAdValorem) : null, // pIS
      aliquotaAdRem: aliquotaIS.aliquotaAdRem, baseCalculo, tratamento: tr.descricao, memoria,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // CBS / IBS — JAVA: CalculoCbsIbsService.calcularCbsIbs
  // ---------------------------------------------------------------------------------------------
  function aliquotaNominal(tributo, item) {
    const a = item.aliquotasNominais;
    if (!a) return null;
    if (tributo === T.CBS) return D(a.cbs);
    if (tributo === T.IBS_ESTADUAL) return D(a.ibsEstadual);
    if (tributo === T.IBS_MUNICIPAL) return D(a.ibsMunicipal);
    return null;
  }

  function calcularCbsIbs(p) {
    const { tributo, codigoUf, codigoMunicipio, item, tratamentoClassificacao, impostoSeletivoCalculado, temTributacaoRegular, data, tpEnteGov, pRedutorCompraGov } = p;
    const memoria = [];
    const trib = Repo.tratamentoTributario(tratamentoClassificacao.idTratamentoTributario);
    const cl = Repo.classificacaoCalculo(tratamentoClassificacao.idClassificacaoTributaria);
    const situacao = Repo.situacaoPorCodigo(item.cst, tributo, data);
    let cst = null, cClassTrib = null;
    if (temTributacaoRegular) { cst = item.tributacaoRegular.cst; cClassTrib = item.tributacaoRegular.cClassTrib; }

    // JAVA: if (possuiAjuste) throw new ErroFaltaImplementacaoException(...)
    if (trib.inPossuiAjuste) {
      throw erro("NAO_IMPLEMENTADO_RECEITA", `O cClassTrib ${cl.codigo} (${trib.descricao}) usa um tratamento com ajuste/monofasia que a própria calculadora da Receita ainda não implementa (ErroFaltaImplementacaoException).`, "cClassTrib");
    }

    const s = {
      quantidade: D(item.quantidade), baseCalculoInformada: D(item.baseCalculo),
      impostoSeletivoInformado: item.impostoSeletivo ? (D(item.impostoSeletivo.impostoInformado) || Z) : null,
      impostoSeletivoCalculado, valorPercentualReducao: null, resultadoAliquota: null, resultadoAliquotaEfetiva: null,
      aliquotaAdValorem: null, aliquotaAdRem: null, adRemPrincipal: null, adRemSecundaria: null, variacaoPP: null, pBio: null, pDif: null,
    };

    if (trib.inPossuiPercentualReducao) {
      const pr = Repo.percentualReducao(cl.id, tributo, data);
      if (pr == null) throw erro("PERCENTUAL_REDUCAO_NAO_ENCONTRADO", `Percentual de redução não encontrado para o cClassTrib ${cl.codigo} em ${data}.`, "cClassTrib");
      s.valorPercentualReducao = Arred.dividirPorCem(pr);
    }

    const tipoAliquota = cl.codigo === "510001" ? "Padrão" : cl.tipoAliquota; // JAVA: caso especial 510001
    const informada = aliquotaNominal(tributo, item);
    let valorAliquota = null, informadaAplicada = false, dividida = false, origemAliquota = "";

    const usarInformadaOu = (buscar, rotulo) => {
      if (informada != null) { informadaAplicada = true; origemAliquota = "informada pelo usuário"; return Arred.dividirPorCem(informada); }
      origemAliquota = rotulo; return buscar();
    };

    switch (tipoAliquota) {
      case "Padrão":
        valorAliquota = usarInformadaOu(() => {
          const r = Repo.aliquotaPadrao(tributo, codigoUf, codigoMunicipio, data);
          if (!r.achouReferencia) throw erro("ALIQUOTA_REFERENCIA_NAO_ENCONTRADA", `Alíquota de referência de ${NOME_TRIBUTO[tributo]} não encontrada em ${data}. A partir de 2027 informe as alíquotas nominais.`, "aliquotasNominais");
          return Arred.dividirPorCem(r.aplicavel);
        }, "alíquota padrão/referência da base");
        dividida = true; break;
      case "Uniforme nacional (referência)":
        valorAliquota = usarInformadaOu(() => {
          const r = Repo.aliquotaReferencia(tributo, data);
          if (r == null) throw erro("ALIQUOTA_REFERENCIA_NAO_ENCONTRADA", `Alíquota de referência de ${NOME_TRIBUTO[tributo]} não encontrada em ${data}.`, "aliquotasNominais");
          return Arred.dividirPorCem(r);
        }, "alíquota de referência da base");
        dividida = true; break;
      case "Uniforme setorial":
        if (trib.inPossuiMonofasia) {
          s.adRemPrincipal = ALIQUOTA_GASOLINA_TIPO_A; s.adRemSecundaria = ALIQUOTA_EAC;
          s.pBio = Arred.dividirPorCem(PBIO); s.pDif = Arred.dividirPorCem(PDIF); s.variacaoPP = VARIACAO_EAC;
        } else {
          valorAliquota = usarInformadaOu(() => {
            let v = Repo.aliquotaAdValoremServico(item.nbs, tributo, cl.id, data);
            let val = v ? v.valor : null;
            if (val == null) val = Repo.aliquotaAdValoremPorClassificacao(tributo, cl.id, data);
            if (val == null) throw erro("ALIQUOTA_UNIFORME_SETORIAL_NAO_ENCONTRADA", `Alíquota uniforme setorial não encontrada em ${data}.`, "cClassTrib");
            return Arred.dividirPorCem(val);
          }, "alíquota uniforme setorial da base");
          dividida = true;
        }
        break;
      case "Fixa":
        valorAliquota = usarInformadaOu(() => {
          const v = Repo.aliquotaAdValoremPorClassificacao(tributo, cl.id, data);
          if (v == null) throw erro("ALIQUOTA_FIXA_NAO_ENCONTRADA", `Alíquota fixa não encontrada em ${data}.`, "cClassTrib");
          return Arred.dividirPorCem(v);
        }, "alíquota fixa da base");
        dividida = true; break;
      case "Sem alíquota":
        if (informada != null) { valorAliquota = Arred.dividirPorCem(informada); informadaAplicada = true; dividida = true; origemAliquota = "informada pelo usuário"; }
        else { valorAliquota = Z; origemAliquota = "sem alíquota (zero)"; }
        break;
      case "Alíquotas Combinadas (Ad Valorem e Ad Rem)":
        break;
      default:
        throw erro("TIPO_ALIQUOTA_DESCONHECIDO", `Tipo de alíquota desconhecido: ${tipoAliquota} (cClassTrib ${cl.codigo}).`, "cClassTrib");
    }

    // ---- alíquota ----
    // JAVA: if (informadaAplicada && !expressaoUsaAliquota(expr)) resultado = valorAliquota; else if (notBlank(expr)) avaliar
    const ctxAliq = { ...ctxBase(s), aliquota: valorAliquota, aliquotaEfetiva: undefined };
    delete ctxAliq.aliquotaEfetiva; delete ctxAliq.baseCalculoInformada; delete ctxAliq.impostoSeletivoInformado; delete ctxAliq.impostoSeletivoCalculado;
    if (informadaAplicada && !Expressao.usaVariavel(trib.expressaoAliquota, "aliquota") || (informadaAplicada && vazio(trib.expressaoAliquota))) {
      s.resultadoAliquota = valorAliquota;
    } else if (!vazio(trib.expressaoAliquota)) {
      s.resultadoAliquota = Expressao.avaliar(trib.expressaoAliquota, ctxAliq);
    }
    memoria.push({ campo: "Alíquota", expressao: trib.expressaoAliquota || "(sem fórmula)", resultado: s.resultadoAliquota, nota: origemAliquota });

    // ---- alíquota efetiva ----
    if (!vazio(trib.expressaoAliquotaEfetiva)) {
      const c = { ...ctxBase(s), pRedutorCompraGov };
      delete c.aliquotaEfetiva; delete c.baseCalculoInformada; delete c.impostoSeletivoInformado; delete c.impostoSeletivoCalculado; delete c.percentualDiferimento;
      c.percentualDiferimento = s.pDif;
      s.resultadoAliquotaEfetiva = Expressao.avaliar(trib.expressaoAliquotaEfetiva, c);
      memoria.push({ campo: "Alíquota efetiva", expressao: trib.expressaoAliquotaEfetiva, resultado: s.resultadoAliquotaEfetiva });
    }

    // ---- base de cálculo ----
    const ctxBC = ctxBase(s); delete ctxBC.percentualDiferimento;
    ctxBC.percentualDiferimento = s.pDif;
    let baseCalculo = Expressao.avaliar(trib.expressaoBaseCalculo, ctxBC);
    if (baseCalculo.isNeg()) baseCalculo = Z; // JAVA: base negativa vira zero
    memoria.push({ campo: "Base de cálculo", expressao: trib.expressaoBaseCalculo, resultado: baseCalculo });

    // ---- tributo calculado / devido ----
    const ctxTC = { ...ctxBase(s), baseCalculo };
    let tributoCalculado = Expressao.avaliar(trib.expressaoTributoCalculado, ctxTC);
    memoria.push({ campo: "Tributo calculado", expressao: trib.expressaoTributoCalculado, resultado: tributoCalculado });
    let tributoDevido = null;
    if (!vazio(trib.expressaoTributoDevido)) {
      tributoDevido = Expressao.avaliar(trib.expressaoTributoDevido, { ...ctxTC, tributoCalculado });
      memoria.push({ campo: "Tributo devido", expressao: trib.expressaoTributoDevido, resultado: tributoDevido });
    }

    // ---- diferimento ----
    let valorDif = null, pDifRes = null;
    if (!vazio(trib.expressaoPercentualDiferimento) && !vazio(trib.expressaoValorDiferimento)) {
      const cD = { ...ctxTC, tributoCalculado };
      pDifRes = Expressao.avaliar(trib.expressaoPercentualDiferimento, cD);
      valorDif = Expressao.avaliar(trib.expressaoValorDiferimento, { ...cD, percentualDiferimento: pDifRes });
      memoria.push({ campo: "% de diferimento", expressao: trib.expressaoPercentualDiferimento, resultado: pDifRes });
      memoria.push({ campo: "Valor diferido", expressao: trib.expressaoValorDiferimento, resultado: valorDif });
      // JAVA (reproduzido tal como está): o valor diferido é subtraído do calculado e DE NOVO do (já reduzido) calculado
      // para obter o devido. Hoje todos os diferimentos da base são de 100%, então o resultado é zero nos dois casos.
      tributoCalculado = Arred.arredondarInterno(tributoCalculado.sub(valorDif));
      tributoDevido = Arred.arredondarInterno(tributoCalculado.sub(valorDif));
      if (tributoCalculado.isNeg()) tributoCalculado = Z;
      if (tributoDevido.isNeg()) tributoDevido = Z;
    }

    // JAVA: if (!situacaoTributaria.getInGrupoIbsCbs()) return null;
    if (!situacao) throw erro("CST_INVALIDO_PARA_TRIBUTO", `CST ${item.cst} não é válido para ${NOME_TRIBUTO[tributo]} em ${data}.`, "cst");
    if (!situacao.SITR_IND_GIBSCBS) return null;

    // ---- grupo de redução (gRed) ----
    let grupoReducao = null;
    if (cl.inGrupoReducao && !(temTributacaoRegular && tpEnteGov == null) && s.valorPercentualReducao != null && s.resultadoAliquotaEfetiva != null) {
      grupoReducao = { pRedAliq: pct(s.valorPercentualReducao), pAliqEfet: dividida ? pct(s.resultadoAliquotaEfetiva) : s.resultadoAliquotaEfetiva };
    }

    // ---- compra governamental (por tributo) ----
    let compraGov = null;
    if (tpEnteGov != null) {
      if (s.resultadoAliquotaEfetiva == null) throw erro("COMPRA_GOV_SEM_ALIQUOTA_EFETIVA", `Compra governamental exige alíquota efetiva, mas o cClassTrib ${cl.codigo} não a define.`, "tpEnteGov");
      const a = pct(s.resultadoAliquotaEfetiva);
      compraGov = { pAliqCBS: Z, vTribCBS: Z, pAliqIBSUF: Z, vTribIBSUF: Z, pAliqIBSMun: Z, vTribIBSMun: Z };
      if (tributo === T.CBS) { compraGov.pAliqCBS = a; compraGov.vTribCBS = tributoDevido; }
      else if (tributo === T.IBS_ESTADUAL) { compraGov.pAliqIBSUF = a; compraGov.vTribIBSUF = tributoDevido; }
      else if (tributo === T.IBS_MUNICIPAL) { compraGov.pAliqIBSMun = a; compraGov.vTribIBSMun = tributoDevido; }
    }

    // ---- tributação regular (cClassTrib de suspensão/desoneração exige informar a tributação regular) ----
    let tributacaoRegular = null;
    if (temTributacaoRegular) {
      let ef = s.resultadoAliquota;
      const pr = s.valorPercentualReducao || Z;
      if (trib.inPossuiPercentualReducao && s.valorPercentualReducao != null) ef = Arred.multiplicar(s.resultadoAliquota, Decimal.UM.sub(pr));
      const devido = Arred.multiplicar(baseCalculo, ef);
      tributacaoRegular = { cst, cClassTrib, baseCalculo, aliquotaEfetiva: dividida ? pct(ef) : ef, tributoDevido: devido };
    }

    const grupoDiferimento = valorDif != null && pDifRes != null ? { vDif: valorDif, pDif: pct(pDifRes) } : null;
    return {
      tributo, nome: NOME_TRIBUTO[tributo], grupoReducao, compraGov, tributacaoRegular, grupoDiferimento,
      tributoCalculado: temTributacaoRegular ? Z : tributoCalculado,
      tributoDevido: temTributacaoRegular ? Z : tributoDevido,
      aliquota: temTributacaoRegular ? Z : (dividida && s.resultadoAliquota != null ? pct(s.resultadoAliquota) : s.resultadoAliquota),
      baseCalculo, quantidade: s.quantidade, tratamento: trib.descricao, cClassTribUsado: cl.codigo, memoria,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // COMPRA GOVERNAMENTAL — JAVA: TributacaoCompraGovernamentalDomain.getValoresEfetivos
  // ---------------------------------------------------------------------------------------------
  function valoresEfetivosCompraGov(cg, tpEnteGov, pTransferenciaCBS, data) {
    if (tpEnteGov == null) return null;
    if (data < "2027-01-01") return cg; // antes de 2027, cada um fica com os seus próprios valores
    const eq = ENTES[tpEnteGov].eq;
    if (eq === "UNIAO") {
      return {
        pAliqCBS: cg.pAliqCBS.add(cg.pAliqIBSUF).add(cg.pAliqIBSMun), vTribCBS: cg.vTribCBS.add(cg.vTribIBSUF).add(cg.vTribIBSMun),
        pAliqIBSUF: Z, vTribIBSUF: Z, pAliqIBSMun: Z, vTribIBSMun: Z,
      };
    }
    const f = Arred.dividirPorCem(pTransferenciaCBS);
    const pTransf = cg.pAliqCBS.mul(f), vTransf = cg.vTribCBS.mul(f);
    const r = { pAliqCBS: cg.pAliqCBS.sub(pTransf), vTribCBS: cg.vTribCBS.sub(vTransf), pAliqIBSUF: Z, vTribIBSUF: Z, pAliqIBSMun: Z, vTribIBSMun: Z };
    const pFinal = pTransf.add(cg.pAliqIBSUF).add(cg.pAliqIBSMun), vFinal = vTransf.add(cg.vTribIBSUF).add(cg.vTribIBSMun);
    if (eq === "ESTADO") { r.pAliqIBSUF = pFinal; r.vTribIBSUF = vFinal; } else { r.pAliqIBSMun = pFinal; r.vTribIBSMun = vFinal; }
    return r;
  }

  function trataImpactoCompraGov(out, cg, campoPAliq, campoVTrib) {
    if (!out || !cg) return;
    if (!out.grupoReducao) out.grupoReducao = { pRedAliq: Z, pAliqEfet: null };
    const gr = out.grupoReducao;
    if (out.tributacaoRegular) {
      gr.pRedAliq = Z; gr.pAliqEfet = Z; out.tributoDevido = Z;
      out.tributacaoRegular.aliquotaEfetiva = cg[campoPAliq]; out.tributacaoRegular.tributoDevido = cg[campoVTrib];
    } else {
      gr.pAliqEfet = cg[campoPAliq]; out.tributoDevido = cg[campoVTrib];
    }
  }

  // ---------------------------------------------------------------------------------------------
  // ORQUESTRAÇÃO — JAVA: CalculoTributoService.calcular
  // ---------------------------------------------------------------------------------------------
  function calcularItem(op, item, trat, data) {
    const avisos = [];
    let is = null;
    if (trat.tratamentoIS) is = calcularIS(item, trat.tratamentoIS, trat.aliquotaIS);

    let cbs = null, ibsUF = null, ibsMun = null;
    let gIBSCBS = null;
    if (trat.tratamentoCbsIbs) {
      const isCalc = is && is.valor != null ? is.valor : Z;
      const base = { item, tratamentoClassificacao: trat.tratamentoCbsIbs, impostoSeletivoCalculado: isCalc, temTributacaoRegular: trat.temDesoneracao, data, tpEnteGov: op.tpEnteGov, pRedutorCompraGov: op.pRedutor };
      cbs = calcularCbsIbs({ ...base, tributo: T.CBS, codigoUf: null, codigoMunicipio: null });
      ibsUF = calcularCbsIbs({ ...base, tributo: T.IBS_ESTADUAL, codigoUf: op.codigoUf, codigoMunicipio: null });
      ibsMun = calcularCbsIbs({ ...base, tributo: T.IBS_MUNICIPAL, codigoUf: null, codigoMunicipio: op.municipio });
      gIBSCBS = montarGrupo(cbs, ibsUF, ibsMun, op.tpEnteGov, data);
    }
    return { numero: item.numero, avisos, IS: is, CBS: cbs, IBSUF: ibsUF, IBSMun: ibsMun, gIBSCBS, classificacao: trat.resumo };
  }

  // JAVA: CalculoTributoService.getGIBSCBS
  function montarGrupo(cbs, ibsUF, ibsMun, tpEnteGov, data) {
    if (!cbs && !ibsUF && !ibsMun) return null;
    const pTransf = Repo.percentualTransferenciaCBS(data);
    if (pTransf == null) throw erro("TRANSFERENCIA_CBS_NAO_ENCONTRADA", "Percentual de transferência de CBS para ente federativo não encontrado.");
    const tem = (o) => !!(o && o.compraGov);
    let compraGov = null;
    if (tem(cbs) && tem(ibsUF) && tem(ibsMun)) {
      compraGov = { pAliqCBS: cbs.compraGov.pAliqCBS, vTribCBS: cbs.compraGov.vTribCBS, pAliqIBSUF: ibsUF.compraGov.pAliqIBSUF, vTribIBSUF: ibsUF.compraGov.vTribIBSUF, pAliqIBSMun: ibsMun.compraGov.pAliqIBSMun, vTribIBSMun: ibsMun.compraGov.vTribIBSMun };
    } else if (tem(cbs) || tem(ibsUF) || tem(ibsMun)) {
      throw erro("COMPRA_GOV_INCONSISTENTE", "Erro ao consolidar valores de compras governamentais. Algum dos tributos não calculou compra governamental.");
    }
    const efetiva = compraGov ? valoresEfetivosCompraGov(compraGov, tpEnteGov, pTransf, data) : null;
    trataImpactoCompraGov(cbs, efetiva, "pAliqCBS", "vTribCBS");
    trataImpactoCompraGov(ibsUF, efetiva, "pAliqIBSUF", "vTribIBSUF");
    trataImpactoCompraGov(ibsMun, efetiva, "pAliqIBSMun", "vTribIBSMun");

    const vBC = (cbs && cbs.baseCalculo) || (ibsUF && ibsUF.baseCalculo) || (ibsMun && ibsMun.baseCalculo) || null;
    const vIBS = (ibsUF ? ibsUF.tributoDevido : Z).add(ibsMun ? ibsMun.tributoDevido : Z);
    const regular = montarTributacaoRegular(cbs, ibsUF, ibsMun);
    // JAVA: if (tributacaoRegular != null && compraGovernamental != null) compraGovernamental.zerarValores();
    if (regular && compraGov) for (const k of Object.keys(compraGov)) compraGov[k] = Z;
    return { vBC, vIBS, vCBS: cbs ? cbs.tributoDevido : null, gTribRegular: regular, gTribCompraGov: compraGov };
  }

  function montarTributacaoRegular(cbs, ibsUF, ibsMun) {
    let r = null;
    const poe = (o, campoP, campoV) => {
      if (o && o.tributacaoRegular) {
        if (!r) r = { CSTReg: o.tributacaoRegular.cst, cClassTribReg: o.tributacaoRegular.cClassTrib };
        r[campoP] = o.tributacaoRegular.aliquotaEfetiva; r[campoV] = o.tributacaoRegular.tributoDevido;
      }
    };
    poe(cbs, "pAliqEfetRegCBS", "vTribRegCBS"); poe(ibsUF, "pAliqEfetRegIBSUF", "vTribRegIBSUF"); poe(ibsMun, "pAliqEfetRegIBSMun", "vTribRegIBSMun");
    return r;
  }

  // ---------------------------------------------------------------------------------------------
  // VALIDAÇÕES E ESCOLHA DO TRATAMENTO — JAVA: ProcessamentoItemService
  // ---------------------------------------------------------------------------------------------
  function criticarNomenclaturaContraAnexo(tipo, cod, idCl, codCl, data) {
    // JAVA: NcmAplicavelService/NbsAplicavelService.criticar
    if (tipo === "NCM") {
      if (!Repo.temAnexoNcm(idCl, data)) return; // classificação sem anexo: aceita sem crítica
      if (!Repo.temNcmAplicavel(cod, idCl, data) || (Repo.temExcecaoNcmAplicavel(cod, idCl, data) && !Repo.temNcmAplicavelSemExcecao(cod, idCl, data)))
        throw erro("NCM_NAO_VINCULADA", `O NCM ${cod} não está vinculado ao cClassTrib ${codCl} (anexo da lei) em ${data}.`, "ncm");
    } else {
      if (!Repo.temAnexoNbs(idCl, data)) return;
      if (!Repo.temNbsAplicavel(cod, idCl, data) || (Repo.temExcecaoNbsAplicavel(cod, idCl, data) && !Repo.temNbsAplicavelSemExcecao(cod, idCl, data)))
        throw erro("NBS_NAO_VINCULADA", `A NBS ${cod} não está vinculada ao cClassTrib ${codCl} (anexo da lei) em ${data}.`, "nbs");
    }
  }

  /**
   * INFERIDO (simplificação): o Java decide a exigência de NCM/NBS por (tipo de DF-e × cClassTrib) via
   * NomenclaturaService, que depende de outras tabelas. Aqui: exige código completo quando há anexo e
   * aplica a regra "rígida" de NF-e/NFC-e (só NCM) e NFS-e (só NBS) do ValidacaoNomenclaturaService.
   */
  function validarNomenclatura(tipoDfe, idCl, codCl, ncm, nbs, data) {
    const sigla = tipoDfe ? tipoDfe.sigla.toUpperCase().replace(/[\s\-_]/g, "") : "";
    const rigido = ["NFE", "NFCE", "NFSE"].includes(sigla);
    if (rigido) {
      if (sigla === "NFSE" && !vazio(ncm)) throw erro("NOMENCLATURA_INCOMPATIVEL", `NCM não é admitido em ${tipoDfe.sigla}; informe a NBS.`, "ncm");
      if (sigla !== "NFSE" && !vazio(nbs)) throw erro("NOMENCLATURA_INCOMPATIVEL", `NBS não é admitida em ${tipoDfe.sigla}; informe o NCM.`, "nbs");
    }
    if (!vazio(ncm)) {
      if (Repo.temAnexoNcm(idCl, data) && ncm.length !== 8) throw erro("NCM_INCOMPLETO", "Informe o NCM completo (8 dígitos): o cClassTrib exige conferência com o anexo da lei.", "ncm");
      if (ncm.length === 8) criticarNomenclaturaContraAnexo("NCM", ncm, idCl, codCl, data);
    } else if (!vazio(nbs)) {
      if (Repo.temAnexoNbs(idCl, data) && nbs.length !== 9) throw erro("NBS_INCOMPLETA", "Informe a NBS completa (9 dígitos): o cClassTrib exige conferência com o anexo da lei.", "nbs");
      if (nbs.length === 9) criticarNomenclaturaContraAnexo("NBS", nbs, idCl, codCl, data);
    }
  }

  function analisarAliquotaIS(item, data) {
    // JAVA: ProcessamentoItemService.analisarAliquotaImpostoSeletivo
    const ncm = item.ncm, nbs = item.nbs;
    const nom = item.impostoSeletivo && item.aliquotasNominais ? item.aliquotasNominais.impostoSeletivo : null;
    if (nom && D(nom.adRem) != null && vazio(item.impostoSeletivo.unidade))
      throw erro("IS_UNIDADE_OBRIGATORIA", "A unidade de medida do Imposto Seletivo deve ser informada quando a alíquota ad rem é informada pelo usuário.", "impostoSeletivo.unidade");
    let adValorem = nom ? D(nom.adValorem) : null;
    let adRem = nom ? D(nom.adRem) : null;
    let unidade = adRem != null && item.impostoSeletivo ? item.impostoSeletivo.unidade : null;
    if (!vazio(ncm) && ncm.length === 8) {
      if (adValorem == null) { const a = Repo.aliquotaAdValoremProduto(ncm, T.IS, data); if (a) adValorem = a.valor; }
      if (adRem == null) { const a = Repo.aliquotaAdRemProduto(ncm, T.IS, data); if (a) { adRem = a.valor; unidade = a.unidade; } }
    } else if (!vazio(nbs) && nbs.length === 9) {
      if (adValorem == null) { const a = Repo.aliquotaAdValoremServico(nbs, T.IS, null, data); if (a) adValorem = a.valor; }
    }
    if (adValorem != null || adRem != null) return { aliquotaAdValorem: adValorem, aliquotaAdRem: adRem, unidadeMedida: unidade };
    return null;
  }

  function existeIncidenciaIS(ncm, nbs, data) {
    if (!vazio(ncm) && ncm.length === 8) return Repo.existeNcmAdValorem(ncm, T.IS, data) || Repo.aliquotaAdRemProduto(ncm, T.IS, data) != null;
    if (!vazio(nbs) && nbs.length === 9) return Repo.existeNbsAdValorem(nbs, T.IS, data);
    return false;
  }

  function obterTratamento(item, data, tipoDfe) {
    const ncm = item.ncm, nbs = item.nbs;
    const cstOk = (cl, cst, trib) => {
      if (vazio(ncm) && vazio(nbs)) return;
      if (cl.cst !== cst) throw erro("CCLASSTRIB_NAO_VINCULADO_CST", `O cClassTrib ${cl.codigo} não pertence ao CST ${cst} (${trib}).`, "cClassTrib");
    };
    const vinculoDfe = (cl) => {
      if (!tipoDfe) return;
      if (!Repo.classificacaoVinculadaTipoDfe(cl.id, tipoDfe.id, data))
        throw erro("CCLASSTRIB_NAO_VINCULADO_DFE", `O cClassTrib ${cl.codigo} não é admitido no documento ${tipoDfe.sigla} (modelo ${tipoDfe.tipo}).`, "cClassTrib");
    };
    let cl = Repo.buscarClassificacao(item.cClassTrib, T.CBS, data);
    if (!cl) throw erro("CCLASSTRIB_NAO_ENCONTRADO", `cClassTrib ${item.cClassTrib} não encontrado/vigente para CBS e IBS em ${data}.`, "cClassTrib");
    cstOk(cl, item.cst, "CBS e IBS");
    vinculoDfe(cl);
    let tCbsIbs = Repo.buscarTratamentoClassificacao(cl.id, data);
    if (!tCbsIbs) throw erro("TRATAMENTO_NAO_ENCONTRADO", `Tratamento tributário não encontrado para o cClassTrib ${cl.codigo} em ${data}.`, "cClassTrib");
    let tDesoneracao = null, temDesoneracao = false;
    let cstEf = item.cst, cClassEf = item.cClassTrib;
    if (tCbsIbs.inExigeGrupoDesoneracao) {
      if (!item.tributacaoRegular || vazio(item.tributacaoRegular.cst) || vazio(item.tributacaoRegular.cClassTrib))
        throw erro("TRIBUTACAO_REGULAR_OBRIGATORIA", `O cClassTrib ${item.cClassTrib} (CST ${item.cst}) exige informar a tributação regular (CST e cClassTrib que seriam aplicados sem a suspensão).`, "tributacaoRegular");
      cstEf = item.tributacaoRegular.cst; cClassEf = item.tributacaoRegular.cClassTrib;
      tDesoneracao = tCbsIbs;
      cl = Repo.buscarClassificacao(cClassEf, T.CBS, data);
      if (!cl) throw erro("CCLASSTRIB_NAO_ENCONTRADO", `cClassTrib da tributação regular (${cClassEf}) não encontrado/vigente em ${data}.`, "tributacaoRegular.cClassTrib");
      cstOk(cl, cstEf, "CBS e IBS (tributação regular)");
      vinculoDfe(cl);
      tCbsIbs = Repo.buscarTratamentoClassificacao(cl.id, data);
      if (!tCbsIbs) throw erro("TRATAMENTO_NAO_ENCONTRADO", `Tratamento tributário não encontrado para o cClassTrib ${cl.codigo} em ${data}.`, "tributacaoRegular.cClassTrib");
      if (tCbsIbs.inIncompatívelComSuspensao || tCbsIbs.inIncompativelComSuspensao)
        throw erro("INCOMPATIVEL_COM_SUSPENSAO", `O cClassTrib ${cClassEf} é incompatível com suspensão.`, "tributacaoRegular.cClassTrib");
      temDesoneracao = true;
    } else if (item.tributacaoRegular && tipoDfe && !vazio(item.tributacaoRegular.cClassTrib)) {
      const k = Repo.buscarClassificacao(item.tributacaoRegular.cClassTrib, T.CBS, data);
      if (k) vinculoDfe(k);
    }

    validarNomenclatura(tipoDfe, cl.id, cl.codigo, ncm, nbs, data);

    const aliquotaIS = analisarAliquotaIS(item, data);
    if (tipoDfe && !["NFE", "NFCE"].includes(tipoDfe.sigla.toUpperCase().replace(/[\s\-_]/g, "")) && aliquotaIS)
      throw erro("IS_NAO_ADMITIDO_DFE", `O Imposto Seletivo não é admitido no documento ${tipoDfe.sigla} (modelo ${tipoDfe.tipo}).`, "impostoSeletivo");
    const doc = !vazio(ncm) ? "NCM" : "NBS", codigoNom = !vazio(ncm) ? ncm : nbs;
    if (!aliquotaIS && ano(data) >= ANO_LIMITE_ALIQUOTAS_NOMINAIS && existeIncidenciaIS(ncm, nbs, data)) {
      if (!item.impostoSeletivo) throw erro("IS_NAO_INFORMADO", `Há incidência de Imposto Seletivo para o ${doc} ${codigoNom} em ${data}: informe o grupo de Imposto Seletivo.`, "impostoSeletivo");
      throw erro("IS_ALIQUOTA_NAO_INFORMADA", `Há incidência de Imposto Seletivo para o ${doc} ${codigoNom} em ${data}, mas a base da Receita não traz a alíquota do IS: informe a alíquota nominal (ad valorem e/ou ad rem).`, "aliquotasNominais.impostoSeletivo");
    }
    let tIS = null, clIS = null;
    if (aliquotaIS) {
      if (!item.impostoSeletivo) throw erro("IS_NAO_INFORMADO", `O ${doc} ${codigoNom} tem alíquota de Imposto Seletivo em ${data}: informe o grupo de Imposto Seletivo.`, "impostoSeletivo");
      validarQuantidadeEUnidade(item, aliquotaIS);
      if (!Repo.existeCst(item.impostoSeletivo.cst, T.IS, data)) throw erro("CST_IS_INVALIDO", `CST ${item.impostoSeletivo.cst} não é válido para o Imposto Seletivo em ${data}.`, "impostoSeletivo.cst");
      clIS = Repo.buscarClassificacao(item.impostoSeletivo.cClassTrib, T.IS, data);
      if (!clIS) throw erro("CCLASSTRIB_IS_NAO_ENCONTRADO", `cClassTrib ${item.impostoSeletivo.cClassTrib} não encontrado/vigente para o Imposto Seletivo em ${data}.`, "impostoSeletivo.cClassTrib");
      if (clIS.cst !== item.impostoSeletivo.cst) throw erro("CCLASSTRIB_NAO_VINCULADO_CST", `O cClassTrib ${clIS.codigo} não pertence ao CST ${item.impostoSeletivo.cst} (Imposto Seletivo).`, "impostoSeletivo.cClassTrib");
      tIS = Repo.buscarTratamentoClassificacao(clIS.id, data);
      if (!tIS) throw erro("TRATAMENTO_NAO_ENCONTRADO", `Tratamento tributário não encontrado para o cClassTrib ${clIS.codigo} (IS) em ${data}.`, "impostoSeletivo.cClassTrib");
    }
    return { tratamentoCbsIbs: tCbsIbs, tratamentoIS: tIS, tratamentoDesoneracao: tDesoneracao, aliquotaIS, temDesoneracao, resumo: { cClassTrib: cl.codigo, descricao: cl.descricao, cst: cl.cst } };
  }

  function validarQuantidadeEUnidade(item, aliquotaIS) {
    const is = item.impostoSeletivo;
    if (aliquotaIS.aliquotaAdRem != null && is) {
      if (D(is.quantidade) == null) throw erro("IS_QTD_OBRIGATORIA", "A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem.", "impostoSeletivo.quantidade");
      if (D(is.quantidade).lte(0)) throw erro("IS_QTD_INVALIDA", "A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem.", "impostoSeletivo.quantidade");
      if (vazio(is.unidade)) throw erro("IS_UNIDADE_OBRIGATORIA", "A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem.", "impostoSeletivo.unidade");
    }
    if (item.quantidade != null && D(item.quantidade).lte(0)) throw erro("QTD_INVALIDA", "A quantidade do item deve ser maior do que zero.", "quantidade");
  }

  function validarAliquotasNominais(item, data) {
    const a = item.aliquotasNominais;
    if (ano(data) < ANO_LIMITE_ALIQUOTAS_NOMINAIS) {
      const is = a && a.impostoSeletivo;
      if (a && (D(a.cbs) != null || D(a.ibsEstadual) != null || D(a.ibsMunicipal) != null || (is && (D(is.adValorem) != null || D(is.adRem) != null))))
        throw erro("ALIQUOTAS_NOMINAIS_INDEVIDAS", "Alíquotas nominais só podem ser informadas para fatos geradores a partir de 2027 (antes disso a calculadora usa as alíquotas de teste de 2026 da própria base).", "aliquotasNominais");
      return;
    }
    const s = Repo.situacaoPorCodigo(item.cst, T.CBS, data);
    if (!(s && s.SITR_IND_GIBSCBS)) return;
    if (!a || D(a.cbs) == null || D(a.ibsEstadual) == null || D(a.ibsMunicipal) == null)
      throw erro("ALIQUOTAS_NOMINAIS_OBRIGATORIAS", "A partir de 2027 é obrigatório informar as alíquotas nominais de CBS, IBS-UF e IBS-Município para CSTs que geram grupo de IBS/CBS (a base da Receita não traz as alíquotas padrão por UF/município).", "aliquotasNominais");
  }

  function validarBaseLegado(item) {
    const is = item.impostoSeletivo;
    const bc = D(item.baseCalculo);
    if (!is) { if (bc == null) throw erro("BASE_NAO_INFORMADA", "A base de cálculo deve ser informada.", "baseCalculo"); return bc; }
    const bcIS = D(is.baseCalculo);
    if (bcIS == null) throw erro("BASE_IS_NAO_INFORMADA", "A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo é informado.", "impostoSeletivo.baseCalculo");
    const inf = D(is.impostoInformado);
    if (bc == null) return Arred.arredondarInterno(bcIS.add(inf || Z));
    if (inf != null) { if (!bc.eq(bcIS.add(inf))) throw erro("BASE_INCONSISTENTE", `Base de cálculo (${bc}) deve ser igual à base do IS (${bcIS}) + imposto informado (${inf}).`, "baseCalculo"); }
    else if (bc.lt(bcIS)) throw erro("BASE_MENOR_QUE_BASE_IS", `Base de cálculo (${bc}) menor que a base do Imposto Seletivo (${bcIS}).`, "baseCalculo");
    return bc;
  }

  /**
   * Processa um item. @returns resultado de calcularItem. Lança ErroRegra.
   * JAVA: ProcessamentoItemService.processarItem
   */
  function processarItem(operacao, itemIn, data, tipoDfe) {
    const item = JSON.parse(JSON.stringify(itemIn)); // não altera a entrada
    if (item.quantidade == null || item.quantidade === "") item.quantidade = "1";
    if (vazio(item.unidade)) item.unidade = "UN";
    const comp = item.componentes;
    const possuiComp = comp && Object.values(comp).some((v) => v != null && v !== "");
    let basesCalculadas = null;
    if (possuiComp) {
      const r = RTC.BaseCalculo.aplicarComponentes(operacao, item, comp, data);
      item.baseCalculo = r.baseItem; basesCalculadas = r.resultado;
      if (item.impostoSeletivo) item.impostoSeletivo.baseCalculo = r.baseIS;
    } else {
      item.baseCalculo = validarBaseLegado(item);
      if (item.impostoSeletivo && item.baseCalculo != null) item.baseCalculo = String(item.baseCalculo);
    }
    if (!vazio(item.ncm) && !vazio(item.nbs)) throw erro("NCM_NBS_SIMULTANEAS", "Informe NCM (mercadoria) ou NBS (serviço) — não os dois ao mesmo tempo.", "ncm");
    if (!vazio(item.ncm) && !Repo.existeNcm(item.ncm, data)) throw erro("NCM_NAO_ENCONTRADO", `NCM ${item.ncm} não encontrado/vigente em ${data}.`, "ncm");
    if (!vazio(item.nbs) && !Repo.existeNbs(item.nbs, data)) throw erro("NBS_NAO_ENCONTRADA", `NBS ${item.nbs} não encontrada/vigente em ${data}.`, "nbs");
    if (!Repo.existeCst(item.cst, T.CBS, data)) throw erro("CST_INVALIDO", `CST ${item.cst} não é válido para CBS/IBS em ${data}.`, "cst");
    validarAliquotasNominais(item, data);
    const trat = obterTratamento(item, data, tipoDfe);

    const pRedutor = operacao.tpEnteGov == null ? Z : Repo.redutorCompraGov(data);
    if (pRedutor == null) throw erro("REDUTOR_COMPRA_GOV_NAO_ENCONTRADO", "Redutor de compra governamental não encontrado.");
    const op = { tpEnteGov: operacao.tpEnteGov, pRedutor, codigoUf: Repo.codigoUf(operacao.uf), municipio: operacao.municipio };
    const res = calcularItem(op, item, trat, data);
    res.basesCalculadas = basesCalculadas;
    res.baseCalculoUsada = item.baseCalculo;
    return res;
  }

  RTC.Motor = { processarItem, calcularItem, calcularCbsIbs, calcularIS, valoresEfetivosCompraGov, ErroRegra, ENTES, ANO_LIMITE_ALIQUOTAS_NOMINAIS };
})(globalThis);

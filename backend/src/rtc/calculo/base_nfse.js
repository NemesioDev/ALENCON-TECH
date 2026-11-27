/*
 * Base de cálculo unificada da NFS-e (RG = IBS/CBS regular e SN = Simples Nacional).
 * Porta de BaseCalculoUnificadaNfseService.java (+ OpcaoSimplesNacional, RegimeApuracaoIbsCbsSN,
 * SituacaoOperacaoNfse, TipoAjusteNfse). Esta é a ÚNICA parte do código da Receita em que
 * o Simples Nacional aparece.
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});
  const { Decimal, Arred } = RTC;
  const Z = Decimal.ZERO;
  const ANO_EXTINCAO_PIS_COFINS = 2027, ANO_EXTINCAO_ISSQN = 2033;

  const OPCOES_SN = { 1: "Não optante", 2: "MEI", 3: "Optante ME/EPP", 4: "Optante pendente" };
  const REG_AP = { 1: "IBS+CBS pelo Simples Nacional", 2: "CBS pelo SN + IBS regular", 3: "Ambos regulares (IBS e CBS fora do SN)" };
  const SITUACOES = { comum: "Comum", salaoParceiro: "Salão parceiro", locacao9903: "Locação de imóveis (subitem 99.03)" };
  // código → [repercuteIbsCbs, repercuteSN, requerDescricao]
  const AJUSTES = {
    "101": ["Subcontratação", true, false, false], "102": ["Consórcio", true, false, false], "103": ["Intermediação", true, false, false],
    "104": ["Cessão de mão de obra", true, false, false], "105": ["Ressarcimento", true, false, false], "199": ["Outros", true, false, true],
    "9": ["Profissional parceiro", false, true, false],
  };

  const d = (v) => (v == null || v === "" ? Z : Decimal.de(v));
  const dn = (v) => (v == null || v === "" ? null : Decimal.de(v));
  const R = (c, m) => ({ codigo: c, mensagem: m });

  function calcular(inp) {
    const avisos = [], erros = [];
    const op = Number(inp.opSimpNac), reg = inp.regApIBSCBSSN == null || inp.regApIBSCBSSN === "" ? null : Number(inp.regApIBSCBSSN);
    const sit = inp.situacao || "comum";
    const docs = inp.documentos || [];
    if (!OPCOES_SN[op]) throw new RTC.Motor.ErroRegra("OPSN_INVALIDA", "Opção pelo Simples Nacional inválida (use 1 a 4).", "opSimpNac");
    if (!SITUACOES[sit]) throw new RTC.Motor.ErroRegra("SITUACAO_INVALIDA", "Situação da operação NFS-e inválida.", "situacao");
    const mei = op === 2, optante = op === 3 || op === 4, pendente = op === 4;
    if (sit === "locacao9903" && !inp.locacao) throw new RTC.Motor.ErroRegra("LOCACAO_OBRIGATORIA", "Campo locação obrigatório quando a situação é locação (99.03).", "locacao");
    // validarNegocio
    if (optante && reg == null) erros.push(R("EXXX-REGAP", "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional"));
    if (op === 1 && reg != null) erros.push(R("EXXX-REGAP", "Campo regApIBSCBSSN proibido para não optante do Simples Nacional"));
    if ((mei || op === 3) && sit === "locacao9903") erros.push(R("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional"));
    // scanDocumentos
    const validos = [];
    for (const doc of docs) {
      const t = AJUSTES[doc.tpAjusteBC];
      if (!t) { avisos.push(`Tipo de ajuste '${doc.tpAjusteBC}' desconhecido: documento ignorado`); continue; }
      if (t[3] && !(doc.xTpAjusteBC && String(doc.xTpAjusteBC).trim())) { erros.push(R("LEIAUTE-XTP", "Campo xTpAjusteBC obrigatório para tipo de ajuste 199")); continue; }
      validos.push(doc);
    }
    if (mei) {
      avisos.push("E1302: Operação MEI: bases de cálculo não aplicáveis");
      if (docs.length) erros.push(R("E0436", "Documentos de ajuste não são permitidos para MEI"));
      return { baseRG: null, baseSN: null, avisos, erros };
    }
    const loc = sit === "locacao9903";
    const soma = (idx) => (loc ? Z : validos.filter((x) => AJUSTES[x.tpAjusteBC][idx]).reduce((a, x) => a.add(d(x.vAjusteAplic)), Z));
    const vCalcAjusteBCIBSCBS = soma(1), somaProfParceiro = soma(2);
    const vServ = d(inp.vServ);
    if (vCalcAjusteBCIBSCBS.gt(Z) && vCalcAjusteBCIBSCBS.gte(vServ))
      erros.push(R("E1534", `Soma dos ajustes (${Arred.formatarMoeda(vCalcAjusteBCIBSCBS)}) excede ou iguala o valor do serviço (${Arred.formatarMoeda(vServ)})`));
    if (loc && docs.length) avisos.push("Documentos de ajuste ignorados em contexto de locação de imóveis");
    if (!loc && inp.locacao) avisos.push("Grupo locacao ignorado fora de contexto de locação de imóveis");

    const ano = Number(inp.anoFatoGerador);
    const pis = ano < ANO_EXTINCAO_PIS_COFINS ? d(inp.vPIS) : Z, cofins = ano < ANO_EXTINCAO_PIS_COFINS ? d(inp.vCOFINS) : Z;
    // baseRG
    let baseRG;
    const fator = loc ? Arred.dividirPorCem(d(inp.locacao.pCopropriedade)) : null;
    const locEf = (v) => Arred.multiplicar(fator, d(v));
    if (loc) {
      baseRG = locEf(inp.locacao.vTotOper);
      baseRG = Arred.subtrair(baseRG, locEf(inp.locacao.vDescIncondTot));
      baseRG = Arred.subtrair(baseRG, locEf(inp.locacao.somaAjustesLocImoveis));
      baseRG = Arred.subtrair(baseRG, pis); baseRG = Arred.subtrair(baseRG, cofins);
    } else {
      const issqn = ano < ANO_EXTINCAO_ISSQN ? d(inp.vISSQN) : Z;
      baseRG = vServ;
      for (const x of [d(inp.vDescIncond), vCalcAjusteBCIBSCBS, issqn, pis, cofins]) baseRG = Arred.subtrair(baseRG, x);
    }
    // baseSN
    let baseSN = null;
    if (!(op === 1 || mei) && reg != null) {
      baseSN = loc ? Arred.subtrair(locEf(inp.locacao.vTotOper), locEf(inp.locacao.vDescIncondTot)) : Arred.subtrair(vServ, d(inp.vDescIncond));
      baseSN = Arred.subtrair(baseSN, vCalcAjusteBCIBSCBS);
      if (sit === "salaoParceiro" && reg !== 3) baseSN = Arred.subtrair(baseSN, somaProfParceiro);
    }
    if (pendente) avisos.push("Optante pendente: cálculo realizado com ressalva");
    const rg = baseRG.setScale(2, Decimal.HALF_EVEN), sn = baseSN ? baseSN.setScale(2, Decimal.HALF_EVEN) : null;
    if (rg.isNeg()) erros.push(R("BASE-NEGATIVA", `Base de cálculo RG negativa: ${Arred.formatarMoeda(rg)}`));
    if (sn && sn.isNeg()) erros.push(R("BASE-NEGATIVA", `Base de cálculo SN negativa: ${Arred.formatarMoeda(sn)}`));
    return { baseRG: rg, baseSN: sn, avisos, erros };
  }

  RTC.BaseNfse = { calcular, OPCOES_SN, REG_AP, SITUACOES, AJUSTES };
})(globalThis);

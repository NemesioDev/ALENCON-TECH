/*
 * Fachada da camada de cálculo: recebe o PERFIL do cliente (objeto simples), valida, aplica o
 * regime e chama o motor. A tela só fala com RTC.Calculadora.calcular(perfil) e RTC.Calculadora.validar(perfil).
 *
 * ATENÇÃO — INFERÊNCIA: o código da Receita só implementa o "regime regular" (IBS/CBS/IS iguais para
 * qualquer contribuinte). Não há alíquota nem regra diferente para Lucro Real × Lucro Presumido.
 * O Simples Nacional aparece apenas na base de cálculo da NFS-e (opSimpNac/regApIBSCBSSN). O mapeamento
 * "regime → quais tributos o motor apura" abaixo (REGIMES) é INTERPRETAÇÃO a partir desses enums e deve ser conferida.
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});
  const { Decimal, Repo, Motor } = RTC;

  /** INFERIDO. apura = quais tributos o motor regular calcula para o contribuinte. */
  const REGIMES = {
    REGULAR: { nome: "Regime regular (Lucro Real, Lucro Presumido ou Simples não optante)", opSimpNac: 1, regAp: false, apura: { CBS: true, IBS: true } },
    SN_ME_EPP: { nome: "Simples Nacional — optante ME/EPP", opSimpNac: 3, regAp: true },
    SN_PENDENTE: { nome: "Simples Nacional — optante pendente", opSimpNac: 4, regAp: true },
    MEI: { nome: "MEI", opSimpNac: 2, regAp: false, apura: { CBS: false, IBS: false } },
  };
  /** INFERIDO a partir de RegimeApuracaoIbsCbsSN. */
  const APURA_POR_REGAP = { 1: { CBS: false, IBS: false }, 2: { CBS: false, IBS: true }, 3: { CBS: true, IBS: true } };

  const vazio = (s) => s == null || String(s).trim() === "";
  const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(Date.parse(s));
  const numOk = (v) => { try { Decimal.deTextoBR(v); return true; } catch (e) { return false; } };
  // aceita "1.234,56" e "1234.56"; devolve texto decimal canônico (ou o texto cru, para a validação acusar)
  const norm = (v) => { if (vazio(v)) return null; try { return Decimal.deTextoBR(v).toString(); } catch (e) { return String(v).trim(); } };

  /** Valida o perfil; devolve lista de {campo, mensagem}. Não lança. */
  function validar(p) {
    const e = [];
    const add = (campo, mensagem) => e.push({ campo, mensagem });
    const it = p.item || {};
    if (!REGIMES[p.regime]) add("regime", "Selecione o regime tributário do contribuinte.");
    if (REGIMES[p.regime] && REGIMES[p.regime].regAp && vazio(p.regApIBSCBSSN)) add("regApIBSCBSSN", "Optante do Simples Nacional: informe o regime de apuração do IBS/CBS (1, 2 ou 3).");
    if (REGIMES[p.regime] && !REGIMES[p.regime].regAp && !vazio(p.regApIBSCBSSN) && p.regime === "REGULAR") add("regApIBSCBSSN", "O regime de apuração IBS/CBS do Simples não se aplica a quem não é optante.");
    if (!ehData(p.data)) add("data", "Informe a data do fato gerador (AAAA-MM-DD).");
    else if (p.data < "2026-01-01") add("data", "A base da Receita só cobre fatos geradores a partir de 2026.");
    if (vazio(p.uf) || !Repo.ufExiste(p.uf)) add("uf", "Selecione a UF do destinatário/local da operação.");
    if (vazio(p.municipio)) add("municipio", "Selecione o município.");
    else if (!vazio(p.uf) && Repo.ufDoMunicipio(Number(p.municipio)) !== p.uf) add("municipio", "O município não pertence à UF informada.");
    if (!vazio(p.ufOrigem) && !Repo.ufExiste(p.ufOrigem)) add("ufOrigem", "UF de origem inválida.");
    if (vazio(it.ncm) && vazio(it.nbs)) add("ncm", "Informe o NCM (mercadoria) ou a NBS (serviço).");
    if (!vazio(it.ncm) && !vazio(it.nbs)) add("ncm", "Informe NCM ou NBS, não os dois.");
    if (!vazio(it.ncm) && !/^\d{8}$/.test(it.ncm)) add("ncm", "NCM deve ter 8 dígitos.");
    if (!vazio(it.nbs) && !/^\d{9}$/.test(it.nbs)) add("nbs", "NBS deve ter 9 dígitos.");
    if (vazio(it.cst)) add("cst", "Selecione o CST.");
    if (vazio(it.cClassTrib)) add("cClassTrib", "Selecione o cClassTrib.");
    const temComp = it.componentes && Object.values(it.componentes).some((v) => !vazio(v));
    const nfse = p.tipoDocumento === 91 && p.nfse && !vazio(p.nfse.vServ);
    if (!temComp && !nfse && vazio(it.baseCalculo)) add("baseCalculo", "Informe o valor da operação (base de cálculo) ou os componentes.");
    for (const [c, v] of [["baseCalculo", it.baseCalculo], ["quantidade", it.quantidade]]) if (!vazio(v) && !numOk(v)) add(c, "Valor numérico inválido.");
    if (!vazio(it.baseCalculo) && numOk(it.baseCalculo) && Decimal.deTextoBR(it.baseCalculo).isNeg()) add("baseCalculo", "A base de cálculo não pode ser negativa.");
    if (p.tipoDocumento != null && p.tipoDocumento !== "" && !Repo.tipoDfePorTipo(Number(p.tipoDocumento), p.data)) add("tipoDocumento", "Tipo de documento fiscal inexistente ou fora de vigência.");
    if (temComp && ![55, 65].includes(Number(p.tipoDocumento))) add("tipoDocumento", "Para usar os componentes (vProd, vFrete…) o documento deve ser NF-e (55) ou NFC-e (65).");
    if (!vazio(p.tpEnteGov) && !Motor.ENTES[p.tpEnteGov]) add("tpEnteGov", "Tipo de ente governamental inválido.");
    if (p.regime === "MEI" && p.tipoDocumento === 91 && p.nfse && (p.nfse.documentos || []).length) add("nfse.documentos", "Documentos de ajuste não são permitidos para MEI (E0436).");
    return e;
  }

  function normalizarItem(it) {
    const o = JSON.parse(JSON.stringify(it));
    for (const k of ["baseCalculo", "quantidade"]) o[k] = norm(o[k]);
    for (const k of ["ncm", "nbs", "unidade"]) if (vazio(o[k])) delete o[k];
    if (o.componentes) { for (const k of Object.keys(o.componentes)) o.componentes[k] = norm(o.componentes[k]); }
    if (o.aliquotasNominais) {
      const a = o.aliquotasNominais;
      for (const k of ["cbs", "ibsEstadual", "ibsMunicipal"]) a[k] = norm(a[k]);
      if (a.impostoSeletivo) { a.impostoSeletivo.adValorem = norm(a.impostoSeletivo.adValorem); a.impostoSeletivo.adRem = norm(a.impostoSeletivo.adRem); }
      if (["cbs", "ibsEstadual", "ibsMunicipal"].every((k) => a[k] == null) && !(a.impostoSeletivo && (a.impostoSeletivo.adValorem || a.impostoSeletivo.adRem))) delete o.aliquotasNominais;
    }
    if (o.impostoSeletivo) {
      const s = o.impostoSeletivo;
      if (vazio(s.cst) && vazio(s.cClassTrib) && vazio(s.baseCalculo)) delete o.impostoSeletivo;
      else for (const k of ["baseCalculo", "quantidade", "impostoInformado"]) s[k] = norm(s[k]);
    }
    if (o.tributacaoRegular && vazio(o.tributacaoRegular.cst) && vazio(o.tributacaoRegular.cClassTrib)) delete o.tributacaoRegular;
    return o;
  }

  // exibição: no máximo 8 casas (a precisão interna da Receita); não afeta o cálculo
  const m = (d) => (d == null ? null : d.s > 8 ? d.setScale(8, Decimal.HALF_EVEN).toString() : d.toString());
  function tributo(o, aplicaRegime) {
    if (!o) return null;
    return {
      nome: o.nome, apurado: aplicaRegime, base: m(o.baseCalculo), aliquotaPct: m(o.aliquota), aliquotaEfetivaPct: o.grupoReducao ? m(o.grupoReducao.pAliqEfet) : m(o.aliquota),
      reducaoPct: o.grupoReducao ? m(o.grupoReducao.pRedAliq) : null, valorCalculado: m(o.tributoCalculado), valorDevido: m(o.tributoDevido),
      diferimento: o.grupoDiferimento ? { valor: m(o.grupoDiferimento.vDif), pct: m(o.grupoDiferimento.pDif) } : null,
      tributacaoRegular: o.tributacaoRegular ? { cst: o.tributacaoRegular.cst, cClassTrib: o.tributacaoRegular.cClassTrib, base: m(o.tributacaoRegular.baseCalculo), aliquotaPct: m(o.tributacaoRegular.aliquotaEfetiva), valor: m(o.tributacaoRegular.tributoDevido) } : null,
      compraGov: o.compraGov ? true : false, tratamento: o.tratamento, memoria: o.memoria.map((x) => ({ ...x, resultado: m(x.resultado) })),
    };
  }

  /**
   * Calcula. Retorna { ok, erros:[{campo,mensagem}], avisos:[], resultado }.
   * Nunca lança por erro de regra.
   */
  function calcular(p) {
    const avisos = [];
    const erros = validar(p);
    if (erros.length) return { ok: false, erros, avisos };
    const reg = REGIMES[p.regime];
    let apura = reg.apura;
    if (reg.regAp) apura = APURA_POR_REGAP[Number(p.regApIBSCBSSN)];
    if (!apura) return { ok: false, erros: [{ campo: "regApIBSCBSSN", mensagem: "Regime de apuração IBS/CBS do Simples deve ser 1, 2 ou 3." }], avisos };
    try {
      const item = normalizarItem(p.item);
      let nfseRes = null;
      if (p.tipoDocumento === 91 && p.nfse && !vazio(p.nfse.vServ)) {
        nfseRes = RTC.BaseNfse.calcular({ ...p.nfse, opSimpNac: reg.opSimpNac, regApIBSCBSSN: reg.regAp ? p.regApIBSCBSSN : null, anoFatoGerador: Number(p.data.slice(0, 4)) });
        nfseRes.avisos.forEach((a) => avisos.push(a));
        if (nfseRes.erros.length) return { ok: false, erros: nfseRes.erros.map((x) => ({ campo: "nfse", mensagem: `${x.codigo}: ${x.mensagem}` })), avisos };
        if (nfseRes.baseRG == null) avisos.push("MEI: a base de cálculo da NFS-e não se aplica; IBS/CBS regulares não são apurados.");
        else if (item.baseCalculo == null) item.baseCalculo = nfseRes.baseRG.toString();
        else if (!Decimal.de(item.baseCalculo).eq(nfseRes.baseRG)) return { ok: false, erros: [{ campo: "baseCalculo", mensagem: `A base informada (${item.baseCalculo}) difere da base RG calculada pela NFS-e (${nfseRes.baseRG}). Deixe em branco para usar a calculada.` }], avisos };
      }
      if (item.baseCalculo == null && !item.componentes) item.baseCalculo = "0";
      const tipoDfe = vazio(p.tipoDocumento) ? null : Repo.tipoDfePorTipo(Number(p.tipoDocumento), p.data);
      const op = { uf: p.uf, municipio: Number(p.municipio), tpEnteGov: vazio(p.tpEnteGov) ? null : Number(p.tpEnteGov), tpDoc: vazio(p.tipoDocumento) ? null : Number(p.tipoDocumento) };
      const r = Motor.processarItem(op, item, p.data, tipoDfe);
      if (reg.regAp && Number(p.regApIBSCBSSN) === 1) avisos.push("Regime de apuração 1 (IBS+CBS pelo Simples): IBS e CBS são recolhidos no DAS; os valores abaixo são só o cálculo regular de referência e NÃO são devidos separadamente. (Interpretação — confira.)");
      if (reg.regAp && Number(p.regApIBSCBSSN) === 2) avisos.push("Regime de apuração 2: CBS é recolhida pelo Simples; apenas o IBS é apurado de forma regular. O valor de CBS é só referência. (Interpretação — confira.)");
      if (p.regime === "MEI") avisos.push("MEI: IBS/CBS regulares não se aplicam; os valores são só referência de cálculo regular. (Interpretação — confira.)");
      if (p.regime === "SN_PENDENTE") avisos.push("Optante pendente: cálculo com ressalva (a Receita marca valores como pendentes/suspensos).");
      (r.basesCalculadas ? r.basesCalculadas.avisos : []).forEach((a) => avisos.push(a));
      const is = r.IS ? { nome: "IS", apurado: true, base: m(r.IS.baseCalculo), aliquotaAdValoremPct: m(r.IS.aliquotaAdValoremPct), aliquotaAdRem: m(r.IS.aliquotaAdRem), valorDevido: m(r.IS.valor), tratamento: r.IS.tratamento, memoria: r.IS.memoria.map((x) => ({ ...x, resultado: m(x.resultado) })) } : null;
      const ibsUF = tributo(r.IBSUF, apura.IBS), ibsMun = tributo(r.IBSMun, apura.IBS), cbs = tributo(r.CBS, apura.CBS);
      const soma = (arr) => arr.filter((x) => x && x.valorDevido != null).reduce((a, x) => a.add(Decimal.de(x.valorDevido)), Decimal.ZERO);
      const devIbs = soma([ibsUF, ibsMun].filter((x) => x && x.apurado)), devCbs = soma([cbs].filter((x) => x && x.apurado)), devIs = soma([is]);
      return {
        ok: true, erros: [], avisos,
        resultado: {
          regime: reg.nome, classificacao: r.classificacao, IS: is, CBS: cbs, IBSUF: ibsUF, IBSMun: ibsMun,
          totais: { IBS: devIbs.toString(), CBS: devCbs.toString(), IS: devIs.toString(), geral: devIbs.add(devCbs).add(devIs).toString() }, // INFERIDO: soma simples
          gIBSCBS: r.gIBSCBS ? { vBC: m(r.gIBSCBS.vBC), vIBS: m(r.gIBSCBS.vIBS), vCBS: m(r.gIBSCBS.vCBS), gTribRegular: r.gIBSCBS.gTribRegular, gTribCompraGov: r.gIBSCBS.gTribCompraGov } : null,
          baseNfse: nfseRes ? { baseRG: m(nfseRes.baseRG), baseSN: m(nfseRes.baseSN) } : null,
          basesComponentes: r.basesCalculadas ? { RG: m(r.basesCalculadas.baseRG), IS: m(r.basesCalculadas.baseIS), SN: m(r.basesCalculadas.baseSN) } : null,
          versaoBase: Repo.meta().ultimaMigracao + " — " + Repo.meta().descricao,
        },
      };
    } catch (ex) {
      if (ex instanceof Motor.ErroRegra) return { ok: false, erros: [{ campo: ex.campo, mensagem: ex.message, codigo: ex.codigo }], avisos };
      return { ok: false, erros: [{ campo: null, mensagem: "Erro inesperado no cálculo: " + ex.message }], avisos };
    }
  }

  RTC.Calculadora = { REGIMES, APURA_POR_REGAP, validar, calcular };
})(globalThis);

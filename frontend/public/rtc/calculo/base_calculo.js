/*
 * Base de cálculo por componentes (vProd, vFrete, vDesc...) — porta de
 *   ElementoBaseCalculo.java, BaseCalculoUnificadaService.java e
 *   ProcessamentoItemService.validarBaseCalculoComComponentes / inferirNatureza.
 * Calcula 3 bases: RG (IBS/CBS), IS (Imposto Seletivo) e SN (Simples Nacional).
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});
  const { Decimal, Arred } = RTC;
  const Z = Decimal.ZERO;

  // JAVA: enum ElementoBaseCalculo (tag, operação, bases, natureza, anoIni, anoFim, modelos)
  const ELEMENTOS = [
    ["vProd", "SOMA", ["RG", "IS", "SN"], null, 2026, 2033, [55, 65]],
    ["vFrete", "SOMA", ["RG", "IS", "SN"], null, 2026, 2033, [55, 65]],
    ["vSeg", "SOMA", ["RG", "IS", "SN"], null, 2026, 2033, [55, 65]],
    ["vOutro", "SOMA", ["RG", "IS", "SN"], null, 2026, 2033, [55, 65]],
    ["vII", "SOMA", ["RG", "IS"], "BEM", 2026, 2033, [55]],
    ["vIS", "SOMA", ["RG", "SN"], null, 2027, 2033, [55, 65]],
    ["vDesc", "SUBTRAI", ["RG", "IS", "SN"], null, 2026, 2033, [55, 65]],
    ["vPIS", "SUBTRAI", ["RG", "IS"], null, 2026, 2026, [55, 65]],
    ["vCOFINS", "SUBTRAI", ["RG", "IS"], null, 2026, 2026, [55, 65]],
    ["vICMS", "SUBTRAI", ["RG", "IS"], "BEM", 2026, 2032, [55, 65]],
    ["vICMSUFDest", "SUBTRAI", ["RG", "IS"], "BEM", 2026, 2032, [55]],
    ["vFCP", "SUBTRAI", ["RG", "IS"], "BEM", 2026, 2032, [55, 65]],
    ["vFCPUFDest", "SUBTRAI", ["RG", "IS"], "BEM", 2026, 2032, [55]],
    ["vICMSMono", "SUBTRAI", ["RG", "IS"], "BEM", 2026, 2032, [55, 65]],
    ["vISSQN", "SUBTRAI", ["RG", "IS"], "SERVICO", 2026, 2032, [55, 65]],
  ].map(([tag, operacao, bases, natureza, ini, fim, modelos]) => ({ tag, operacao, bases, natureza, ini, fim, modelos }));

  const compoe = (e, ano, nat, doc) => ano >= e.ini && ano <= e.fim && (e.natureza == null || (nat != null && e.natureza === nat)) && e.modelos.includes(doc);
  function motivo(e, ano, nat, doc) {
    if (!(ano >= e.ini && ano <= e.fim)) return `Campo ${e.tag} não compõe as bases para o ano ${ano} (vigência ${e.ini}–${e.fim}) e foi ignorado no cálculo`;
    if (!(e.natureza == null || (nat != null && e.natureza === nat))) return `Campo ${e.tag} não compõe as bases para a natureza ${nat} (aplicável apenas a ${e.natureza}) e foi ignorado no cálculo`;
    return `Campo ${e.tag} não compõe as bases para o documento modelo ${doc} e foi ignorado no cálculo`;
  }
  const dec = (v) => (v == null || v === "" ? null : Decimal.de(v));

  /** JAVA: BaseCalculoUnificadaService.calcular */
  function calcular(comp, ano, natureza, tpDoc) {
    if (tpDoc !== 55 && tpDoc !== 65) throw new RTC.Motor.ErroRegra("TPDOC_INVALIDO", "Tipo de documento deve ser 55 (NF-e) ou 65 (NFC-e) para usar componentes da base de cálculo.", "tpDoc");
    const soma = { RG: Z, IS: Z, SN: Z }, subtrai = { RG: Z, IS: Z, SN: Z };
    const avisos = [];
    for (const e of ELEMENTOS) {
      const v = dec(comp[e.tag]);
      if (!compoe(e, ano, natureza, tpDoc)) { if (v && !v.isZero()) avisos.push(motivo(e, ano, natureza, tpDoc)); continue; }
      if (!v || v.isZero()) continue;
      const alvo = e.operacao === "SOMA" ? soma : subtrai;
      for (const b of e.bases) alvo[b] = alvo[b].add(v);
    }
    return { baseRG: Arred.subtrair(soma.RG, subtrai.RG), baseIS: Arred.subtrair(soma.IS, subtrai.IS), baseSN: Arred.subtrair(soma.SN, subtrai.SN), avisos };
  }

  function inferirNatureza(item) {
    const ncm = item.ncm && String(item.ncm).trim(), nbs = item.nbs && String(item.nbs).trim();
    if (ncm && nbs) return null;
    return ncm ? "BEM" : nbs ? "SERVICO" : null;
  }

  /** JAVA: validarBaseCalculoComComponentes. Devolve as bases a usar no item. */
  function aplicarComponentes(operacao, item, comp, data) {
    const E = (c, m, campo) => new RTC.Motor.ErroRegra(c, m, campo);
    const r = calcular(comp, Number(String(data).slice(0, 4)), inferirNatureza(item), operacao.tpDoc);
    const is = item.impostoSeletivo;
    let baseItem = dec(item.baseCalculo), baseIS = is ? dec(is.baseCalculo) : null;
    if (is) {
      if (r.baseIS.isNeg()) throw E("BASE_IS_NEGATIVA", "A base de cálculo do Imposto Seletivo calculada a partir dos componentes é negativa", "componentes");
      if (baseIS != null && !baseIS.eq(Arred.arredondarInterno(r.baseIS))) throw E("BASE_COMPONENTES_INCONSISTENTE", `A base do IS declarada (${baseIS}) difere da calculada a partir dos componentes (${r.baseIS}).`, "impostoSeletivo.baseCalculo");
      if (baseIS == null) baseIS = r.baseIS;
      // JAVA: com IS, o método retorna sem preencher a BC do item. INFERIDO: aqui a BC do item (IBS/CBS) vem da base RG dos componentes
      // quando não informada, senão o item ficaria sem base (o Java deixaria null e depende do chamador).
      if (baseItem == null) baseItem = r.baseRG;
    } else {
      if (r.baseRG.isNeg()) throw E("BASE_NEGATIVA", "A base de cálculo calculada a partir dos componentes é negativa", "componentes");
      if (baseItem != null && !baseItem.eq(Arred.arredondarInterno(r.baseRG))) throw E("BASE_COMPONENTES_INCONSISTENTE", `A base de cálculo declarada (${baseItem}) difere da calculada a partir dos componentes (${r.baseRG}).`, "baseCalculo");
      if (baseItem == null) baseItem = r.baseRG;
    }
    return { baseItem: baseItem.toString(), baseIS: baseIS ? baseIS.toString() : null, resultado: r };
  }

  RTC.BaseCalculo = { ELEMENTOS, calcular, aplicarComponentes, inferirNatureza };
})(globalThis);

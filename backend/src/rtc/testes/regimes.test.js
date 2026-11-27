const test = require("node:test"), assert = require("node:assert/strict");
const RTC = require("./_carregar.js");
const { Calculadora: C } = RTC;

const AL = { cbs: "8.8", ibsEstadual: "17.7", ibsMunicipal: "0" };   // alíquotas de TESTE informadas (a base da Receita não as traz)
const BASE = { regime: "REGULAR", data: "2027-03-01", uf: "SP", municipio: "3550308", tipoDocumento: 55 };
const NCM_CAMARAO = "03061710";   // NCM vinculado ao cClassTrib 200034 (redução 60%)
const calc = (p) => C.calcular({ ...BASE, ...p });
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r.erros)); return r.resultado; };

// ================= REGIME REGULAR =================
test("Regular 2027: tributação integral (000001) — CBS 8,8% e IBS-UF 17,7% sobre 1.000", () => {
  const r = ok(calc({ item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "1000", aliquotasNominais: AL } }));
  assert.equal(r.CBS.base, "1000.00000000"); assert.equal(r.CBS.valorDevido, "88.00000000");
  assert.equal(r.IBSUF.valorDevido, "177.00000000"); assert.equal(r.IBSMun.valorDevido, "0.00000000");
  assert.equal(r.IS, null); assert.equal(r.totais.geral, "265.00000000");
});
test("Regular 2026: usa alíquotas de referência da base (CBS 0,9% / IBS 0,1%)", () => {
  const r = ok(calc({ data: "2026-03-01", item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "1000" } }));
  assert.equal(r.CBS.valorDevido, "9.00000000"); assert.equal(r.IBSUF.valorDevido, "1.00000000");
});
test("Regular 2026: informar alíquotas nominais é proibido", () => {
  const r = calc({ data: "2026-03-01", item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "1000", aliquotasNominais: AL } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "ALIQUOTAS_NOMINAIS_INDEVIDAS");
});
test("Regular 2027: sem alíquotas nominais é erro explícito (não inventa alíquota)", () => {
  const r = calc({ item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "1000" } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "ALIQUOTAS_NOMINAIS_OBRIGATORIAS");
});
test("Regular: redução de 60% (200034) — alíquota efetiva de CBS 3,52%", () => {
  const r = ok(calc({ item: { ncm: NCM_CAMARAO, cst: "200", cClassTrib: "200034", baseCalculo: "1000", aliquotasNominais: AL } }));
  assert.equal(r.CBS.reducaoPct, "60.000000"); assert.equal(r.CBS.aliquotaEfetivaPct, "3.520000");
  assert.equal(r.CBS.valorDevido, "35.20000000"); assert.equal(r.IBSUF.valorDevido, "70.80000000");
});
test("Regular: redução de 100% zera o tributo (200001)", () => {
  const r = ok(calc({ tipoDocumento: 55, item: { ncm: "07020000", cst: "200", cClassTrib: "200014", baseCalculo: "1000", aliquotasNominais: AL } }));
  assert.equal(Number(r.CBS.valorDevido), 0); assert.equal(r.CBS.reducaoPct, "100.000000");
});
test("Regular: cClassTrib não admitido no tipo de documento (200001 em NF-e) é rejeitado", () => {
  const r = calc({ item: { ncm: "22021000", cst: "200", cClassTrib: "200001", baseCalculo: "1000", aliquotasNominais: AL } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "CCLASSTRIB_NAO_VINCULADO_DFE");
});
test("Regular: NCM fora do anexo do cClassTrib é rejeitado", () => {
  const r = calc({ item: { ncm: "22021000", cst: "200", cClassTrib: "200034", baseCalculo: "1000", aliquotasNominais: AL } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "NCM_NAO_VINCULADA");
});
test("Regular: serviço NFS-e com NBS de educação (200028, 60%)", () => {
  const r = ok(calc({ tipoDocumento: 91, item: { nbs: "122011100", cst: "200", cClassTrib: "200028", baseCalculo: "1000", aliquotasNominais: AL } }));
  assert.equal(r.CBS.valorDevido, "35.20000000");
});
test("Regular: Imposto Seletivo ad valorem — base do IBS/CBS = base informada − IS informado + IS calculado (fórmula da Receita)", () => {
  const r = ok(calc({ item: { ncm: "22021000", cst: "000", cClassTrib: "000001", baseCalculo: "110", aliquotasNominais: { ...AL, impostoSeletivo: { adValorem: "10" } }, impostoSeletivo: { cst: "000", cClassTrib: "000001", baseCalculo: "100" } } }));
  assert.equal(r.IS.base, "100"); assert.equal(r.IS.valorDevido, "10.00000000"); assert.equal(r.IS.aliquotaAdValoremPct, "10.000000");
  assert.equal(r.CBS.base, "120.00000000"); assert.equal(r.CBS.valorDevido, "10.56000000");
});
test("Regular: NCM com incidência de IS sem grupo de IS → erro claro", () => {
  const r = calc({ item: { ncm: "22021000", cst: "000", cClassTrib: "000001", baseCalculo: "100", aliquotasNominais: AL } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "IS_NAO_INFORMADO");
});
test("Regular: IS não é admitido em NFS-e", () => {
  const r = calc({ tipoDocumento: 91, item: { ncm: "22021000", cst: "000", cClassTrib: "000001", baseCalculo: "100", aliquotasNominais: { ...AL, impostoSeletivo: { adValorem: "10" } }, impostoSeletivo: { cst: "000", cClassTrib: "000001", baseCalculo: "100" } } });
  assert.equal(r.ok, false);
});
test("Regular: suspensão/desoneração (550001) exige a tributação regular", () => {
  const r = calc({ item: { ncm: NCM_CAMARAO, cst: "550", cClassTrib: "550001", baseCalculo: "1000", aliquotasNominais: AL } });
  assert.equal(r.erros[0].codigo, "TRIBUTACAO_REGULAR_OBRIGATORIA");
});
test("Regular: desoneração com tributação regular — devido 0 e tributação regular informada", () => {
  const rr = ok(calc({ item: { ncm: NCM_CAMARAO, cst: "550", cClassTrib: "550001", baseCalculo: "1000", aliquotasNominais: AL, tributacaoRegular: { cst: "200", cClassTrib: "200034" } } }));
  assert.equal(rr.CBS.valorDevido, "0"); assert.equal(rr.CBS.tributacaoRegular.valor, "35.20000000"); assert.equal(rr.totais.geral, "0");
});
test("Regular: diferimento 100% (515001) — devido zero e valor diferido informado", () => {
  const r = ok(calc({ item: { ncm: "31010000", cst: "515", cClassTrib: "515001", baseCalculo: "1000", aliquotasNominais: AL } }));
  assert.equal(r.CBS.diferimento.pct, "100.000000"); assert.equal(Number(r.CBS.valorDevido), 0);
});
test("Regular: componentes da base (vProd+vFrete−vDesc) em NF-e", () => {
  const r = ok(calc({ item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", componentes: { vProd: "1000", vFrete: "50", vDesc: "30" }, aliquotasNominais: AL } }));
  assert.equal(r.CBS.base, "1020.00000000");
});
test("Regular: base declarada diferente da calculada pelos componentes → erro", () => {
  const r = calc({ item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "999", componentes: { vProd: "1000" }, aliquotasNominais: AL } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "BASE_COMPONENTES_INCONSISTENTE");
});
test("Regular: vICMS só compõe a base até 2032 e vPIS só em 2026 (aviso)", () => {
  const r = C.calcular({ ...BASE, data: "2027-03-01", item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", componentes: { vProd: "1000", vPIS: "10" }, aliquotasNominais: AL } });
  assert.ok(r.ok); assert.ok(r.avisos.some((a) => a.includes("vPIS")));
});
test("Compra governamental — União: CBS recebe a soma de CBS+IBS", () => {
  const r = ok(calc({ tpEnteGov: 1, item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "1000", aliquotasNominais: AL } }));
  assert.equal(r.CBS.valorDevido, "265.00000000"); assert.equal(Number(r.IBSUF.valorDevido), 0);
});

// ================= SIMPLES NACIONAL (apenas via NFS-e / regApIBSCBSSN) =================
const NFSE = { vServ: "1000", vDescIncond: "0", documentos: [] };
const sn = (regime, regAp, extra = {}) => calc({ regime, regApIBSCBSSN: regAp, tipoDocumento: 91, nfse: { ...NFSE, ...(extra.nfse || {}) }, item: { nbs: "122011100", cst: "000", cClassTrib: "000001", aliquotasNominais: AL, ...(extra.item || {}) } });
test("SN ME/EPP sem regApIBSCBSSN → erro de dado obrigatório", () => {
  const r = C.calcular({ ...BASE, regime: "SN_ME_EPP", item: {} });
  assert.ok(r.erros.some((e) => e.campo === "regApIBSCBSSN"));
});
test("SN ME/EPP regAp 3 (ambos regulares): IBS e CBS apurados; baseRG e baseSN calculadas", () => {
  const r = ok(sn("SN_ME_EPP", "3"));
  assert.equal(r.baseNfse.baseRG, "1000.00"); assert.equal(r.baseNfse.baseSN, "1000.00");
  assert.equal(r.CBS.apurado, true); assert.equal(r.IBSUF.apurado, true); assert.equal(r.totais.CBS, "88.00000000");
});
test("SN ME/EPP regAp 1 (IBS+CBS pelo SN): motor não soma IBS/CBS aos totais", () => {
  const r = sn("SN_ME_EPP", "1"); const x = ok(r);
  assert.equal(x.CBS.apurado, false); assert.equal(x.totais.CBS, "0"); assert.equal(x.totais.IBS, "0");
  assert.ok(r.avisos.some((a) => a.includes("DAS")));
});
test("SN ME/EPP regAp 2 (CBS pelo SN + IBS regular): só IBS apurado", () => {
  const x = ok(sn("SN_ME_EPP", "2"));
  assert.equal(x.CBS.apurado, false); assert.equal(x.IBSUF.apurado, true); assert.equal(x.totais.IBS, "177.00000000"); assert.equal(x.totais.CBS, "0");
});
test("SN: ajuste tipo 9 (profissional parceiro) reduz baseSN só em salão parceiro e regAp ≠ 3", () => {
  const nfse = { situacao: "salaoParceiro", documentos: [{ tpAjusteBC: "9", vAjusteAplic: "200" }] };
  assert.equal(ok(sn("SN_ME_EPP", "1", { nfse })).baseNfse.baseSN, "800.00");
  assert.equal(ok(sn("SN_ME_EPP", "3", { nfse })).baseNfse.baseSN, "1000.00");
});
test("SN: ajuste 101 (subcontratação) reduz baseRG e baseSN; 199 sem descrição é erro", () => {
  const x = ok(sn("SN_ME_EPP", "3", { nfse: { documentos: [{ tpAjusteBC: "101", vAjusteAplic: "100" }] } }));
  assert.equal(x.baseNfse.baseRG, "900.00"); assert.equal(x.CBS.base, "900.00000000");
  const e = sn("SN_ME_EPP", "3", { nfse: { documentos: [{ tpAjusteBC: "199", vAjusteAplic: "100" }] } });
  assert.equal(e.ok, false);
});
test("SN: ajustes ≥ valor do serviço → E1534", () => {
  const e = sn("SN_ME_EPP", "3", { nfse: { documentos: [{ tpAjusteBC: "101", vAjusteAplic: "1000" }] } });
  assert.ok(e.erros[0].mensagem.includes("E1534"));
});
test("SN: ISSQN é deduzido da baseRG até 2032 e não em 2033", () => {
  const a = ok(sn("SN_ME_EPP", "3", { nfse: { vISSQN: "50" } })); assert.equal(a.baseNfse.baseRG, "950.00");
});
test("SN optante pendente: aviso de ressalva", () => {
  const r = sn("SN_PENDENTE", "3"); ok(r); assert.ok(r.avisos.some((a) => a.includes("pendente")));
});
test("SN: locação 99.03 é incompatível com ME/EPP", () => {
  const r = sn("SN_ME_EPP", "3", { nfse: { situacao: "locacao9903", locacao: { pCopropriedade: "100", vTotOper: "1000", vDescIncondTot: "0", somaAjustesLocImoveis: "0" } } });
  assert.equal(r.ok, false);
});

// ================= MEI =================
test("MEI: bases da NFS-e não se aplicam e IBS/CBS regulares não são apurados", () => {
  const r = calc({ regime: "MEI", tipoDocumento: 91, nfse: NFSE, item: { nbs: "122011100", cst: "000", cClassTrib: "000001", baseCalculo: "1000", aliquotasNominais: AL } });
  const x = ok(r); assert.equal(x.baseNfse.baseRG, null); assert.equal(x.CBS.apurado, false); assert.equal(x.totais.geral, "0");
});
test("MEI: documentos de ajuste não são permitidos (E0436)", () => {
  const r = calc({ regime: "MEI", tipoDocumento: 91, nfse: { ...NFSE, documentos: [{ tpAjusteBC: "101", vAjusteAplic: "10" }] }, item: { nbs: "122011100", cst: "000", cClassTrib: "000001", aliquotasNominais: AL } });
  assert.equal(r.ok, false);
});

// ================= VALIDAÇÃO =================
test("Validação: perfil vazio lista todos os campos obrigatórios", () => {
  const e = C.validar({ item: {} }).map((x) => x.campo);
  for (const c of ["regime", "data", "uf", "municipio", "ncm", "cst", "cClassTrib", "baseCalculo"]) assert.ok(e.includes(c), c);
});
test("Validação: município fora da UF", () => assert.ok(C.validar({ ...BASE, uf: "RJ", item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "1" } }).some((e) => e.campo === "municipio")));
test("Validação: NCM e NBS juntos", () => assert.ok(C.validar({ ...BASE, item: { ncm: NCM_CAMARAO, nbs: "122011100", cst: "000", cClassTrib: "000001", baseCalculo: "1" } }).some((e) => e.campo === "ncm")));
test("Validação: base negativa", () => assert.ok(C.validar({ ...BASE, item: { ncm: NCM_CAMARAO, cst: "000", cClassTrib: "000001", baseCalculo: "-5" } }).some((e) => e.campo === "baseCalculo")));
test("Validação: cClassTrib de outro CST", () => {
  const r = calc({ item: { ncm: NCM_CAMARAO, cst: "200", cClassTrib: "000001", baseCalculo: "1", aliquotasNominais: AL } });
  assert.equal(r.ok, false); assert.equal(r.erros[0].codigo, "CCLASSTRIB_NAO_VINCULADO_CST");
});

const test = require("node:test"), assert = require("node:assert/strict");
const RTC = require("./_carregar.js");
const { Decimal: D, Expressao: X, Arred } = RTC;

test("Decimal: soma exata (sem erro de ponto flutuante)", () => assert.equal(D.de("0.1").add(D.de("0.2")).toString(), "0.3"));
test("Decimal: HALF_EVEN arredonda 2,5 para 2 e 3,5 para 4", () => {
  assert.equal(D.de("2.5").setScale(0, "HALF_EVEN").toString(), "2");
  assert.equal(D.de("3.5").setScale(0, "HALF_EVEN").toString(), "4");
  assert.equal(D.de("2.5").setScale(0, "HALF_UP").toString(), "3");
});
test("Decimal: dividirPorCem usa 8 casas", () => assert.equal(Arred.dividirPorCem(D.de("8.8")).toString(), "0.08800000"));
test("Decimal: divisão com 34 dígitos (DECIMAL128)", () => assert.equal(D.de("1").divDecimal128(D.de("3")).toString(), "0." + "3".repeat(34)));
test("Decimal: vírgula brasileira", () => assert.equal(D.deTextoBR("1.234,56").toString(), "1234.56"));
test("Expressão: fórmula real baseCalculo*aliquotaEfetiva", () => {
  const r = X.avaliar("baseCalculo*aliquotaEfetiva", { baseCalculo: D.de("1000"), aliquotaEfetiva: D.de("0.088") });
  assert.equal(r.toString(), "88.00000000");
});
test("Expressão: precedência e parênteses", () => assert.equal(X.avaliar("a+b*(c-1)", { a: D.de("1"), b: D.de("2"), c: D.de("4") }).toString(), "7.00000000"));
test("Expressão: variável solta é devolvida sem arredondar", () => assert.equal(X.avaliar("x", { x: D.de("1.5") }).toString(), "1.5"));
test("Expressão: variável inexistente é erro", () => assert.throws(() => X.avaliar("a+z", { a: D.de("1") })));
test("Expressão: divisão por zero é erro", () => assert.throws(() => X.avaliar("a/b", { a: D.de("1"), b: D.ZERO })));
test("Expressão: caractere estranho é rejeitado (nunca executa código)", () => assert.throws(() => X.avaliar("a;b", { a: D.de("1"), b: D.de("1") })));
test("Expressão: todas as fórmulas da base da Receita são interpretáveis", () => {
  const C = RTC.Repo.carregar();
  const campos = Object.keys(C.trTr[0]).filter((k) => k.includes("EXPRESSAO"));
  let n = 0;
  for (const t of C.trTr) for (const c of campos) if (t[c]) { X.parse(t[c]); n++; }
  assert.ok(n >= 40, "esperava ao menos 40 fórmulas, vi " + n);
});

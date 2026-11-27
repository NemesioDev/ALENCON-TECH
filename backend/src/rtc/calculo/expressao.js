/*
 * Avaliador de expressões aritméticas — equivalente a AvaliadorExpressaoAritmetica.java (JEXL).
 *
 * As fórmulas de cálculo NÃO estão no código Java: ficam na tabela TRATAMENTO_TRIBUTARIO do banco
 * (ex.: "baseCalculo*aliquotaEfetiva"). Este avaliador executa essas mesmas fórmulas.
 *
 * Gramática suportada (é o que existe nas 43 fórmulas da Receita): números, variáveis,
 * + - * /, parênteses e sinal unário. Qualquer outra coisa gera erro (nunca "chuta").
 *
 * Comportamentos copiados do Java:
 *  - divisão com MathContext.DECIMAL128 (34 dígitos), erro em divisão por zero;
 *  - expressão que é só o nome de uma variável devolve o valor dela sem arredondar;
 *  - expressão que é só um número positivo é devolvida com escala 8 em HALF_UP;
 *  - demais resultados são arredondados para 8 casas em HALF_EVEN;
 *  - variável inexistente no contexto = erro (JEXL strict).
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});
  const { Decimal, Arred } = RTC;

  function tokenizar(src) {
    const toks = [];
    const re = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(.))/gy;
    let m;
    while (re.lastIndex < src.length && (m = re.exec(src)) !== null) {
      if (m[1] !== undefined) toks.push({ t: "num", v: m[1] });
      else if (m[2] !== undefined) toks.push({ t: "id", v: m[2] });
      else if (m[3] !== undefined && /[+\-*/()]/.test(m[3])) toks.push({ t: "op", v: m[3] });
      else if (m[3] !== undefined && !/\s/.test(m[3])) throw new Error(`Caractere não suportado na expressão: '${m[3]}' em "${src}"`);
    }
    return toks;
  }

  function parse(src) {
    const toks = tokenizar(src);
    let i = 0;
    const peek = () => toks[i];
    const eat = (v) => {
      const t = toks[i];
      if (!t || (v !== undefined && t.v !== v)) throw new Error(`Expressão inválida: "${src}"`);
      i++;
      return t;
    };
    function expr() {
      let n = termo();
      while (peek() && peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
        const op = eat().v;
        n = { k: "bin", op, a: n, b: termo() };
      }
      return n;
    }
    function termo() {
      let n = unario();
      while (peek() && peek().t === "op" && (peek().v === "*" || peek().v === "/")) {
        const op = eat().v;
        n = { k: "bin", op, a: n, b: unario() };
      }
      return n;
    }
    function unario() {
      if (peek() && peek().t === "op" && (peek().v === "-" || peek().v === "+")) {
        const op = eat().v;
        const x = unario();
        return op === "-" ? { k: "neg", a: x } : x;
      }
      return primario();
    }
    function primario() {
      const t = peek();
      if (!t) throw new Error(`Expressão incompleta: "${src}"`);
      if (t.t === "num") { eat(); return { k: "num", v: Decimal.de(t.v) }; }
      if (t.t === "id") { eat(); return { k: "var", nome: t.v }; }
      if (t.v === "(") { eat("("); const n = expr(); eat(")"); return n; }
      throw new Error(`Expressão inválida: "${src}"`);
    }
    const arvore = expr();
    if (i !== toks.length) throw new Error(`Expressão inválida (sobrou texto): "${src}"`);
    return arvore;
  }

  const cache = new Map();
  function arvoreDe(src) {
    if (!cache.has(src)) cache.set(src, parse(src));
    return cache.get(src);
  }

  function avaliarNo(n, vars) {
    switch (n.k) {
      case "num": return n.v;
      case "var":
        if (!vars.has(n.nome)) throw new Error(`Variável não definida na expressão: ${n.nome}`);
        return vars.get(n.nome);
      case "neg": return avaliarNo(n.a, vars).neg();
      case "bin": {
        const a = avaliarNo(n.a, vars), b = avaliarNo(n.b, vars);
        if (n.op === "+") return a.add(b).arredondarSignificativos(34);
        if (n.op === "-") return a.sub(b).arredondarSignificativos(34);
        if (n.op === "*") return a.mul(b).arredondarSignificativos(34);
        if (b.isZero()) throw new Error("Division by zero");
        return a.divDecimal128(b);
      }
      default: throw new Error("Nó desconhecido");
    }
  }

  /**
   * @param {string} expressao  fórmula do TRATAMENTO_TRIBUTARIO
   * @param {Object<string,Decimal|null>} variaveis  (null vira ZERO, como entry() no Java)
   */
  function avaliar(expressao, variaveis, escala = 8) {
    const txt = String(expressao).trim();
    const vars = new Map();
    for (const [k, v] of Object.entries(variaveis)) vars.set(k, v == null ? Decimal.ZERO : v);
    if (vars.has(txt)) return vars.get(txt);
    if (/^\d+(\.\d+)?$/.test(txt)) return Decimal.de(txt).setScale(escala, Decimal.HALF_UP);
    const r = avaliarNo(arvoreDe(txt), vars);
    return Arred.arredondarInterno(r);
  }

  /** true se a fórmula referencia a variável (regex \baliquota\b do Java). */
  function usaVariavel(expressao, nome) {
    return !!expressao && new RegExp("\\b" + nome + "\\b").test(expressao);
  }

  RTC.Expressao = { avaliar, parse, usaVariavel };
})(globalThis);

/*
 * Decimal — aritmética decimal exata (equivalente ao java.math.BigDecimal usado pela Receita).
 *
 * Por que existe: JavaScript usa ponto flutuante, que erra centavos. O código da Receita usa
 * BigDecimal com arredondamento HALF_EVEN e 8 casas internas (ArredondamentoUtils.java).
 * Esta classe reproduz esse comportamento com BigInt.
 *
 * Valor = unscaled / 10^scale. Imutável.
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});

  const HALF_EVEN = "HALF_EVEN";
  const HALF_UP = "HALF_UP";

  const pow10 = (n) => 10n ** BigInt(n);
  const abs = (x) => (x < 0n ? -x : x);
  const nDigitos = (x) => (x === 0n ? 1 : abs(x).toString().length);

  /** Divide dois BigInt arredondando como o Java (HALF_EVEN ou HALF_UP). */
  function divArredondada(num, den, modo) {
    if (den === 0n) throw new Error("Divisão por zero");
    const neg = num < 0n !== den < 0n;
    const n = abs(num), d = abs(den);
    let q = n / d;
    const r2 = (n % d) * 2n;
    if (r2 > d) q += 1n;
    else if (r2 === d) {
      if (modo === HALF_UP) q += 1n;
      else if (q % 2n === 1n) q += 1n; // HALF_EVEN: vai para o par
    }
    return neg ? -q : q;
  }

  class Decimal {
    constructor(unscaled, scale) {
      this.u = BigInt(unscaled);
      this.s = scale | 0;
    }

    /** Aceita string ("12.50"), número inteiro/decimal simples, BigInt ou Decimal. */
    static de(v) {
      if (v instanceof Decimal) return v;
      if (typeof v === "bigint") return new Decimal(v, 0);
      if (typeof v === "number") {
        if (!Number.isFinite(v)) throw new Error("Número inválido");
        v = String(v);
        if (/e/i.test(v)) v = Number(v).toFixed(20).replace(/0+$/, "");
      }
      if (typeof v !== "string") throw new Error("Valor decimal inválido: " + v);
      let t = v.trim();
      if (!/^[+-]?\d+(\.\d+)?$/.test(t)) throw new Error("Valor decimal inválido: '" + v + "'");
      let sinal = 1n;
      if (t[0] === "+") t = t.slice(1);
      else if (t[0] === "-") { sinal = -1n; t = t.slice(1); }
      const i = t.indexOf(".");
      if (i < 0) return new Decimal(sinal * BigInt(t), 0);
      const frac = t.slice(i + 1);
      return new Decimal(sinal * BigInt(t.slice(0, i) + frac), frac.length);
    }

    /** Aceita vírgula brasileira ("1.234,56" ou "12,5"). Retorna null se vazio. */
    static deTextoBR(txt) {
      if (txt === null || txt === undefined) return null;
      let t = String(txt).trim();
      if (t === "") return null;
      t = t.replace(/\s/g, "");
      if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
      return Decimal.de(t);
    }

    static get ZERO() { return new Decimal(0n, 0); }
    static get UM() { return new Decimal(1n, 0); }
    static get CEM() { return new Decimal(100n, 0); }

    // ---- alinhamento de escalas ----
    static _alinhar(a, b) {
      if (a.s === b.s) return [a.u, b.u, a.s];
      if (a.s > b.s) return [a.u, b.u * pow10(a.s - b.s), a.s];
      return [a.u * pow10(b.s - a.s), b.u, b.s];
    }

    add(o) { o = Decimal.de(o); const [x, y, s] = Decimal._alinhar(this, o); return new Decimal(x + y, s); }
    sub(o) { o = Decimal.de(o); const [x, y, s] = Decimal._alinhar(this, o); return new Decimal(x - y, s); }
    mul(o) { o = Decimal.de(o); return new Decimal(this.u * o.u, this.s + o.s); }
    neg() { return new Decimal(-this.u, this.s); }

    cmp(o) { o = Decimal.de(o); const [x, y] = Decimal._alinhar(this, o); return x < y ? -1 : x > y ? 1 : 0; }
    eq(o) { return this.cmp(o) === 0; }
    lt(o) { return this.cmp(o) < 0; }
    gt(o) { return this.cmp(o) > 0; }
    lte(o) { return this.cmp(o) <= 0; }
    gte(o) { return this.cmp(o) >= 0; }
    isZero() { return this.u === 0n; }
    isNeg() { return this.u < 0n; }
    sinal() { return this.u === 0n ? 0 : this.u < 0n ? -1 : 1; }

    /** BigDecimal.setScale(n, modo). */
    setScale(n, modo = HALF_EVEN) {
      if (n === this.s) return this;
      if (n > this.s) return new Decimal(this.u * pow10(n - this.s), n);
      return new Decimal(divArredondada(this.u, pow10(this.s - n), modo), n);
    }

    /** Arredonda para `prec` dígitos significativos (MathContext). */
    arredondarSignificativos(prec = 34, modo = HALF_EVEN) {
      const dig = nDigitos(this.u);
      if (dig <= prec) return this;
      const cortar = dig - prec;
      let nu = divArredondada(this.u, pow10(cortar), modo);
      let ns = this.s - cortar;
      if (nDigitos(nu) > prec) { nu = nu / 10n; ns -= 1; }
      return ns >= 0 ? new Decimal(nu, ns) : new Decimal(nu * pow10(-ns), 0);
    }

    /** a.divide(b, escala, modo) — usado em ArredondamentoUtils.dividir / dividirPorCem. */
    divEscala(o, escala = 8, modo = HALF_EVEN) {
      o = Decimal.de(o);
      if (o.isZero()) throw new Error("Divisão por zero");
      const num = this.u * pow10(o.s + escala);
      const den = o.u * pow10(this.s);
      return new Decimal(divArredondada(num, den, modo), escala);
    }

    /** a.divide(b, MathContext.DECIMAL128) — usado dentro das expressões (34 dígitos). */
    divDecimal128(o) {
      o = Decimal.de(o);
      if (o.isZero()) throw new Error("Divisão por zero");
      if (this.isZero()) return new Decimal(0n, 0);
      const magn = nDigitos(this.u) - this.s - (nDigitos(o.u) - o.s); // ~ dígitos inteiros do quociente
      for (let escala = 34 - magn + 1; escala >= -40; escala--) {
        const esc = Math.max(escala, 0);
        const r = this.divEscala(o, esc, HALF_EVEN);
        if (nDigitos(r.u) <= 34) {
          // remove zeros à direita preservando o valor (como o Java faz para o quociente exato)
          return r._semZerosAEsquerdaDeEscala();
        }
        if (escala <= 0) break;
      }
      return this.divEscala(o, 0, HALF_EVEN);
    }

    _semZerosAEsquerdaDeEscala() {
      let u = this.u, s = this.s;
      while (s > 0 && u % 10n === 0n) { u /= 10n; s -= 1; }
      return new Decimal(u, s);
    }

    /** movePointRight(n): multiplica por 10^n sem arredondar. */
    movePointRight(n) {
      return n >= 0 ? new Decimal(this.u, this.s - n).normalizar() : new Decimal(this.u, this.s - n);
    }
    normalizar() { return this.s >= 0 ? this : new Decimal(this.u * pow10(-this.s), 0); }

    /** Representação plana, com a escala atual (ex.: 12.50). */
    toString() {
      this._chk();
      const neg = this.u < 0n;
      let d = abs(this.u).toString();
      if (this.s > 0) {
        d = d.padStart(this.s + 1, "0");
        d = d.slice(0, d.length - this.s) + "." + d.slice(d.length - this.s);
      }
      return (neg ? "-" : "") + d;
    }
    _chk() { if (this.s < 0) throw new Error("escala negativa inesperada"); }

    /** Sem zeros à direita (mínimo de `minCasas` casas). */
    toStringLimpo(minCasas = 0) {
      let u = this.u, s = this.s;
      while (s > minCasas && u % 10n === 0n) { u /= 10n; s -= 1; }
      return new Decimal(u, s).setScale(Math.max(s, minCasas)).toString();
    }

    /** Número de ponto flutuante — SOMENTE para exibição/gráficos, nunca para calcular. */
    toNumber() { return Number(this.toString()); }

    toJSON() { return this.toString(); }
  }

  Decimal.HALF_EVEN = HALF_EVEN;
  Decimal.HALF_UP = HALF_UP;
  RTC.Decimal = Decimal;

  /* ---- ArredondamentoUtils.java (PRECISAO_INTERNA = 8, HALF_EVEN) ---- */
  const PRECISAO_INTERNA = 8;
  const D = Decimal;
  RTC.Arred = {
    PRECISAO_INTERNA,
    arredondarInterno: (v) => (v == null ? null : v.setScale(PRECISAO_INTERNA, HALF_EVEN)),
    dividirPorCem: (v) => (v == null ? null : v.divEscala(D.CEM, PRECISAO_INTERNA, HALF_EVEN)),
    dividir: (a, b) => (a == null || b == null ? null : a.divEscala(b, PRECISAO_INTERNA, HALF_EVEN)),
    multiplicar: (a, b) => (a == null || b == null ? null : a.mul(b).setScale(PRECISAO_INTERNA, HALF_EVEN)),
    subtrair: (a, b) => (a == null || b == null ? null : a.sub(b).setScale(PRECISAO_INTERNA, HALF_EVEN)),
    formatarMoeda: (v) => v.setScale(2, HALF_EVEN).toString(),
    /** formatarAliquota: até 4 casas, mínimo 2 (ArredondamentoUtils.formatarAliquota). */
    formatarAliquota: (v) => v.setScale(4, HALF_EVEN).toStringLimpo(2),
    formatarQuantidade: (v) => {
      const l = v.toStringLimpo(0);
      return l.includes(".") ? v.setScale(4, HALF_EVEN).toString() : l;
    },
  };
})(globalThis);

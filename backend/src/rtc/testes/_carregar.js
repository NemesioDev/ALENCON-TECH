// Carrega os scripts da camada de cálculo (mesmos arquivos que a tela usa) no Node.
const fs = require("fs"), vm = require("vm"), path = require("path");
const raiz = path.join(__dirname, "..");
if (!globalThis.RTC || !globalThis.RTC.Calculadora) {
  for (const f of ["dados/rtc-dados.js", "calculo/decimal.js", "calculo/expressao.js", "calculo/repositorio.js",
    "calculo/base_calculo.js", "calculo/base_nfse.js", "calculo/motor.js", "calculo/calculadora.js"])
    vm.runInThisContext(fs.readFileSync(path.join(raiz, f), "utf8"), { filename: f });
}
module.exports = globalThis.RTC;

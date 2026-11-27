import fs from 'fs';
import path from 'path';
import vm from 'vm';

const RTC_FILES = [
  'dados/rtc-dados.js',
  'calculo/decimal.js',
  'calculo/expressao.js',
  'calculo/repositorio.js',
  'calculo/base_calculo.js',
  'calculo/base_nfse.js',
  'calculo/motor.js',
  'calculo/calculadora.js',
];

function resolveRtcDir(): string {
  const candidates = [
    __dirname,
    path.resolve(__dirname, '../../src/rtc'),
    path.resolve(process.cwd(), 'src/rtc'),
    path.resolve(process.cwd(), 'backend/src/rtc'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'dados/rtc-dados.js'))) {
      return dir;
    }
  }
  return __dirname;
}

export function getRtcEngine(): any {
  const g = globalThis as any;
  if (!g.RTC || !g.RTC.Calculadora) {
    const baseDir = resolveRtcDir();
    for (const rel of RTC_FILES) {
      const fullPath = path.join(baseDir, rel);
      const code = fs.readFileSync(fullPath, 'utf8');
      vm.runInThisContext(code, { filename: rel });
    }
  }
  return g.RTC;
}

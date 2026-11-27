#!/usr/bin/env python3
"""
Gera dados/rtc-dados.js a partir dos scripts Flyway (SQL) do repositório oficial da
Receita Federal (calculadora-rtc-regime-regular).

Uso:   python3 ferramentas/gerar_dados.py <pasta-do-repositorio-da-receita> [saida.js]

O que faz (espelhando o Flyway do projeto original):
  1. beforeMigrate.sql  ->  B0001 (baseline)  ->  V0002..Vnnnn (em ordem numérica)  ->  afterMigrate.sql
  2. Despeja as tabelas de regras em JSON (dentro de um .js) para a calculadora rodar sem servidor.

Só usa a biblioteca padrão do Python (sqlite3). Não precisa de internet.
Só é necessário rodar de novo quando a Receita publicar novas migrações.
"""
import glob, json, os, re, sqlite3, sys, tempfile

TABELAS = [
    "UF", "MUNICIPIO", "TRIBUTO", "ALIQUOTA_REFERENCIA", "ALIQUOTA_PADRAO", "REDUTOR_COMPRA_GOVERNAMENTAL",
    "TRANSFERENCIA_CBS_ENTE_GOV", "SITUACAO_TRIBUTARIA", "TRIBUTO_SITUACAO_TRIBUTARIA",
    "CLASSIFICACAO_TRIBUTARIA", "TRATAMENTO_CLASSIFICACAO", "TRATAMENTO_TRIBUTARIO", "PERCENTUAL_REDUCAO",
    "ALIQUOTA_AD_VALOREM", "ALIQUOTA_AD_VALOREM_PRODUTO", "ALIQUOTA_AD_VALOREM_SERVICO",
    "ALIQUOTA_AD_REM", "ALIQUOTA_AD_REM_PRODUTO", "ALIQUOTA_AD_REM_SERVICO", "UNIDADE_MEDIDA",
    "EXCECAO_AD_VALOREM_PRODUTO", "EXCECAO_AD_VALOREM_SERVICO", "EXCECAO_AD_REM_PRODUTO", "EXCECAO_AD_REM_SERVICO",
    "NCM", "NBS", "NCM_APLICAVEL", "EXCECAO_NCM_APLICAVEL", "NBS_APLICAVEL", "EXCECAO_NBS_APLICAVEL",
    "TIPO_DFE", "TIPO_DFE_CLASSIFICACAO", "GRUPO_DFE", "TOMADOR_ESPECIFICO",
    "REGIME_APURACAO_SIMPLES_NACIONAL", "VERSAO_BASE_DADO",
]

def executar(con, caminho, transacao=False):
    sql = open(caminho, encoding="utf-8").read()
    # O Flyway executa fora de transação os scripts que mexem em PRAGMA foreign_keys.
    if transacao and re.search(r"PRAGMA\s+foreign_keys", sql, re.I):
        transacao = False
    try:
        con.executescript(("BEGIN;\n" + sql + "\nCOMMIT;") if transacao else sql)
    except Exception as e:
        print("ERRO em", os.path.basename(caminho), "->", e)
        raise

def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(1)
    base = sys.argv[1]
    saida = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "dados", "rtc-dados.js")
    sqld = os.path.join(base, "flyway", "sql")
    tmp = tempfile.mkdtemp()
    con = sqlite3.connect(os.path.join(tmp, "rtc.db"))
    con.isolation_level = None
    executar(con, os.path.join(sqld, "criacao", "beforeMigrate.sql"))
    executar(con, os.path.join(sqld, "criacao", "B0001__sistema_tributario_completo.sql"))
    vs = sorted(glob.glob(os.path.join(sqld, "manutencao", "V*.sql")), key=lambda p: int(re.search(r"V(\d+)__", p).group(1)))
    for v in vs:
        executar(con, v, transacao=True)
    executar(con, os.path.join(sqld, "criacao", "afterMigrate.sql"))
    dados = {}
    for t in TABELAS:
        cur = con.execute(f'SELECT * FROM "{t}"')
        cols = [d[0] for d in cur.description]
        dados[t] = {"cols": cols, "rows": [list(r) for r in cur.fetchall()]}
    ver = con.execute("SELECT VRBD_VERSAO_BASE_DADO, VRBD_DESCRICAO FROM VERSAO_BASE_DADO ORDER BY VRBD_ID DESC LIMIT 1").fetchone()
    meta = {"ultimaMigracao": ver[0] if ver else None, "descricao": ver[1] if ver else None, "migracoesAplicadas": len(vs) + 1}
    with open(saida, "w", encoding="utf-8") as f:
        f.write("/* GERADO por ferramentas/gerar_dados.py a partir dos scripts Flyway da Receita Federal. Não edite à mão. */\n")
        f.write("(function(g){g.RTC=g.RTC||{};g.RTC.DADOS_BRUTOS=")
        json.dump({"meta": meta, "tabelas": dados}, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";})(globalThis);\n")
    print("OK ->", os.path.abspath(saida), f"({os.path.getsize(saida)/1e6:.2f} MB)", meta)

if __name__ == "__main__":
    main()

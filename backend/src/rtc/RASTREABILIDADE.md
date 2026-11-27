# Rastreabilidade: o que veio da Receita × o que foi interpretado

Referência: repositório *calculadora-rtc-regime-regular* (Receita Federal), base de dados na migração **V0059**.

## 1. Extraído diretamente do código/dados da Receita (porta fiel)
| Item | Origem na Receita | Onde está aqui |
|---|---|---|
| **Fórmulas** de base, alíquota, alíquota efetiva, tributo calculado/devido, diferimento | Tabela `TRATAMENTO_TRIBUTARIO` (migrações Flyway); o Java só as executa (JEXL) | `dados/rtc-dados.js` + `expressao.js` |
| Aritmética: BigDecimal, 8 casas internas HALF_EVEN, divisão DECIMAL128, regras de arredondamento | `ArredondamentoUtils`, `AvaliadorExpressaoAritmetica` | `decimal.js`, `expressao.js` |
| Vigência (`início <= data AND (fim IS NULL OR fim >= data)`) | Repositórios | `repositorio.js` |
| Orquestração IS → CBS/IBS-UF/IBS-Mun, grupos de redução, diferimento, tributação regular (desoneração) | `CalculoTributoService`, `CalculoCbsIbsService`, `CalculoImpostoSeletivoService` | `motor.js` |
| Escolha do tipo de alíquota (Padrão, Uniforme, Fixa, Sem alíquota, caso especial 510001) | `CalculoCbsIbsService` | `motor.js` |
| Alíquotas de **2026** (CBS 0,9%, IBS-UF 0,1%, IBS-Mun 0) e proibição de alíquotas nominais antes de 2027 | `ALIQUOTA_REFERENCIA`, `ProcessamentoItemService.validarAliquotasNominais` | `motor.js` |
| Percentuais de redução por cClassTrib | `PERCENTUAL_REDUCAO` | dados |
| Compra governamental: redutor, transferência de CBS, redistribuição por ente | `TributacaoCompraGovernamentalDomain`, `CalculoTributoService.getGIBSCBS` | `motor.js` |
| Validações do item (CST/cClassTrib, vínculo com tipo de DF-e, NCM/NBS no anexo, tributação regular obrigatória, base do IS) | `ProcessamentoItemService` | `motor.js` |
| Base por componentes (vProd, vFrete, vSeg, vOutro, vII, vIS, vDesc, vPIS, vCOFINS, vICMS…) e vigências/natureza/modelo | `ElementoBaseCalculo`, `BaseCalculoUnificadaService` | `base_calculo.js` |
| Base da NFS-e (RG e SN), ajustes 101–105/199/9, locação 99.03, MEI, optante pendente, regApIBSCBSSN, erros E1534/E0436 | `BaseCalculoUnificadaNfseService` e enums | `base_nfse.js` |
| Tabelas: UF, município, NCM, NBS, CST, cClassTrib, tipos de DF-e etc. | Migrações Flyway, reconstruídas por `ferramentas/gerar_dados.py` | `dados/rtc-dados.js` |

## 2. Inferido por mim (confira)
1. **Mapeamento regime → tributos apurados** (`calculadora.js`, `REGIMES` e `APURA_POR_REGAP`). A Receita só implementa o *regime regular*; **não há regra nem alíquota diferente para Lucro Real × Lucro Presumido**. O Simples Nacional só aparece na base da NFS-e. Daí:
   - Regular / Lucro Real / Lucro Presumido / Simples não optante → IBS, CBS e IS pelo cálculo regular.
   - Simples ME/EPP, regApIBSCBSSN 1 → IBS e CBS “pelo SN” (não somados nos totais); 2 → só IBS regular; 3 → ambos regulares.
   - MEI → IBS/CBS regulares não somados.
   Esses valores “fora da apuração” aparecem na tela só como referência, com aviso.
2. **IS dentro do Simples**: o IS é calculado em todos os regimes (a Receita não o exclui). Confirmar com a legislação.
3. **Total geral** = soma simples de IBS + CBS + IS apurados. O código da Receita não define total.
4. **Crítica de NCM/NBS × cClassTrib** (`validarNomenclatura`): não localizei no código a `NomenclaturaService`; implementei versão simplificada (NF-e/NFC-e só NCM, NFS-e só NBS; exige código completo quando há anexo; confere o anexo).
5. **BC do item quando há IS e componentes**: o Java valida a base do IS e não preenche a BC do item; aqui, se ela estiver em branco, uso a base RG dos componentes.
6. **Exceções de alíquota ad rem de IS por NCM** (`EXCECAO_AD_REM_PRODUTO`): a tabela está vazia na base; a regra por prefixo de NCM não foi replicada (só vigência). Coluna `EARP_AARP_ID` confirmada na entidade Java.
7. **Valores de exemplo** nos testes (CBS 8,8%, IBS-UF 17,7%, IS 10%) são **fictícios**, só para exercitar o cálculo. Não são alíquotas oficiais.
8. Interface, formatação, mensagens em português e listas filtradas por data/documento.

## 3. Dúvidas e limitações (sinalizadas, não presumidas)
- **Alíquotas padrão de IBS/CBS por UF/município (2027+) não existem na base** (`ALIQUOTA_PADRAO` vazia): é obrigatório informá-las. Sem elas o sistema recusa o cálculo.
- **Alíquotas do Imposto Seletivo são nulas na base**: também precisam ser informadas; o sistema indica quando o NCM tem incidência.
- **Tratamentos com ajuste/monofasia** (combustíveis etc., 17 tratamentos) **não são implementados nem na Receita** (`ErroFaltaImplementacaoException`); aqui também geram erro explícito.
- **Possível defeito do original (reproduzido)**: no diferimento o valor diferido é subtraído duas vezes ao obter o devido. Hoje todos os diferimentos são 100%, então o resultado é zero e não há efeito prático; se surgir diferimento parcial, o resultado divergirá do esperado legalmente. Se a Receita corrigir, atualizar `motor.js`.
- Vigência e legislação mudam; a versão da base usada aparece no topo da tela (V0059).
- Não é parecer jurídico/contábil: confira os resultados antes de usar com clientes.

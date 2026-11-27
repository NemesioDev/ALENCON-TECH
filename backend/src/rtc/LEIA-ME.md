# Calculadora IBS · CBS · Imposto Seletivo (Reforma Tributária)

Sistema local, com tela, que calcula **IBS (UF e município), CBS e Imposto Seletivo** seguindo a lógica e os dados do projeto
*calculadora-rtc-regime-regular* da Receita Federal.

## Como usar (sem instalar nada)
1. Descompacte a pasta.
2. Dê **dois cliques em `index.html`** (abre no Chrome, Edge ou Firefox).
3. Preencha as seções 1 a 4 (ou clique em **Carregar exemplo**) e clique em **Calcular**.

Nada é enviado para a internet: tudo roda no seu navegador.

## O que preencher
| Seção | O que informar |
|---|---|
| 1. Contribuinte e operação | Regime, documento fiscal, data do fato gerador, UF/município, compra governamental |
| 2. Bem ou serviço | NCM (mercadoria) ou NBS (serviço), CST, cClassTrib, valor da operação |
| 3. Alíquotas nominais | **Obrigatório a partir de 2027.** A base da Receita não traz as alíquotas padrão de IBS/CBS: você informa as que valem. Em 2026 o sistema usa as alíquotas de teste da própria Receita |
| 4. Imposto Seletivo | Marque quando o NCM tiver incidência (a tela avisa). A base da Receita não traz a alíquota do IS: informe-a |
| 5/6. Opcionais | Componentes da base (NF-e/NFC-e) e base de cálculo da NFS-e com Simples Nacional |

Se faltar dado ou houver inconsistência, a tela mostra a mensagem em vermelho e marca o campo.
Cada tributo tem uma **Memória de cálculo** com a fórmula da Receita usada e o resultado de cada etapa.

## Testes (opcional, exige Node.js 20 ou mais novo)
```
node --test testes/*.test.js
```
São 48 testes: aritmética decimal, fórmulas, regime regular (2026/2027, redução, IS, desoneração, diferimento,
compra governamental, componentes), Simples Nacional (regimes de apuração 1, 2 e 3, ajustes de NFS-e, pendente), MEI e validações.

## Atualizar as regras/dados da Receita (opcional, exige Python 3)
Quando a Receita publicar novas migrações no repositório:
```
python3 -I ferramentas/gerar_dados.py <pasta-do-repositorio-da-receita> dados/rtc-dados.js
```
O script executa as migrações SQL do projeto e regrava `dados/rtc-dados.js`. A tela não muda.
As fórmulas de cálculo ficam nesses dados (tabela de tratamentos tributários), como no projeto original.

## Organização
```
index.html            tela
src/ui/               somente interface (app.js, estilo.css)
src/calculo/          cálculo, sem nenhuma dependência da tela
  decimal.js          aritmética decimal exata (equivale ao BigDecimal)
  expressao.js        avaliador das fórmulas da Receita
  repositorio.js      consultas aos dados (vigência, NCM/NBS, CST, cClassTrib, alíquotas)
  motor.js            CBS/IBS/IS, compra governamental, validações do item
  base_calculo.js     base por componentes (vProd, vFrete…)
  base_nfse.js        base da NFS-e e Simples Nacional
  calculadora.js      fachada: perfil do cliente → resultado (regimes)
dados/rtc-dados.js    dados da Receita (gerado)
testes/               testes automáticos
RASTREABILIDADE.md    o que veio da Receita × o que foi interpretado
```

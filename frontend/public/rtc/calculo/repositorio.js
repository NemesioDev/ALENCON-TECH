/*
 * Repositório de regras em memória — equivale aos *Repository.java (consultas JPA/SQL) da Receita.
 * Lê RTC.DADOS_BRUTOS (gerado do SQL oficial) e responde as mesmas consultas, com as mesmas
 * regras de vigência: ini <= data AND (fim IS NULL OR fim >= data). Datas são strings "AAAA-MM-DD".
 *
 * Para atualizar as regras NÃO é preciso mexer neste arquivo: basta regerar dados/rtc-dados.js.
 */
(function (g) {
  const RTC = (g.RTC = g.RTC || {});
  const { Decimal } = RTC;

  const TRIBUTO = { IS: 1, CBS: 2, IBS_ESTADUAL: 3, IBS_MUNICIPAL: 4 };

  function tabela(nome) {
    const t = RTC.DADOS_BRUTOS.tabelas[nome];
    if (!t) throw new Error("Tabela ausente nos dados: " + nome);
    return t.rows.map((r) => {
      const o = {};
      t.cols.forEach((c, i) => (o[c] = r[i]));
      return o;
    });
  }

  const vig = (ini, fim, data) => ini <= data && (fim == null || fim >= data);
  const dec = (v) => (v == null ? null : Decimal.de(v));
  const prefixo = (cd, completo) => completo.startsWith(cd); // SUBSTRING(:x,1,LENGTH(a)) = a

  let C = null; // cache
  function carregar() {
    if (C) return C;
    const T = (n) => tabela(n);
    C = {
      meta: RTC.DADOS_BRUTOS.meta,
      uf: T("UF"),
      municipio: T("MUNICIPIO"),
      tributo: T("TRIBUTO"),
      aliqRef: T("ALIQUOTA_REFERENCIA"),
      aliqPadrao: T("ALIQUOTA_PADRAO"),
      redutorCG: T("REDUTOR_COMPRA_GOVERNAMENTAL"),
      transfCBS: T("TRANSFERENCIA_CBS_ENTE_GOV"),
      cst: T("SITUACAO_TRIBUTARIA"),
      tribCst: T("TRIBUTO_SITUACAO_TRIBUTARIA"),
      cclass: T("CLASSIFICACAO_TRIBUTARIA"),
      trCl: T("TRATAMENTO_CLASSIFICACAO"),
      trTr: T("TRATAMENTO_TRIBUTARIO"),
      pRed: T("PERCENTUAL_REDUCAO"),
      aadv: T("ALIQUOTA_AD_VALOREM"),
      aadvProd: T("ALIQUOTA_AD_VALOREM_PRODUTO"),
      aadvServ: T("ALIQUOTA_AD_VALOREM_SERVICO"),
      aare: T("ALIQUOTA_AD_REM"),
      aareProd: T("ALIQUOTA_AD_REM_PRODUTO"),
      unidades: T("UNIDADE_MEDIDA"),
      exAadvProd: T("EXCECAO_AD_VALOREM_PRODUTO"),
      exAadvServ: T("EXCECAO_AD_VALOREM_SERVICO"),
      exAareProd: T("EXCECAO_AD_REM_PRODUTO"),
      ncm: T("NCM"),
      nbs: T("NBS"),
      ncmApl: T("NCM_APLICAVEL"),
      exNcmApl: T("EXCECAO_NCM_APLICAVEL"),
      nbsApl: T("NBS_APLICAVEL"),
      exNbsApl: T("EXCECAO_NBS_APLICAVEL"),
      tipoDfe: T("TIPO_DFE"),
      tipoDfeCl: T("TIPO_DFE_CLASSIFICACAO"),
      tomadores: T("TOMADOR_ESPECIFICO"),
      regimeSN: T("REGIME_APURACAO_SIMPLES_NACIONAL"),
    };
    C.cstPorId = new Map(C.cst.map((r) => [r.SITR_ID, r]));
    C.trTrPorId = new Map(C.trTr.map((r) => [r.TRTR_ID, r]));
    C.cclassPorId = new Map(C.cclass.map((r) => [r.CLTR_ID, r]));
    C.ncmPorCd = new Map(C.ncm.map((r) => [r.NCM_CD, r]));
    C.nbsPorCd = new Map(C.nbs.map((r) => [r.NBS_CD, r]));
    C.ufPorSigla = new Map(C.uf.map((r) => [r.UF_SIGLA, r]));
    return C;
  }

  const R = {
    TRIBUTO,
    carregar,
    meta: () => carregar().meta,

    // ---------- localização ----------
    listarUfs: () => carregar().uf.map((u) => ({ codigo: u.UF_CD, sigla: u.UF_SIGLA, nome: u.UF_NOME })),
    codigoUf: (sigla) => (carregar().ufPorSigla.get(sigla) || {}).UF_CD,
    ufExiste: (sigla) => carregar().ufPorSigla.has(sigla),
    municipiosDaUf(sigla) {
      const u = carregar().ufPorSigla.get(sigla);
      return u ? carregar().municipio.filter((m) => m.MUNI_UF_CD === u.UF_CD).map((m) => ({ codigo: m.MUNI_CD, nome: m.MUNI_NOME })) : [];
    },
    municipio: (cd) => carregar().municipio.find((m) => m.MUNI_CD === cd) || null,
    ufDoMunicipio(cd) {
      const m = R.municipio(cd);
      if (!m) return null;
      const u = carregar().uf.find((x) => x.UF_CD === m.MUNI_UF_CD);
      return u ? u.UF_SIGLA : null;
    },

    // ---------- NCM / NBS ----------
    existeNcm: (cd, data) => {
      const n = carregar().ncmPorCd.get(cd);
      return !!n && vig(n.NCM_INICIO_VIGENCIA, n.NCM_FIM_VIGENCIA, data);
    },
    existeNbs: (cd, data) => {
      const n = carregar().nbsPorCd.get(cd);
      return !!n && vig(n.NBS_INICIO_VIGENCIA, n.NBS_FIM_VIGENCIA, data);
    },
    buscarNcm(texto, data, limite = 30) {
      const t = String(texto || "").trim().toLowerCase();
      if (t.length < 2) return [];
      return carregar().ncm
        .filter((n) => n.NCM_CD.length === 8 && vig(n.NCM_INICIO_VIGENCIA, n.NCM_FIM_VIGENCIA, data) &&
          (n.NCM_CD.startsWith(t.replace(/\D/g, "") || "\u0000") || n.NCM_DESCRICAO.toLowerCase().includes(t)))
        .slice(0, limite).map((n) => ({ codigo: n.NCM_CD, descricao: n.NCM_DESCRICAO }));
    },
    buscarNbs(texto, data, limite = 30) {
      const t = String(texto || "").trim().toLowerCase();
      if (t.length < 2) return [];
      return carregar().nbs
        .filter((n) => n.NBS_CD.length === 9 && vig(n.NBS_INICIO_VIGENCIA, n.NBS_FIM_VIGENCIA, data) &&
          (n.NBS_CD.startsWith(t.replace(/\D/g, "") || "\u0000") || n.NBS_DESCRICAO.toLowerCase().includes(t)))
        .slice(0, limite).map((n) => ({ codigo: n.NBS_CD, descricao: n.NBS_DESCRICAO }));
    },

    // ---------- CST / cClassTrib ----------
    /** SituacaoTributariaRepository.existeCst */
    existeCst(cst, idTributo, data) {
      const c = carregar();
      return c.tribCst.some((t) => {
        const s = c.cstPorId.get(t.TRST_SITR_ID);
        return t.TRST_TBTO_ID === idTributo && s && s.SITR_CD === cst &&
          vig(t.TRST_INICIO_VIGENCIA, t.TRST_FIM_VIGENCIA, data) && vig(s.SITR_INICIO_VIGENCIA, s.SITR_FIM_VIGENCIA, data);
      });
    },
    /** SituacaoTributariaRepository.consultarSituacaoTributariaPorCodigo */
    situacaoPorCodigo(cst, idTributo, data) {
      const c = carregar();
      const tb = c.tributo.find((t) => t.TBTO_ID === idTributo);
      if (!tb || !vig(tb.TBTO_INICIO_VIGENCIA, tb.TBTO_FIM_VIGENCIA, data)) return null;
      for (const t of c.tribCst) {
        const s = c.cstPorId.get(t.TRST_SITR_ID);
        if (t.TRST_TBTO_ID === idTributo && s && s.SITR_CD === cst &&
          vig(t.TRST_INICIO_VIGENCIA, t.TRST_FIM_VIGENCIA, data) && vig(s.SITR_INICIO_VIGENCIA, s.SITR_FIM_VIGENCIA, data)) return s;
      }
      return null;
    },
    /** CSTs disponíveis para um tributo na data (para a tela). */
    listarCst(idTributo, data) {
      const c = carregar();
      const vistos = new Set(), out = [];
      for (const t of c.tribCst) {
        const s = c.cstPorId.get(t.TRST_SITR_ID);
        if (t.TRST_TBTO_ID === idTributo && s && vig(t.TRST_INICIO_VIGENCIA, t.TRST_FIM_VIGENCIA, data) && vig(s.SITR_INICIO_VIGENCIA, s.SITR_FIM_VIGENCIA, data) && !vistos.has(s.SITR_ID)) {
          vistos.add(s.SITR_ID);
          out.push({ codigo: s.SITR_CD, descricao: s.SITR_DESCRICAO });
        }
      }
      return out.sort((a, b) => a.codigo.localeCompare(b.codigo));
    },
    /** ClassificacaoTributariaRepository.buscarClassificacaoTributaria */
    buscarClassificacao(codigo, idTributo, data) {
      const c = carregar();
      for (const ct of c.cclass) {
        if (ct.CLTR_CD !== codigo || !vig(ct.CLTR_INICIO_VIGENCIA, ct.CLTR_FIM_VIGENCIA, data)) continue;
        const s = c.cstPorId.get(ct.CLTR_SITR_ID);
        if (!s || !vig(s.SITR_INICIO_VIGENCIA, s.SITR_FIM_VIGENCIA, data)) continue;
        const tb = c.tributo.find((t) => t.TBTO_ID === idTributo);
        if (!tb || !vig(tb.TBTO_INICIO_VIGENCIA, tb.TBTO_FIM_VIGENCIA, data)) continue;
        const ok = c.tribCst.some((t) => t.TRST_SITR_ID === s.SITR_ID && t.TRST_TBTO_ID === idTributo && vig(t.TRST_INICIO_VIGENCIA, t.TRST_FIM_VIGENCIA, data));
        if (ok) return { id: ct.CLTR_ID, codigo: ct.CLTR_CD, nomenclatura: ct.CLTR_NOMENCLATURA, cst: s.SITR_CD, descricao: ct.CLTR_DESCRICAO };
      }
      return null;
    },
    /** Lista de cClassTrib vigentes para um tributo (CBS/IBS = 2, IS = 1), opcionalmente de um CST. */
    listarClassificacoes(idTributo, data, cst) {
      const c = carregar();
      const out = [];
      for (const ct of c.cclass) {
        if (!vig(ct.CLTR_INICIO_VIGENCIA, ct.CLTR_FIM_VIGENCIA, data)) continue;
        const k = R.buscarClassificacao(ct.CLTR_CD, idTributo, data);
        if (!k || k.id !== ct.CLTR_ID) continue;
        if (cst && k.cst !== cst) continue;
        if (!R.temTratamento(ct.CLTR_ID, data)) continue;
        out.push({ codigo: ct.CLTR_CD, cst: k.cst, descricao: ct.CLTR_DESCRICAO, tipoAliquota: ct.CLTR_TIPO_ALIQUOTA, id: ct.CLTR_ID });
      }
      return out.sort((a, b) => a.codigo.localeCompare(b.codigo));
    },
    classificacaoCalculo(id) {
      const ct = carregar().cclassPorId.get(id);
      const s = carregar().cstPorId.get(ct.CLTR_SITR_ID);
      return {
        id: ct.CLTR_ID, codigo: ct.CLTR_CD, tipoAliquota: ct.CLTR_TIPO_ALIQUOTA,
        inGrupoMonofasiaPadrao: !!ct.CLTR_IND_GMONOPADRAO, inGrupoMonofasiaReten: !!ct.CLTR_IND_GMONORETEN,
        inGrupoMonofasiaRet: !!ct.CLTR_IND_GMONORET, inGrupoMonofasiaDiferimento: !!ct.CLTR_IND_GMONODIF,
        inGrupoReducao: !!s.SITR_IND_GRED,
      };
    },
    temTratamento: (idCl, data) => carregar().trCl.some((t) => t.TRCL_CLTR_ID === idCl && vig(t.TRCL_INICIO_VIGENCIA, t.TRCL_FIM_VIGENCIA, data)),
    /** TratamentoClassificacaoRepository.buscarTratamentoClassificacao */
    buscarTratamentoClassificacao(idCl, data) {
      const t = carregar().trCl.find((x) => x.TRCL_CLTR_ID === idCl && vig(x.TRCL_INICIO_VIGENCIA, x.TRCL_FIM_VIGENCIA, data));
      if (!t) return null;
      const tr = carregar().trTrPorId.get(t.TRCL_TRTR_ID);
      return {
        idTratamentoTributario: tr.TRTR_ID, idClassificacaoTributaria: idCl,
        inIncompativelComSuspensao: !!tr.TRTR_IN_INCOMPATIVEL_COM_SUSPENSAO, inExigeGrupoDesoneracao: !!tr.TRTR_IN_EXIGE_GRUPO_DESONERACAO,
      };
    },
    tratamentoTributario(id) {
      const t = carregar().trTrPorId.get(id);
      return {
        id: t.TRTR_ID, descricao: t.TRTR_DESCRICAO,
        expressaoAliquota: t.TRTR_EXPRESSAO_ALIQUOTA, expressaoAliquotaEfetiva: t.TRTR_EXPRESSAO_ALIQUOTA_EFETIVA,
        expressaoBaseCalculo: t.TRTR_EXPRESSAO_BASE_CALCULO, expressaoTributoCalculado: t.TRTR_EXPRESSAO_TRIBUTO_CALCULADO,
        expressaoTributoDevido: t.TRTR_EXPRESSAO_TRIBUTO_DEVIDO, expressaoPercentualDiferimento: t.TRTR_EXPRESSAO_PERCENTUAL_DIFERIMENTO,
        expressaoValorDiferimento: t.TRTR_EXPRESSAO_VALOR_DIFERIMENTO,
        inIncompativelComSuspensao: !!t.TRTR_IN_INCOMPATIVEL_COM_SUSPENSAO, inExigeGrupoDesoneracao: !!t.TRTR_IN_EXIGE_GRUPO_DESONERACAO,
        inPossuiPercentualReducao: !!t.TRTR_IN_POSSUI_PERCENTUAL_REDUCAO, inPossuiAjuste: !!t.TRTR_IN_POSSUI_AJUSTE,
        inPossuiRedutor: !!t.TRTR_IN_POSSUI_REDUTOR, inPossuiMonofasia: !!t.TRTR_IN_POSSUI_MONOFASIA,
      };
    },
    percentualReducao(idCl, idTributo, data) {
      const r = carregar().pRed.find((p) => p.PERE_CLTR_ID === idCl && p.PERE_TBTO_ID === idTributo && vig(p.PERE_INICIO_VIGENCIA, p.PERE_FIM_VIGENCIA, data));
      return r ? dec(r.PERE_VALOR) : null;
    },

    // ---------- alíquotas ----------
    aliquotaReferencia(idTributo, data) {
      const r = carregar().aliqRef.find((a) => a.ALRE_TBTO_ID === idTributo && vig(a.ALRE_INICIO_VIGENCIA, a.ALRE_FIM_VIGENCIA, data));
      return r ? dec(r.ALRE_VALOR) : null;
    },
    /** AliquotaPadraoRepository.buscarAliquota + AliquotaResultadoDTO.valorAplicavel() */
    aliquotaPadrao(idTributo, codUf, codMun, data) {
      const c = carregar();
      const ref = c.aliqRef.find((a) => a.ALRE_TBTO_ID === idTributo && vig(a.ALRE_INICIO_VIGENCIA, a.ALRE_FIM_VIGENCIA, data));
      if (!ref) return { achouReferencia: false };
      const pad = c.aliqPadrao.find((p) => p.ALPA_ALRE_ID === ref.ALRE_ID &&
        ((codMun == null && p.ALPA_MUNI_CD == null) || (codMun != null && p.ALPA_MUNI_CD === codMun)) &&
        ((codUf == null && p.ALPA_UF_CD == null) || (codUf != null && p.ALPA_UF_CD === codUf)) &&
        vig(p.ALPA_INICIO_VIGENCIA, p.ALPA_FIM_VIGENCIA, data));
      const valorRef = dec(ref.ALRE_VALOR);
      if (!pad) return { achouReferencia: true, aplicavel: valorRef };
      let v = dec(pad.ALPA_VALOR);
      const f = pad.ALPA_FORMA_APLICACAO;
      if (f === "ACRESCIMO") v = valorRef.add(v);
      else if (f === "DECRESCIMO") v = valorRef.sub(v);
      else if (f !== "SUBSTITUICAO") throw new Error("Forma de aplicação da alíquota padrão não tratada: " + f);
      if (v.isNeg()) throw new Error("Alíquota padrão aplicável negativa");
      return { achouReferencia: true, aplicavel: v };
    },
    /** Alíquota fixa / uniforme setorial por cClassTrib (AADV_CLTR_ID). */
    aliquotaAdValoremPorClassificacao(idTributo, idCl, data) {
      const r = carregar().aadv.find((a) => a.AADV_TBTO_ID === idTributo && a.AADV_CLTR_ID === idCl && vig(a.AADV_INICIO_VIGENCIA, a.AADV_FIM_VIGENCIA, data));
      return r ? dec(r.AADV_VALOR) : null;
    },
    /** AliquotaAdValoremServicoRepository.buscarAliquotaAdValoremDto (por NBS, prefixo mais longo). */
    aliquotaAdValoremServico(nbs, idTributo, idCl, data) {
      const c = carregar();
      if (!nbs || !c.nbsPorCd.has(nbs)) return null;
      const cand = [];
      for (const a of c.aadvServ) {
        const ad = c.aadv.find((x) => x.AADV_ID === a.AAVS_AADV_ID);
        if (!ad || !prefixo(a.AAVS_NBS_CD, nbs) || ad.AADV_TBTO_ID !== idTributo) continue;
        if (idCl != null && ad.AADV_CLTR_ID !== idCl) continue;
        if (!vig(a.AAVS_INICIO_VIGENCIA, a.AAVS_FIM_VIGENCIA, data)) continue;
        const ex = c.exAadvServ.some((e) => e.EAVS_AAVS_ID === a.AAVS_ID && vig(e.EAVS_INICIO_VIGENCIA, e.EAVS_FIM_VIGENCIA, data) &&
          (prefixo(e.EAVS_NBS_CD, nbs) || prefixo(e.EAVS_NBS_CD, a.AAVS_NBS_CD)));
        if (!ex) cand.push({ len: a.AAVS_NBS_CD.length, v: dec(ad.AADV_VALOR) });
      }
      cand.sort((x, y) => y.len - x.len);
      return cand.length ? { valor: cand[0].v } : null;
    },
    /** Há incidência de IS ad valorem para o NCM? (existeNcmAdValorem) */
    _adValoremProduto(ncm, idTributo, data) {
      const c = carregar();
      if (!c.ncmPorCd.has(ncm)) return [];
      const out = [];
      for (const a of c.aadvProd) {
        const ad = c.aadv.find((x) => x.AADV_ID === a.AAVP_AADV_ID);
        if (!ad || !prefixo(a.AAVP_NCM_CD, ncm) || ad.AADV_TBTO_ID !== idTributo || !vig(a.AAVP_INICIO_VIGENCIA, a.AAVP_FIM_VIGENCIA, data)) continue;
        const ex = c.exAadvProd.some((e) => e.EAVP_AAVP_ID === a.AAVP_ID && vig(e.EAVP_INICIO_VIGENCIA, e.EAVP_FIM_VIGENCIA, data) &&
          (prefixo(e.EAVP_NCM_CD, ncm) || prefixo(e.EAVP_NCM_CD, a.AAVP_NCM_CD)));
        if (!ex) out.push({ len: a.AAVP_NCM_CD.length, valor: dec(ad.AADV_VALOR) });
      }
      return out.sort((x, y) => y.len - x.len);
    },
    existeNcmAdValorem: (ncm, idTributo, data) => R._adValoremProduto(ncm, idTributo, data).length > 0,
    aliquotaAdValoremProduto(ncm, idTributo, data) {
      const l = R._adValoremProduto(ncm, idTributo, data);
      return l.length ? { valor: l[0].valor } : null;
    },
    existeNbsAdValorem(nbs, idTributo, data) {
      const c = carregar();
      if (!c.nbsPorCd.has(nbs)) return false;
      return c.aadvServ.some((a) => {
        const ad = c.aadv.find((x) => x.AADV_ID === a.AAVS_AADV_ID);
        return ad && prefixo(a.AAVS_NBS_CD, nbs) && ad.AADV_TBTO_ID === idTributo && vig(a.AAVS_INICIO_VIGENCIA, a.AAVS_FIM_VIGENCIA, data) &&
          !c.exAadvServ.some((e) => e.EAVS_AAVS_ID === a.AAVS_ID && vig(e.EAVS_INICIO_VIGENCIA, e.EAVS_FIM_VIGENCIA, data) && (prefixo(e.EAVS_NBS_CD, nbs) || prefixo(e.EAVS_NBS_CD, a.AAVS_NBS_CD)));
      });
    },
    aliquotaAdRemProduto(ncm, idTributo, data) {
      const c = carregar();
      if (!c.ncmPorCd.has(ncm)) return null;
      const cand = [];
      for (const a of c.aareProd) {
        const ad = c.aare.find((x) => x.AARE_ID === a.AARP_AARE_ID);
        if (!ad || !prefixo(a.AARP_NCM_CD, ncm) || ad.AARE_TBTO_ID !== idTributo || !vig(a.AARP_INICIO_VIGENCIA, a.AARP_FIM_VIGENCIA, data)) continue;
        const ex = c.exAareProd.some((e) => e.EARP_AARP_ID === a.AARP_ID && vig(e.EARP_INICIO_VIGENCIA, e.EARP_FIM_VIGENCIA, data));
        if (ex) continue;
        const un = c.unidades.find((u) => u.UNMD_ID === ad.AARE_UNMD_ID);
        cand.push({ len: a.AARP_NCM_CD.length, valor: dec(ad.AARE_VALOR), unidade: un ? un.UNMD_SIGLA : null });
      }
      cand.sort((x, y) => y.len - x.len);
      return cand[0] || null;
    },
    unidades: () => carregar().unidades.map((u) => ({ sigla: u.UNMD_SIGLA, nome: u.UNMD_NOME })),

    // ---------- compra governamental / transferência ----------
    redutorCompraGov(data) {
      const r = carregar().redutorCG.find((x) => vig(x.RCGO_INICIO_VIGENCIA, x.RCGO_FIM_VIGENCIA, data));
      return r ? dec(r.RCGO_VALOR) : null;
    },
    percentualTransferenciaCBS(data) {
      const r = carregar().transfCBS.find((x) => vig(x.TCEG_INICIO_VIGENCIA, x.TCEG_FIM_VIGENCIA, data));
      return r ? dec(r.TCEG_VALOR) : null;
    },

    // ---------- NCM/NBS aplicável (vinculação ao anexo da lei) ----------
    _ncmAplicaveis: (ncm, idCl, data) => carregar().ncmApl.filter((n) => n.NCMA_CLTR_ID === idCl && prefixo(n.NCMA_NCM_CD, ncm) && vig(n.NCMA_INICIO_VIGENCIA, n.NCMA_FIM_VIGENCIA, data)),
    temAnexoNcm: (idCl, data) => carregar().ncmApl.some((n) => n.NCMA_CLTR_ID === idCl && vig(n.NCMA_INICIO_VIGENCIA, n.NCMA_FIM_VIGENCIA, data)),
    temNcmAplicavel: (ncm, idCl, data) => R._ncmAplicaveis(ncm, idCl, data).length > 0,
    temExcecaoNcmAplicavel: (ncm, idCl, data) => R._ncmAplicaveis(ncm, idCl, data).some((n) =>
      carregar().exNcmApl.some((e) => e.ENCM_NCMA_ID === n.NCMA_ID && prefixo(e.ENCM_NCM_CD, ncm) && vig(e.ENCM_INICIO_VIGENCIA, e.ENCM_FIM_VIGENCIA, data))),
    temNcmAplicavelSemExcecao: (ncm, idCl, data) => R._ncmAplicaveis(ncm, idCl, data).some((n) =>
      !carregar().exNcmApl.some((e) => e.ENCM_NCMA_ID === n.NCMA_ID && vig(e.ENCM_INICIO_VIGENCIA, e.ENCM_FIM_VIGENCIA, data))),
    _nbsAplicaveis: (nbs, idCl, data) => carregar().nbsApl.filter((n) => n.NBSA_CLTR_ID === idCl && prefixo(n.NBSA_NBS_CD, nbs) && vig(n.NBSA_INICIO_VIGENCIA, n.NBSA_FIM_VIGENCIA, data)),
    temAnexoNbs: (idCl, data) => carregar().nbsApl.some((n) => n.NBSA_CLTR_ID === idCl && vig(n.NBSA_INICIO_VIGENCIA, n.NBSA_FIM_VIGENCIA, data)),
    temNbsAplicavel: (nbs, idCl, data) => R._nbsAplicaveis(nbs, idCl, data).length > 0,
    temExcecaoNbsAplicavel: (nbs, idCl, data) => R._nbsAplicaveis(nbs, idCl, data).some((n) =>
      carregar().exNbsApl.some((e) => e.ENBS_NBSA_ID === n.NBSA_ID && prefixo(e.ENBS_NBS_CD, nbs) && vig(e.ENBS_INICIO_VIGENCIA, e.ENBS_FIM_VIGENCIA, data))),
    temNbsAplicavelSemExcecao: (nbs, idCl, data) => R._nbsAplicaveis(nbs, idCl, data).some((n) =>
      !carregar().exNbsApl.some((e) => e.ENBS_NBSA_ID === n.NBSA_ID && vig(e.ENBS_INICIO_VIGENCIA, e.ENBS_FIM_VIGENCIA, data))),

    // ---------- tipo de documento fiscal ----------
    listarTiposDfe: (data) => carregar().tipoDfe.filter((t) => vig(t.TPDF_INICIO_VIGENCIA, t.TPDF_FIM_VIGENCIA, data))
      .map((t) => ({ id: t.TPDF_ID, tipo: t.TPDF_TIPO, sigla: t.TPDF_SIGLA, descricao: t.TPDF_DESCRICAO })),
    tipoDfePorTipo: (tipo, data) => {
      const t = carregar().tipoDfe.find((x) => x.TPDF_TIPO === tipo && vig(x.TPDF_INICIO_VIGENCIA, x.TPDF_FIM_VIGENCIA, data));
      return t ? { id: t.TPDF_ID, tipo: t.TPDF_TIPO, sigla: t.TPDF_SIGLA } : null;
    },
    classificacaoVinculadaTipoDfe: (idCl, idTipoDfe, data) => carregar().tipoDfeCl.some((t) => t.TDCL_CLTR_ID === idCl && t.TDCL_TPDF_ID === idTipoDfe && vig(t.TDCL_INICIO_VIGENCIA, t.TDCL_FIM_VIGENCIA, data)),
    regimesSimplesNacional: () => carregar().regimeSN,
  };

  RTC.Repo = R;
})(globalThis);

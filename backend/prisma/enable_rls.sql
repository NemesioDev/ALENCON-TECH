-- Ativa Row Level Security (RLS) em todas as tabelas públicas do projeto Alencon Tech no Supabase
-- Isso bloqueia acesso anônimo público direto via PostgREST (anon), mantendo acesso total ao backend (Prisma / service_role).

ALTER TABLE public.configuracao_escritorio ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.empresas_clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_guias_das ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.obligation_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.obligation_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fiscal_occurrences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_hub_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.simulacoes_rtc ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tabelas_base_rtc ENABLE ROW LEVEL SECURITY;

-- Políticas explícitas para service_role
DROP POLICY IF EXISTS "service_role_all_configuracao_escritorio" ON public.configuracao_escritorio;
CREATE POLICY "service_role_all_configuracao_escritorio" ON public.configuracao_escritorio FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_empresas_clientes" ON public.empresas_clientes;
CREATE POLICY "service_role_all_empresas_clientes" ON public.empresas_clientes FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_historico_guias_das" ON public.historico_guias_das;
CREATE POLICY "service_role_all_historico_guias_das" ON public.historico_guias_das FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_obligation_rules" ON public.obligation_rules;
CREATE POLICY "service_role_all_obligation_rules" ON public.obligation_rules FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_obligation_instances" ON public.obligation_instances;
CREATE POLICY "service_role_all_obligation_instances" ON public.obligation_instances FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_fiscal_checks" ON public.fiscal_checks;
CREATE POLICY "service_role_all_fiscal_checks" ON public.fiscal_checks FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_fiscal_occurrences" ON public.fiscal_occurrences;
CREATE POLICY "service_role_all_fiscal_occurrences" ON public.fiscal_occurrences FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_tasks" ON public.tasks;
CREATE POLICY "service_role_all_tasks" ON public.tasks FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_client_hub_requests" ON public.client_hub_requests;
CREATE POLICY "service_role_all_client_hub_requests" ON public.client_hub_requests FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_audit_logs" ON public.audit_logs;
CREATE POLICY "service_role_all_audit_logs" ON public.audit_logs FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_simulacoes_rtc" ON public.simulacoes_rtc;
CREATE POLICY "service_role_all_simulacoes_rtc" ON public.simulacoes_rtc FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "service_role_all_tabelas_base_rtc" ON public.tabelas_base_rtc;
CREATE POLICY "service_role_all_tabelas_base_rtc" ON public.tabelas_base_rtc FOR ALL TO service_role USING (true) WITH CHECK (true);


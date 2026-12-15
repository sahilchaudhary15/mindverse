#!/usr/bin/env bash
# Runs the migrations, the starter-content checks and the RLS/permission suites against a SCRATCH Postgres database.
# It stubs the parts of Supabase it needs (auth/storage schemas, anon/authenticated roles).
# NEVER point this at your real Supabase project.
#
# Usage: supabase/tests/run.sh "postgresql://postgres@localhost:5432/scratch_db"
set -euo pipefail
URL="${1:?Pass the connection URL of an empty scratch database}"
DIR="$(cd "$(dirname "$0")" && pwd)"
M="$DIR/../migrations"
run() { psql "$URL" -q -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
for f in "$DIR/00_supabase_stubs.sql" "$M"/0*.sql; do
  echo "loading $(basename "$f")"; run "$f"
done
# 1) starter-content checks on the pristine seed
run "$DIR/30_seed_checks.sql"
# 2) clear the content and the test player so the permission suites start from empty tables
psql "$URL" -q -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
truncate what_if_scenarios, mysteries, quizzes, discoveries, xp_events, scenario_visits cascade;
delete from auth.users where id = '99999999-0000-0000-0000-000000000001';
SQL
run "$DIR/10_rls_tests.sql"
run "$DIR/20_phase3_tests.sql"
run "$DIR/40_phase4_tests.sql"
echo "--- permission/RLS suites ---"
psql "$URL" -q -c "select case when pass then 'PASS' else 'FAIL' end r, label, 'got='||got||' want='||want as detail from t.results where not pass order by n" -c "select count(*) filter (where pass) || ' passed, ' || count(*) filter (where not pass) || ' failed of ' || count(*) as summary from t.results"
echo "--- starter content checks ---"
psql "$URL" -q -c "select label, 'got='||got||' want='||want as detail from sc.r where not pass" -c "select count(*) filter (where pass) || ' passed, ' || count(*) filter (where not pass) || ' failed of ' || count(*) as summary from sc.r"

#!/usr/bin/env bash
# Dev helper: fresh scratch DB $1 with stubs + all migrations. Usage: load.sh dbname [last_migration_prefix]
set -e
P=/home/claude/.pgtest; q="psql -h $P -p 54329 -U postgres -q"
D=/home/claude/mindverse/supabase
$q -d postgres -c "drop database if exists $1" -c "create database $1" >/dev/null
for f in $D/tests/00_supabase_stubs.sql $D/migrations/*.sql; do
  b=$(basename $f); [ -n "$2" ] && [[ "$b" > "$2"z ]] && break
  $q -v ON_ERROR_STOP=1 -d $1 -f $f >/dev/null 2>/tmp/load_err.txt || { echo "LOAD FAILED: $b"; cat /tmp/load_err.txt | head -8; exit 1; }
done
echo "loaded $1"

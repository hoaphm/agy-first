#!/usr/bin/env bash
set -uo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
runner=$root/scripts/run_verified.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/bin" "$work/job"
launches=$work/launches
target=$work/job/target.txt
out=$work/out
err=$work/err
: >"$launches"

cat >"$work/bin/agy" <<'EOF'
#!/usr/bin/env bash
printf '%s\n' "$*" >>"$FAKE_AGY_LOG"
case $FAKE_AGY_MODE in
write | timeout-write) printf 'a b\nexpected\n' >"$FAKE_AGY_TARGET" ;;
esac
case $FAKE_AGY_MODE in
write) printf '{"status":"SUCCESS"}\n' ;;
noop) printf '{"status":"SUCCESS"}\n' ;;
timeout) exit 124 ;;
timeout-write) exit 124 ;;
fail) exit 3 ;;
malformed) printf 'not json\n' ;;
multi) printf '{"status":"SUCCESS"}\n{"status":"SUCCESS"}\n' ;;
status) printf '{"status":"FAILED"}\n' ;;
esac
EOF
chmod +x "$work/bin/agy"
export PATH=$work/bin:$PATH
export FAKE_AGY_LOG=$launches
export FAKE_AGY_TARGET=$target

fail=0
pass=0
ok() {
	if [[ $1 == 1 ]]; then
		pass=$((pass + 1))
	else
		fail=$((fail + 1))
		printf 'FAIL: %s\n' "$2" >&2
	fi
}

launch_count() { wc -l <"$launches" | tr -d ' '; }

run() { # MODE ARG...
	local mode=$1
	shift
	FAKE_AGY_MODE=$mode bash "$runner" "$@" >"$out" 2>"$err"
	rc=$?
}

reset() {
	: >"$launches"
	rm -f "$target"
}

# already satisfied: zero worker launches
reset
printf 'a b\nexpected\n' >"$target"
run write standard 'p1' -- grep -qx expected "$target"
ok "$([[ $rc == 0 && $(cat "$out") == 'VERIFIED already-satisfied' && $(launch_count) == 0 ]] && echo 1)" "already-satisfied: rc=$rc out=$(cat "$out") launches=$(launch_count)"

# missing -> written -> verified with exactly one launch
reset
run write standard 'p2' -- grep -qx expected "$target"
ok "$([[ $rc == 0 && $(cat "$out") == 'VERIFIED after-dispatch' && $(launch_count) == 1 ]] && ! grep -qE 'Warning|UNVERIFIED' "$err" && echo 1)" "after-dispatch: rc=$rc out=$(cat "$out") launches=$(launch_count) err=$(cat "$err")"
ok "$(grep -q '^--output-format json --print p2$' "$launches" && ! grep -q -- '--effort' "$launches" && echo 1)" "standard flags: $(cat "$launches")"

# repeat the completed request: no additional launch
run write standard 'p2' -- grep -qx expected "$target"
ok "$([[ $rc == 0 && $(cat "$out") == 'VERIFIED already-satisfied' && $(launch_count) == 1 ]] && echo 1)" "repeat: rc=$rc out=$(cat "$out") launches=$(launch_count)"

# SUCCESS but wrong state: acceptance failure, one launch
reset
run noop standard 'p3' -- grep -qx expected "$target"
ok "$([[ $rc == 1 && $(grep -c '^UNVERIFIED acceptance$' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "acceptance: rc=$rc err=$(cat "$err") launches=$(launch_count)"

# completed edit followed by timeout: verified, warning, one launch
reset
run timeout-write mechanical 'p4' -- grep -qx expected "$target"
ok "$([[ $rc == 0 && $(cat "$out") == 'VERIFIED after-dispatch' && $(grep -c 'Warning' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "timeout-after-edit: rc=$rc out=$(cat "$out") err=$(cat "$err") launches=$(launch_count)"
ok "$(grep -q '^--output-format json --effort low --print p4$' "$launches" && echo 1)" "mechanical flags: $(cat "$launches")"

# timeout without edit
reset
run timeout standard 'p5' -- grep -qx expected "$target"
ok "$([[ $rc == 1 && $(grep -c '^UNVERIFIED timeout$' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "timeout: rc=$rc err=$(cat "$err")"

# worker nonzero exit
reset
run fail standard 'p6' -- grep -qx expected "$target"
ok "$([[ $rc == 1 && $(grep -c '^UNVERIFIED worker-exit$' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "worker-exit: rc=$rc err=$(cat "$err")"

# malformed JSON
reset
run malformed standard 'p7' -- grep -qx expected "$target"
ok "$([[ $rc == 1 && $(grep -c '^UNVERIFIED invalid-response$' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "malformed: rc=$rc err=$(cat "$err")"

# several JSON documents
reset
run multi standard 'p8' -- grep -qx expected "$target"
ok "$([[ $rc == 1 && $(grep -c '^UNVERIFIED invalid-response$' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "multi-json: rc=$rc err=$(cat "$err")"

# non-SUCCESS status
reset
run status standard 'p9' -- grep -qx expected "$target"
ok "$([[ $rc == 1 && $(grep -c '^UNVERIFIED worker-status$' "$err") == 1 && $(launch_count) == 1 ]] && echo 1)" "worker-status: rc=$rc err=$(cat "$err")"

# exact classification pressure: status failure must not shadow a passing check
reset
run timeout-write standard 'p10' -- grep -qx expected "$target"
ok "$([[ $rc == 0 && $(cat "$out") == 'VERIFIED after-dispatch' ]] && echo 1)" "sentinel cannot override check: rc=$rc out=$(cat "$out")"

# spaces and quotes in prompt and checker arguments
reset
prompt=$'it'"'"'s a "quoted"  prompt with spaces'
run write standard "$prompt" -- grep -qxF 'a b' "$target"
ok "$([[ $rc == 0 && $(cat "$out") == 'VERIFIED after-dispatch' && $(grep -cF -- "$prompt" "$launches") == 1 ]] && echo 1)" "argv quoting: rc=$rc out=$(cat "$out") log=$(cat "$launches")"

# malformed invocations: no worker launch
reset
for bad in 'standard p11' 'standard p11 grep -q x' 'mechanical' '' 'bogus p11 -- grep -q x' 'standard p11 -- definitely-not-a-command-xyz' 'standard  -- grep -q x'; do
	eval "set -- $bad"
	FAKE_AGY_MODE=write bash "$runner" "$@" >"$out" 2>"$err"
	rc=$?
	ok "$([[ $rc == 64 && $(launch_count) == 0 ]] && echo 1)" "invalid [${bad:-<empty>}]: rc=$rc launches=$(launch_count) err=$(cat "$err")"
done

printf 'pass=%d fail=%d\n' "$pass" "$fail"
[[ $fail == 0 ]]

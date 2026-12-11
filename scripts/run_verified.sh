#!/usr/bin/env bash

if (( $# < 4 )) || [[ $1 != standard && $1 != mechanical ]] || [[ -z $2 || $3 != -- || -z $4 ]]; then
  printf '%s\n' 'Usage: bash run_verified.sh standard|mechanical PROMPT -- CHECK [ARG ...]' >&2
  exit 64
fi
mode=$1
prompt=$2
shift 3
check=("$@")
for executable in agy timeout jq "${check[0]}"; do
  if ! command -v -- "$executable" >/dev/null 2>&1; then
    printf 'Missing executable: %s\n' "$executable" >&2
    exit 64
  fi
done
if "${check[@]}" >/dev/null; then
  printf '%s\n' 'VERIFIED already-satisfied'
  exit 0
fi
args=(--output-format json)
if [[ $mode == mechanical ]]; then
  args+=(--effort low)
fi
args+=(--print "$prompt")
response=$(timeout 300 agy "${args[@]}" </dev/null)
status=$?
valid=0
worker_status=
if worker_status=$(printf '%s' "$response" | jq -er -s 'if length == 1 and (.[0] | type == "object") and (.[0].status | type == "string") then .[0].status else error("invalid response") end' 2>/dev/null); then
  valid=1
fi
if "${check[@]}" >/dev/null; then
  if (( status != 0 || valid == 0 )) || [[ $worker_status != SUCCESS ]]; then
    printf '%s\n' 'Warning: worker exited abnormally or returned an abnormal response.' >&2
  fi
  printf '%s\n' 'VERIFIED after-dispatch'
  exit 0
fi
if (( status == 124 )); then
  reason=timeout
elif (( status != 0 )); then
  reason=worker-exit
elif (( valid == 0 )); then
  reason=invalid-response
elif [[ $worker_status != SUCCESS ]]; then
  reason=worker-status
else
  reason=acceptance
fi
printf 'UNVERIFIED %s\n' "$reason" >&2
exit 1

#!/bin/sh
set -eu

cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
bin="$work/home/.local/bin"
mkdir -p "$bin"
touch "$work/chezmoi.toml"

test_chezmoi() {
    chezmoi --source "$PWD" --destination "$work/home" --config "$work/chezmoi.toml" \
        --persistent-state "$work/state" "$@"
}

managed=$(test_chezmoi managed "$bin")
case "$managed" in
    *".local/bin/az-admin"*|*".local/bin/az-normal"*) exit 1 ;;
esac

printf '%s\n' '[data]' 'azureCliProfiles = true' > "$work/chezmoi.toml"
test_chezmoi apply "$bin/az-admin" "$bin/az-normal"

cat > "$bin/az" <<'EOF'
#!/bin/sh
set -eu
test "$AZURE_CONFIG_DIR" = "$HOME/$EXPECTED_PROFILE"
test "$#" = 3
test "$1" = repos
test "$2" = "two words"
test -z "$3"
EOF
chmod +x "$bin/az"

(
    export HOME="$work/home" PATH="$bin" AZURE_CONFIG_DIR="$work/other"
    EXPECTED_PROFILE=.azure az-admin repos "two words" ""
    EXPECTED_PROFILE=.azure-normal az-normal repos "two words" ""
)

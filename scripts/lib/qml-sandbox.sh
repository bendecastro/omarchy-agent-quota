# Shared sandbox staging for offscreen Quickshell scripts.
# Sourced by scripts/qml-test, scripts/panel-look, scripts/hover-look, and scripts/perf-look.

stage_qml_sandbox() {
  local shell=/usr/share/omarchy/shell
  local rewrite_panel=0
  local write_labels=0
  local theme_dir=""
  local dest=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --rewrite-panel) rewrite_panel=1; shift ;;
      --labels) write_labels=1; shift ;;
      --theme-dir)
        [[ $# -ge 2 ]] || { echo '--theme-dir requires a path' >&2; return 1; }
        theme_dir=$2
        shift 2
        ;;
      -*) echo "Unknown option: $1" >&2; return 1 ;;
      *)
        [[ -z "$dest" ]] || { echo "Unexpected argument: $1" >&2; return 1; }
        dest=$1
        shift
        ;;
    esac
  done
  [[ -n "$dest" ]] || { echo 'Missing sandbox destination directory' >&2; return 1; }

  local repo_root
  repo_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)

  mkdir -p "$dest"
  ln -s "$shell"/{Commons,Ui,services} "$repo_root/assets" "$dest/"

  local file name
  for file in "$repo_root"/*.js "$repo_root"/*.qml; do
    [[ -f "$file" ]] || continue
    name=${file##*/}
    case "$name" in
      BarWidget.qml|SettingsPopup.qml) continue ;;
    esac
    cp "$file" "$dest/"
  done

  if [[ "$rewrite_panel" -eq 1 ]]; then
    cp "$repo_root/tests/qml/OffscreenPanel.qml" "$dest/"
    sed 's/^KeyboardPanel {/OffscreenPanel {/' "$repo_root/SettingsPopup.qml" > "$dest/SettingsPopup.qml"
    grep -q '^OffscreenPanel {' "$dest/SettingsPopup.qml" || {
      echo 'Cannot replace KeyboardPanel surface' >&2
      return 1
    }
  fi

  if [[ "$write_labels" -eq 1 ]]; then
    { printf 'const labels = '; cat "$repo_root/i18n/en.json"; } > "$dest/Labels.js"
  fi

  if [[ -n "$theme_dir" ]]; then
    mkdir -p "$dest/.local/state/omarchy/current/theme"
    if [[ -f "$theme_dir/colors.toml" ]]; then
      cp "$theme_dir/colors.toml" "$dest/.local/state/omarchy/current/theme/colors.toml"
    fi
    if [[ -f "$theme_dir/shell.toml" ]]; then
      cp "$theme_dir/shell.toml" "$dest/.local/state/omarchy/current/theme/shell.toml"
    fi
  fi
}

#!/usr/bin/env bash
# Gatherly installer — interactive Docker setup.
#
#   One-liner:  curl -fsSL https://raw.githubusercontent.com/cloudit24/gatherly/main/install.sh | bash
#   From repo:  ./install.sh            (add --yes to accept all defaults, --dry-run to only write .env)
#
#   UPDATE:     run the same one-liner again, from any folder. It finds the existing installation
#               (the running Gatherly container, this folder, ./gatherly, ~/gatherly, /opt/gatherly …),
#               refreshes its compose files, pulls the new image and restarts it — settings and data stay
#               as they are. Add --reconfigure to change the database or ports instead.
#
# Asks which database to use (bundled PostgreSQL, your own PostgreSQL, or embedded SQLite),
# the ports to use, and whether to load demo data. Writes everything to .env and starts
# the stack with Docker Compose.
set -euo pipefail

RAW_URL="${GATHERLY_RAW:-https://raw.githubusercontent.com/cloudit24/gatherly/main}"
IMAGE="ghcr.io/cloudit24/gatherly"
INSTALL_DIR="${GATHERLY_DIR:-gatherly}"
ASSUME_YES=0
DRY_RUN=0
RECONFIGURE="${FC_RECONFIGURE:-0}"
for arg in "$@"; do
  case "$arg" in
    -y|--yes) ASSUME_YES=1 ;;
    --reconfigure) RECONFIGURE=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
  esac
done

# ---------- output helpers ----------
if [ -t 1 ]; then B=$'\e[1m'; D=$'\e[2m'; G=$'\e[32m'; Y=$'\e[33m'; R=$'\e[31m'; C=$'\e[36m'; N=$'\e[0m'; else B= D= G= Y= R= C= N=; fi
info() { printf '%s▸%s %s\n' "$C" "$N" "$*"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s!%s %s\n' "$Y" "$N" "$*"; }
die()  { printf '%s✗ %s%s\n' "$R" "$*" "$N" >&2; exit 1; }

# Prompts must work under `curl | bash`, where stdin is the script itself.
if [ -t 0 ]; then TTY=/dev/stdin; elif (exec < /dev/tty) 2>/dev/null; then TTY=/dev/tty; else TTY=/dev/stdin; fi

ask() { # ask VAR "Question" "default"
  local __var=$1 __q=$2 __def=${3:-} __ans
  if [ "$ASSUME_YES" = 1 ]; then printf -v "$__var" '%s' "$__def"; return; fi
  { printf '%s%s%s%s: ' "$B" "$__q" "$N" "${__def:+ ${D}[$__def]${N}}" > /dev/tty; } 2>/dev/null || printf '%s [%s]: ' "$__q" "$__def"
  IFS= read -r __ans < "$TTY" || __ans=
  printf -v "$__var" '%s' "${__ans:-$__def}"
}
ask_secret() { # ask_secret VAR "Question"   (empty allowed)
  local __var=$1 __q=$2 __ans
  if [ "$ASSUME_YES" = 1 ]; then printf -v "$__var" '%s' ''; return; fi
  { printf '%s%s%s: ' "$B" "$__q" "$N" > /dev/tty; } 2>/dev/null || printf '%s: ' "$__q"
  if [ "$TTY" = /dev/tty ] || [ -t 0 ]; then IFS= read -rs __ans < "$TTY" || __ans=; { echo > /dev/tty; } 2>/dev/null || echo; else IFS= read -r __ans < "$TTY" || __ans=; fi
  printf -v "$__var" '%s' "$__ans"
}
yesno() { # yesno "Question" y|n  → returns 0 for yes
  local __a; ask __a "$1 (y/n)" "$2"
  case "$__a" in [Yy]*) return 0 ;; *) return 1 ;; esac
}
choose() { # choose VAR "Question" default "opt1" "opt2" ...
  local __var=$1 __q=$2 __def=$3; shift 3
  local i=1 __a
  printf '\n%s%s%s\n' "$B" "$__q" "$N"
  for o in "$@"; do printf '  %s%d)%s %s\n' "$C" "$i" "$N" "$o"; i=$((i + 1)); done
  while :; do
    ask __a "Choose 1-$#" "$__def"
    if [[ "$__a" =~ ^[0-9]+$ ]] && [ "$__a" -ge 1 ] && [ "$__a" -le $# ]; then printf -v "$__var" '%s' "$__a"; return; fi
    warn "Please enter a number between 1 and $#."
  done
}

# Reads a fixed chunk first: `tr < /dev/urandom | head` would die of SIGPIPE under pipefail.
randpw() { head -c 1024 /dev/urandom | LC_ALL=C tr -dc 'A-Za-z0-9' | cut -c "1-${1:-24}"; }
urlencode() { # percent-encode everything except unreserved characters
  local s=$1 out= c i
  for ((i = 0; i < ${#s}; i++)); do
    c=${s:i:1}
    case "$c" in [a-zA-Z0-9.~_-]) out+=$c ;; *) out+=$(printf '%%%02X' "'$c") ;; esac
  done
  printf '%s' "$out"
}
valid_port() { [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge 1 ] && [ "$1" -le 65535 ]; }

# ---------- banner ----------
banner() {
  local tag='Invitations you host yourself · Docker setup'
  local rows=(
    ' ██████╗  █████╗ ████████╗██╗  ██╗███████╗██████╗ ██╗     ██╗   ██╗'
    '██╔════╝ ██╔══██╗╚══██╔══╝██║  ██║██╔════╝██╔══██╗██║     ╚██╗ ██╔╝'
    '██║  ███╗███████║   ██║   ███████║█████╗  ██████╔╝██║      ╚████╔╝'
    '██║   ██║██╔══██║   ██║   ██╔══██║██╔══╝  ██╔══██╗██║       ╚██╔╝'
    '╚██████╔╝██║  ██║   ██║   ██║  ██║███████╗██║  ██║███████╗   ██║'
    ' ╚═════╝ ╚═╝  ╚═╝   ╚═╝   ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚══════╝   ╚═╝'
  )
  # Plain text when the output is a log rather than a terminal, or too narrow for the art.
  if [ ! -t 1 ] || [ -n "${NO_COLOR:-}" ] || [ "$(tput cols 2>/dev/null || echo 80)" -lt 80 ]; then
    printf '\n%s  Gatherly installer%s\n%s  %s%s\n' "$B" "$N" "$D" "$tag" "$N"
    printf '%s  Powered by %s%s%s · https://cloudit24.github.io/gatherly/%s\n\n' "$D" "$N$B" 'Gatherly' "$N$D" "$N"
    return
  fi
  local shades=(217 210 174 167 131 88) i s   # wine red, light to dark
  printf '\n\e[?25l'                          # hide the cursor while drawing
  trap 'printf "\e[?25h"' EXIT
  for i in "${!rows[@]}"; do
    printf '  \e[1;38;5;%sm%s\e[0m\n' "${shades[$i]}" "${rows[$i]}"
    sleep 0.05
  done
  printf '\n  %s' "$D"
  for ((i = 0; i < ${#tag}; i++)); do printf '%s' "${tag:i:1}"; sleep 0.012; done
  printf '%s\n' "$N"
  printf '  %sPowered by%s \e[1;38;5;167mGatherly\e[0m %s· https://cloudit24.github.io/gatherly/%s\n\n  ' "$D" "$N" "$D" "$N"
  # An invitation coming together.
  local steps=('Card' 'Details' 'Guests' 'Replies')
  for s in "${steps[@]}"; do printf '\e[38;5;245m▢ %s\e[0m   ' "$s"; done
  printf '\r  '
  for s in "${steps[@]}"; do sleep 0.18; printf '\e[1;38;5;167m✓\e[0m %s   ' "$s"; done
  printf '\n\n\e[?25h'
}
# Skip it on the sudo re-run: it was already shown once.
[ -n "${FC_SUDO_RETRY:-}" ] || banner

# ---------- prerequisites ----------
# Docker missing on Linux: offer Docker's own convenience script (it adds Docker's package
# repository and installs Docker Engine with the Compose plugin), then start the service.
install_docker() {
  local os sudo=
  os=$(uname -s 2>/dev/null || echo unknown)
  if [ "$os" != Linux ]; then
    die "Docker is not installed. Install Docker Desktop from https://docs.docker.com/get-docker/ and re-run."
  fi
  if [ "$(id -u)" != 0 ]; then
    command -v sudo > /dev/null || die "Docker is not installed, and installing it needs root. Run this installer as root, or get Docker from https://docs.docker.com/engine/install/ and re-run."
    sudo=sudo
  fi
  command -v curl > /dev/null || die "Docker is not installed, and curl is needed to install it. Install curl (or Docker) and re-run."
  warn "Docker is not installed."
  printf '  %sGatherly runs in Docker. It can be installed now with the official script from https://get.docker.com%s\n' "$D" "$N"
  yesno "Install Docker now?" y || die "Docker is required. Get it from https://docs.docker.com/engine/install/ and re-run."
  info "Installing Docker (this takes a minute or two)…"
  curl -fsSL https://get.docker.com | $sudo sh || die "Docker's installer failed — see the messages above, or install Docker by hand: https://docs.docker.com/engine/install/"
  if command -v systemctl > /dev/null; then $sudo systemctl enable --now docker > /dev/null 2>&1 || true; fi
  ok "Docker installed"
}

if [ "$DRY_RUN" = 0 ]; then
  if ! command -v docker > /dev/null; then
    install_docker
    command -v docker > /dev/null || die "Docker is still not installed. Get it from https://docs.docker.com/get-docker/ and re-run."
  fi
  docker compose version > /dev/null 2>&1 || die "Docker Compose v2 is required ('docker compose'). Update Docker and re-run."
  if ! docker info > /dev/null 2>&1; then
    # Usually "permission denied" on the Docker socket: re-run the whole installer with sudo.
    if [ "$(id -u)" != 0 ] && command -v sudo > /dev/null && [ -z "${FC_SUDO_RETRY:-}" ]; then
      info "Docker needs root on this machine — re-running the installer with sudo…"
      if [ -f "$0" ] && grep -q "Gatherly installer" "$0" 2>/dev/null; then
        exec sudo FC_SUDO_RETRY=1 GATHERLY_DIR="$INSTALL_DIR" bash "$0" "$@"
      fi
      # Piped from curl: fetch the script again for the sudo run.
      exec sudo FC_SUDO_RETRY=1 GATHERLY_DIR="$INSTALL_DIR" bash -c "curl -fsSL '$RAW_URL/install.sh' | bash -s -- $*"
    fi
    die "Docker is installed but not running (start it with: sudo systemctl start docker), or your user can't reach it (add it to the docker group: sudo usermod -aG docker \$USER, then log out and back in)."
  fi
  ok "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '') with Compose $(docker compose version --short 2>/dev/null || echo '')"
fi

# ---------- find an existing installation ----------
# A folder is a Gatherly installation when it has the compose file and an installer-written .env.
is_install() { [ -n "${1:-}" ] && [ -f "$1/docker-compose.yml" ] && [ -f "$1/.env" ] && grep -q '^FC_DB_PROVIDER=' "$1/.env" 2>/dev/null; }

# Where Gatherly is already installed, so the same one-liner updates it from any folder.
find_install() {
  local d
  # 1. The running (or stopped) Gatherly container knows the folder it was started from.
  if [ "$DRY_RUN" = 0 ]; then
    d=$(docker inspect gatherly --format '{{ index .Config.Labels "com.docker.compose.project.working_dir" }}' 2>/dev/null || true)
    if is_install "$d"; then printf '%s' "$d"; return; fi
  fi
  # 2. The usual places.
  for d in "$PWD" "$PWD/$INSTALL_DIR" "$INSTALL_DIR" "${HOME:-/root}/$INSTALL_DIR" "${HOME:-/root}/gatherly" /root/gatherly /opt/gatherly /srv/gatherly; do
    if is_install "$d"; then (cd "$d" && pwd); return; fi
  done
}

EXISTING=$(find_install || true)

# ---------- update an existing installation ----------
update_existing() {
  info "Gatherly is already installed in $(pwd) — updating it with your current settings…"

  # Fresh compose files (installs made from a git checkout keep theirs: they come with the source).
  if [ ! -f Dockerfile ] && command -v curl > /dev/null; then
    local f changed=0
    for f in docker-compose.yml docker-compose.db.yml docker-compose.ports.yml; do
      if curl -fsSL "$RAW_URL/$f" -o "$f.new" 2>/dev/null; then
        if [ -f "$f" ] && cmp -s "$f" "$f.new"; then rm -f "$f.new"; else
          [ -f "$f" ] && cp -f "$f" "$f.bak"
          mv -f "$f.new" "$f"; changed=1
        fi
      else
        rm -f "$f.new"; warn "Couldn't download the latest $f — keeping the current one."
      fi
    done
    [ "$changed" = 1 ] && ok "Updated the compose files (the previous ones are kept as *.bak)"
  fi

  local tag before after port
  tag=$(grep -E '^FC_IMAGE_TAG=' .env | tail -1 | cut -d= -f2-); tag=${tag:-latest}
  port=$(grep -E '^FC_PORT=' .env | tail -1 | cut -d= -f2-); port=${port:-3000}
  before=$(docker image inspect "$IMAGE:$tag" --format '{{.Id}}' 2>/dev/null || true)

  info "Downloading the latest Gatherly ($IMAGE:$tag)…"
  if ! docker compose pull; then
    warn "Couldn't download the Gatherly image — it may still be publishing, or the registry is unreachable."
    printf '  Nothing was changed. Try again in a few minutes with the same command.\n'
    exit 1
  fi
  after=$(docker image inspect "$IMAGE:$tag" --format '{{.Id}}' 2>/dev/null || true)

  docker compose up -d --remove-orphans || die "Docker Compose couldn't start Gatherly — see the messages above (docker compose logs -f gatherly)."
  # The replaced image is no longer used by anything: free its disk space.
  if [ -n "$before" ] && [ "$before" != "$after" ]; then docker image rm "$before" > /dev/null 2>&1 || true; fi

  info "Waiting for Gatherly to start…"
  local _
  for _ in $(seq 1 90); do
    if curl -fsS "http://localhost:$port/api/health" > /dev/null 2>&1; then
      if [ -n "$before" ] && [ "$before" = "$after" ]; then
        printf '\n%s%s✓ Gatherly is already the newest version%s and running on http://localhost:%s\n\n' "$G" "$B" "$N" "$port"
      else
        printf '\n%s%s✓ Gatherly is updated%s and running on http://localhost:%s\n' "$G" "$B" "$N" "$port"
        printf '  Reload Gatherly in your browser (and close/reopen the phone app) to get the new version.\n\n'
      fi
      exit 0
    fi
    sleep 2
  done
  warn "Gatherly didn't report healthy within 3 minutes. Check the logs with: cd $(pwd) && docker compose logs -f gatherly"
  exit 1
}

if [ -n "$EXISTING" ]; then
  cd "$EXISTING"
  if [ "$RECONFIGURE" = 1 ]; then
    warn "Reconfiguring the existing installation in $(pwd) — your data stays, the settings are asked again."
  else
    [ "$DRY_RUN" = 1 ] && { ok "Found Gatherly in $(pwd) — a real run would update it."; exit 0; }
    update_existing
  fi
fi

# ---------- get the source ----------
if [ -n "$EXISTING" ]; then
  ok "Using Gatherly in $(pwd)"
elif [ -f docker-compose.yml ] && [ -f Dockerfile ] && grep -q gatherly docker-compose.yml 2>/dev/null; then
  ok "Using Gatherly in $(pwd)"
elif [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
  cd "$INSTALL_DIR" && ok "Using existing $(pwd)"
else
  # Only the compose files are needed: the app itself comes from the published image.
  command -v curl > /dev/null || die "curl is required to download Gatherly."
  info "Downloading Gatherly into ./$INSTALL_DIR"
  mkdir -p "$INSTALL_DIR" && cd "$INSTALL_DIR"
  for f in docker-compose.yml docker-compose.db.yml docker-compose.ports.yml; do
    curl -fsSL "$RAW_URL/$f" -o "$f" || die "Could not download $f from $RAW_URL."
  done
  ok "Downloaded the compose files to $(pwd)"
fi

# ---------- database ----------
choose DB_CHOICE "Which database should Gatherly use?" 1 \
  "Install a PostgreSQL database for me ${D}(separate container — recommended)${N}" \
  "Use my own PostgreSQL server ${D}(enter host and credentials)${N}" \
  "Embedded SQLite ${D}(single container, simplest — fine for small teams)${N}"

PG_USER= PG_PASS= PG_DB= FC_DATABASE_URL= FC_DB_PROVIDER= ADMINER=0
case "$DB_CHOICE" in
  1)
    FC_DB_PROVIDER=postgresql
    printf '\n%sNew PostgreSQL database%s %s(runs in the gatherly-db container, data in the gatherly-db volume)%s\n' "$B" "$N" "$D" "$N"
    ask PG_DB "Database name" "gatherly"
    ask PG_USER "Database user" "gatherly"
    while :; do
      ask_secret PG_PASS "Database password (leave empty to generate a strong one)"
      if [ -z "$PG_PASS" ]; then PG_PASS=$(randpw 28); ok "Generated a 28-character password (saved in .env)"; break; fi
      if [[ "$PG_PASS" =~ [[:space:]\'\"\$\`\\] ]] || [ ${#PG_PASS} -lt 8 ]; then warn "Use at least 8 characters, without spaces, quotes, \$, \` or backslashes."; continue; fi
      break
    done
    [[ "$PG_DB$PG_USER" =~ ^[A-Za-z0-9_]+$ ]] || die "Database name and user may only contain letters, numbers and underscores."
    FC_DATABASE_URL="postgresql://$(urlencode "$PG_USER"):$(urlencode "$PG_PASS")@db:5432/$(urlencode "$PG_DB")?schema=public"
    yesno "Also install Adminer (a web UI to browse the database)?" n && ADMINER=1
    ;;
  2)
    FC_DB_PROVIDER=postgresql
    printf '\n%sYour PostgreSQL server%s\n' "$B" "$N"
    printf '%s  The database must already exist, and the user needs permission to create tables in it.\n' "$D"
    printf '  If PostgreSQL runs on this same machine, use host %shost.docker.internal%s%s (not localhost).%s\n' "$N$B" "$N" "$D" "$N"
    while :; do
      ask X_HOST "Host" "host.docker.internal"
      ask X_PORT "Port" "5432"
      valid_port "$X_PORT" || { warn "Invalid port."; continue; }
      ask X_DB "Database name" "gatherly"
      ask X_USER "User" "gatherly"
      ask_secret X_PASS "Password"
      ask X_SSL "SSL mode (disable / require)" "disable"
      FC_DATABASE_URL="postgresql://$(urlencode "$X_USER"):$(urlencode "$X_PASS")@${X_HOST}:${X_PORT}/$(urlencode "$X_DB")?schema=public"
      [ "$X_SSL" = require ] && FC_DATABASE_URL="${FC_DATABASE_URL}&sslmode=require"

      if [ "$DRY_RUN" = 1 ]; then warn "Dry run — skipping connection test."; break; fi
      info "Testing the connection…"
      if docker run --rm --add-host=host.docker.internal:host-gateway -e PGPASSWORD="$X_PASS" -e PGSSLMODE="$X_SSL" postgres:16-alpine \
           psql -h "$X_HOST" -p "$X_PORT" -U "$X_USER" -d "$X_DB" -tAc 'select 1' > /tmp/fc-pgtest.log 2>&1; then
        ok "Connected to $X_HOST:$X_PORT/$X_DB as $X_USER"
        break
      fi
      warn "Connection failed: $(tail -n 2 /tmp/fc-pgtest.log | tr '\n' ' ')"
      choose RETRY "What now?" 1 "Re-enter the connection details" "Continue anyway" "Abort"
      [ "$RETRY" = 2 ] && break
      [ "$RETRY" = 3 ] && die "Installation aborted."
    done
    ;;
  3)
    FC_DB_PROVIDER=sqlite
    FC_DATABASE_URL="file:/app/data/gatherly.db"
    ok "SQLite file will be stored in the gatherly-data volume"
    ;;
esac

# ---------- ports & options ----------
printf '\n%sNetwork%s\n' "$B" "$N"
while :; do ask FC_PORT "Port for the Gatherly dashboard" "3000"; valid_port "$FC_PORT" && break; warn "Invalid port."; done

FC_FORM_PORTS=
if yesno "Give every form its own dedicated port (for Cloudflare Tunnel / reverse proxies)?" y; then
  while :; do
    ask FC_FORM_PORTS "Port range for forms" "4001-4050"
    if [[ "$FC_FORM_PORTS" =~ ^([0-9]+)-([0-9]+)$ ]] && [ "${BASH_REMATCH[1]}" -ge 1024 ] && [ "${BASH_REMATCH[2]}" -le 65535 ] && [ "${BASH_REMATCH[2]}" -ge "${BASH_REMATCH[1]}" ]; then
      [ "$FC_PORT" -ge "${BASH_REMATCH[1]}" ] && [ "$FC_PORT" -le "${BASH_REMATCH[2]}" ] && { warn "The range must not include the dashboard port $FC_PORT."; continue; }
      break
    fi
    warn "Use the form START-END, e.g. 4001-4050 (ports 1024–65535)."
  done
fi

FC_SEED_DEMO=false
yesno "Load the 4 demo forms with sample responses?" y && FC_SEED_DEMO=true

# ---------- summary ----------
COMPOSE_FILES="docker-compose.yml"
[ "$DB_CHOICE" = 1 ] && COMPOSE_FILES="$COMPOSE_FILES:docker-compose.db.yml"
[ -n "$FC_FORM_PORTS" ] && COMPOSE_FILES="$COMPOSE_FILES:docker-compose.ports.yml"
DB_LABEL=$([ "$DB_CHOICE" = 1 ] && echo "Bundled PostgreSQL ($PG_USER@db/$PG_DB)" || { [ "$DB_CHOICE" = 2 ] && echo "Your PostgreSQL ($X_USER@$X_HOST:$X_PORT/$X_DB)" || echo "Embedded SQLite"; })

printf '\n%sSummary%s\n' "$B" "$N"
printf '  Database    %s\n' "$DB_LABEL"
printf '  Dashboard   http://localhost:%s\n' "$FC_PORT"
printf '  Form ports  %s\n' "${FC_FORM_PORTS:-disabled}"
printf '  Demo data   %s\n' "$FC_SEED_DEMO"
[ "$ADMINER" = 1 ] && printf '  Adminer     http://localhost:8080\n'
echo
yesno "Write this configuration and start Gatherly?" y || die "Installation aborted — nothing was changed."

# ---------- write .env ----------
# Keep unrelated lines (e.g. local development settings); replace the installer's keys.
TMP=$(mktemp)
if [ -f .env ]; then
  cp .env ".env.bak.$(date +%Y%m%d%H%M%S)"
  grep -vE '^(# Gatherly installer|FC_|POSTGRES_|COMPOSE_FILE=|COMPOSE_PATH_SEPARATOR=|COMPOSE_PROFILES=)' .env > "$TMP" || true
fi
{
  cat "$TMP"
  echo "# Gatherly installer — $(date -u +%Y-%m-%dT%H:%M:%SZ). Re-run ./install.sh to change."
  echo "COMPOSE_FILE=$COMPOSE_FILES"
  echo "COMPOSE_PATH_SEPARATOR=:"
  [ "$ADMINER" = 1 ] && echo "COMPOSE_PROFILES=tools"
  echo "FC_DB_PROVIDER=$FC_DB_PROVIDER"
  # Published image (one image for every database engine); pin a release with e.g. 1.0.0.
  echo "FC_IMAGE_TAG=latest"
  echo "FC_DATABASE_URL='$FC_DATABASE_URL'"
  echo "FC_PORT=$FC_PORT"
  echo "FC_FORM_PORTS=$FC_FORM_PORTS"
  echo "FC_SEED_DEMO=$FC_SEED_DEMO"
  if [ "$DB_CHOICE" = 1 ]; then
    echo "POSTGRES_DB=$PG_DB"
    echo "POSTGRES_USER=$PG_USER"
    echo "POSTGRES_PASSWORD='$PG_PASS'"
  fi
} > .env
rm -f "$TMP"
chmod 600 .env 2>/dev/null || true
ok "Saved configuration to $(pwd)/.env (readable only by you)"

if [ "$DRY_RUN" = 1 ]; then warn "Dry run — not starting Docker."; exit 0; fi

# ---------- start ----------
info "Pulling $IMAGE and starting Gatherly…"
if ! docker compose pull; then
  warn "Couldn't download the Gatherly image ($IMAGE)."
  printf '  This usually means the image is still being published or the registry is unreachable.
'
  printf '  Your settings are saved — once the image is available, run:

'
  printf '    %scd %s && docker compose pull && docker compose up -d%s

' "$B" "$(pwd)" "$N"
  exit 1
fi
docker compose up -d || die "Docker Compose couldn't start Gatherly — see the messages above (docker compose logs -f gatherly)."

info "Waiting for Gatherly to become healthy…"
for _ in $(seq 1 90); do
  if curl -fsS "http://localhost:$FC_PORT/api/health" > /dev/null 2>&1; then
    printf '\n%s%s✓ Gatherly is running!%s\n\n' "$G" "$B" "$N"
    printf '  Open %shttp://localhost:%s%s and create your admin account.\n' "$B" "$FC_PORT" "$N"
    printf '  Settings and database credentials are in %s/.env\n' "$(pwd)"
    printf '  Logs: docker compose logs -f   ·   Stop: docker compose down   ·   Update: run the same command again (from any folder)   ·   Reconfigure: add --reconfigure\n\n'
    exit 0
  fi
  sleep 2
done
warn "Gatherly didn't report healthy within 3 minutes. Check the logs with: docker compose logs -f gatherly"
exit 1

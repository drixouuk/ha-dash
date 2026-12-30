#!/usr/bin/env bash
#
# Construit le dashboard, publie la configuration de la maison dans Home Assistant
# (stockage protégé par la connexion), puis le dashboard dans /config/www/<dossier>,
# servi sur /local/<dossier>/.
#
# Usage :
#   HA_HOST=192.0.2.10 npm run deploy
#
# Aucune adresse n'est codée en dur. Les variables se passent dans l'environnement ou
# dans `.env.deploy.local` (ignoré par git) ; elles sont décrites dans .env.example.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
if [[ -f .env.deploy.local ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env.deploy.local
  set +a
fi

if [[ -z "${HA_HOST:-}" ]]; then
  cat >&2 <<'MESSAGE'
ERREUR : HA_HOST n'est pas défini (aucune adresse par défaut n'est codée en dur).

    HA_HOST=192.0.2.10 npm run deploy

Voir .env.example pour toutes les variables, et docs/ADAPTER.md §Déploiement.
MESSAGE
  exit 1
fi
# Sans configuration, le dashboard publié n'afficherait qu'un message d'erreur.
if [[ ! -f src/config.local.ts ]]; then
  cat >&2 <<'MESSAGE'
ERREUR : src/config.local.ts est absent (configuration réelle de la maison, non versionnée).

    cp src/config.example.ts src/config.local.ts
    $EDITOR src/config.local.ts

Voir docs/ADAPTER.md pour la liste complète des éléments à adapter.
MESSAGE
  exit 1
fi

HA_USER="${HA_USER:-root}"
HA_PORT="${HA_PORT:-8123}"
FOLDER="${HA_DASH_FOLDER:-dashboard}"
WWW="${HA_WWW:-/config/www}"
if [[ ! "$FOLDER" =~ ^[A-Za-z0-9_-]+$ ]]; then
  echo "ERREUR : HA_DASH_FOLDER ne doit contenir que des lettres, chiffres, « - » et « _ »." >&2
  exit 1
fi

# Exécute sur la machine Home Assistant le script sh reçu sur l'entrée standard.
# HA_SHELL remplace SSH quand il n'y a pas d'accès direct (agent d'hyperviseur, etc.).
distant() {
  if [[ -n "${HA_SHELL:-}" ]]; then
    bash -c "$HA_SHELL"
  else
    ssh -F /dev/null -o UserKnownHostsFile=/dev/null -o StrictHostKeyChecking=no -o LogLevel=ERROR \
      -o ConnectTimeout=15 -o BatchMode=yes ${HA_KEY:+-i "$HA_KEY"} "${HA_USER}@${HA_HOST}" sh
  fi
}

# Vite grave les variables VITE_* dans le bundle, servi sans authentification : on les
# force à vide. Le dashboard hérite de la session Home Assistant ou affiche son formulaire.
echo "==> Build"
VITE_HA_URL="" VITE_HA_TOKEN="" npm run build
node scripts/verifier-bundle.mjs dist

echo "==> Configuration de la maison → Home Assistant"
if [[ -n "${HA_CONFIG_CMD:-}" || -n "${HA_TOKEN:-}" ]]; then
  HA_URL="${HA_URL:-http://${HA_HOST}:${HA_PORT}}" node scripts/publier-config.mjs
else
  echo "    ignorée : ni HA_TOKEN ni HA_CONFIG_CMD. À faire au premier déploiement et après"
  echo "    chaque changement de src/config.local.ts (npm run publish-config)."
fi

echo "==> Publication dans ${WWW}/${FOLDER}"
# L'archive voyage en base64 par morceaux (une ligne de commande est souvent limitée à
# ~128 Ko), dans un dossier d'attente. Le dossier en service n'est remplacé qu'une fois
# l'archive complète et vérifiée ; les fichiers de l'ancienne version disparaissent.
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
tar -C dist -czf "$TMP/dist.tgz" .
SOMME="$(md5sum "$TMP/dist.tgz" | cut -d' ' -f1)"
base64 -w0 "$TMP/dist.tgz" | split -b "${HA_CHUNK:-40000}" -d -a 4 - "$TMP/part."
ATTENTE="${WWW}/.${FOLDER}.attente"
printf 'set -e\nrm -rf %q\nmkdir -p %q\n' "$ATTENTE" "$ATTENTE" | distant
envoyer() { printf "printf '%%s' '%s' > %q\n" "$(cat "$1")" "$ATTENTE/$(basename "$1")" | distant >/dev/null; }
# Quatre envois à la fois : chaque morceau a son fichier, la somme de contrôle fait foi ensuite.
en_cours=0
for part in "$TMP"/part.*; do
  envoyer "$part" &
  en_cours=$((en_cours + 1))
  if ((en_cours >= 4)); then wait -n; en_cours=$((en_cours - 1)); fi
done
wait
distant <<FIN
set -e
cd "$ATTENTE"
cat part.* | base64 -d > dist.tgz
[ "\$(md5sum dist.tgz | cut -d' ' -f1)" = "$SOMME" ] || { echo "Archive incomplète, rien n'a été remplacé." >&2; exit 1; }
mkdir neuf && tar -xzf dist.tgz -C neuf
rm -rf "$ATTENTE/ancien"
[ ! -d "$WWW/$FOLDER" ] || mv "$WWW/$FOLDER" ancien
mv neuf "$WWW/$FOLDER"
cd / && rm -rf "$ATTENTE"
FIN

echo "==> Vérification"
BASE="http://${HA_HOST}:${HA_PORT}/local/${FOLDER}"
echec=0
while IFS= read -r f; do
  servi="$(curl -s "${BASE}/${f}?v=${SOMME}" | md5sum | cut -d' ' -f1)"
  if [[ "$servi" != "$(md5sum "dist/$f" | cut -d' ' -f1)" ]]; then echo "    différent ou absent : $f" >&2; echec=1; fi
done < <(cd dist && find . -type f | sed 's|^\./||')
[[ "$echec" == 0 ]] || { echo "ÉCHEC : les fichiers servis ne sont pas ceux du build." >&2; exit 1; }
echo "    $(find dist -type f | wc -l) fichiers servis, identiques au build."
echo
echo "Dashboard : ${BASE}/index.html"
if [[ -n "${HA_PUBLIC_URL:-}" ]]; then
  echo "Public    : ${HA_PUBLIC_URL%/}/local/${FOLDER}/index.html"
fi

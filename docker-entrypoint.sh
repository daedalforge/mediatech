#!/bin/sh
set -eu

mkdir -p /data

# Le volume Fly est monté en root : on le rend accessible à l'utilisateur node.
if [ "$(id -u)" = "0" ]; then
  chown node:node /data
  exec gosu node "$@"
fi

exec "$@"

#!/bin/sh
# Render the nginx config with the control plane URL, then run nginx in the foreground.
set -eu

: "${EC_CTRLPLANE_URL:?EC_CTRLPLANE_URL must be set}"
EC_CTRLPLANE_URL="${EC_CTRLPLANE_URL%/}"
export EC_CTRLPLANE_URL

envsubst '${EC_CTRLPLANE_URL}' < /etc/nginx/nginx.conf.template > /tmp/nginx.conf
exec nginx -e stderr -c /tmp/nginx.conf -g 'daemon off;'

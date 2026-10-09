#!/bin/sh
set -eu
# Match the shared group used by the existing workstations without editing them.
groupmod -g 1000 -o labshare
usermod -u 1000 -o -g labshare labshare
attempt=0
until [ -f /run/share-password ]; do
  attempt=$((attempt + 1))
  [ "$attempt" -lt 60 ] || exit 1
  sleep 1
done
IFS= read -r share_password < /run/share-password
rm /run/share-password
printf '%s\n%s\n' "$share_password" "$share_password" | smbpasswd -s -a labshare >/dev/null
unset share_password
chown 1000:1000 /shared
chmod 2770 /shared
exec smbd --foreground --no-process-group --debug-stdout

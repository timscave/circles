#!/usr/bin/env bash
# Opens the packages of desktop/out on a clean Ubuntu 24.04 container, on a virtual display and with
# no network: the .deb with only what it declares, and the AppImage as it is.
#
#   desktop/scripts/package-smoke.sh
#
# Needs docker, the packages, desktop/node_modules and this machine's Node, which drives the app.
set -euo pipefail

case "${1:-}" in
  '')
    desktop="$(cd "$(dirname "$0")/.." && pwd)"
    image="public.ecr.aws/docker/library/ubuntu:24.04"
    # A shared runner is sometimes refused for a while.
    for wait in 15 45 90 -; do
      docker pull -q "$image" >/dev/null && break
      [ "$wait" = - ] && { echo "could not pull $image" >&2; exit 1; }
      sleep "$wait"
    done
    name="circles-package-smoke-$$"
    trap 'docker rm -f "$name" >/dev/null 2>&1' EXIT
    # What a container refuses and a computer does not: mounting the AppImage, and the user
    # namespaces of Chromium's sandbox.
    docker run --detach --init --shm-size=1g --name "$name" \
      --device /dev/fuse --cap-add SYS_ADMIN \
      --security-opt seccomp=unconfined --security-opt apparmor=unconfined \
      -v "$desktop:/desktop:ro" -v "$(node -p 'process.execPath'):/usr/local/bin/node:ro" \
      "$image" sleep infinity >/dev/null
    inside() { docker exec "$name" /desktop/scripts/package-smoke.sh "$@"; }
    # Installing needs the network. The apps then open without one.
    inside --install
    docker network disconnect bridge "$name"
    inside --entry
    inside --deb &
    deb=$!
    inside --appimage
    wait "$deb"
    ;;
  --install)
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -qq
    # The display, libatomic1 for Node, and fuse3, which an Ubuntu desktop has. The app's libraries
    # come from what the .deb declares.
    apt-get install -y -qq --no-install-recommends xvfb xauth libatomic1 fuse3 desktop-file-utils \
      /desktop/out/*.deb >/dev/null
    useradd --create-home tester
    ;;
  --entry)
    # What GNOME, KDE and the launchers of Hyprland read.
    entry=/usr/share/applications/circles-desktop.desktop
    desktop-file-validate "$entry"
    for line in Name=Circles Icon=circles-desktop StartupWMClass=circles-desktop \
      'Categories=Office;ContactManagement;'; do
      grep -qxF "$line" "$entry" || { echo "$entry has no $line" >&2; cat "$entry"; exit 1; }
    done
    for size in 16 32 48 64 128 256 512; do
      test -s "/usr/share/icons/hicolor/${size}x${size}/apps/circles-desktop.png"
    done
    # An agent runs this one.
    [ "$(readlink -f /usr/bin/circles)" = /opt/Circles/resources/bin/circles ]
    echo "smoke: the menu has Circles and its icon, and circles is on the PATH"
    ;;
  --deb | --appimage)
    [ "$(ls /sys/class/net)" = lo ] || { echo "there is a network" >&2; exit 1; }
    if [ "$1" = --deb ]; then
      app=/opt/Circles/circles-desktop
      export CIRCLES_BINARY=/usr/bin/circles
      display=98
    else
      app="$(echo /desktop/out/*.AppImage)"
      display=99
    fi
    export CIRCLES_APP="$app" CIRCLES_SMOKE_DISPLAY=1
    # Bash, for its pipefail: the lines of the two packages come mixed.
    su tester -c "bash -o pipefail -c 'xvfb-run -n $display node /desktop/scripts/smoke.mjs 2>&1 | sed s/^/${1#--}:\ /'"
    ;;
  *)
    echo "usage: desktop/scripts/package-smoke.sh" >&2
    exit 2
    ;;
esac

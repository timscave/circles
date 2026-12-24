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
    # A registry sometimes refuses a shared runner for a while. Both have the official image.
    for wait in 15 45 90 -; do
      for image in public.ecr.aws/docker/library/ubuntu:24.04 mirror.gcr.io/library/ubuntu:24.04; do
        docker pull -q "$image" >/dev/null && break 2
      done
      [ "$wait" = - ] && { echo "no registry gives the image of Ubuntu" >&2; exit 1; }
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
    inside() {
      docker exec -e CIRCLES_REQUIRE_TIME_BUDGETS "$name" /desktop/scripts/package-smoke.sh "$@"
    }
    # Installing needs the network. The apps then open without one.
    inside --install
    docker network disconnect bridge "$name"
    inside --entry
    # One after the other: the start of each is measured.
    inside --deb
    inside --appimage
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
    else
      app="$(echo /desktop/out/*.AppImage)"
    fi
    export CIRCLES_APP="$app" CIRCLES_SMOKE_DISPLAY=1
    # Bash, for its pipefail.
    su tester -c "bash -o pipefail -c 'xvfb-run -a node /desktop/scripts/smoke.mjs 2>&1 | sed s/^/${1#--}:\ /'"
    ;;
  *)
    echo "usage: desktop/scripts/package-smoke.sh" >&2
    exit 2
    ;;
esac

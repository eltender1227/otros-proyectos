#!/bin/bash
# Baja la base: Ubuntu 24.04 mínimo con kernel, Wi-Fi, sonido y pantalla. Uso (como root): 1-base.sh CARPETA
# Con RASPBERRY=1, la de ARM64 para Raspberry Pi 4 (en una PC hace falta qemu-user-static).
set -e
cd "$1"
if [ -n "${RASPBERRY:-}" ]; then
  sitio=http://ports.ubuntu.com/ubuntu-ports seguridad=$sitio arq=arm64
  kernel=$(curl -fsS $sitio/dists/noble-updates/main/binary-arm64/Packages.xz | xz -dc | sed -n '/^Package: linux-image-raspi$/,/^$/s/^Depends: \(linux-image-[^, ]*\).*/\1/p')
  propio=$kernel,linux-firmware-raspi,systemd-boot-efi,systemd-timesyncd # sin reloj propio: la hora la trae de internet
else
  sitio=http://archive.ubuntu.com/ubuntu seguridad=http://security.ubuntu.com/ubuntu arq=amd64
  propio=linux-image-generic-hwe-24.04,firmware-sof-signed,xserver-xorg-video-vesa,grub-pc-bin,grub-common,grub2-common,grub-efi-amd64-signed,shim-signed
fi
rm -rf root
mmdebstrap --mode=root --architectures=$arq --variant=minbase --format=directory \
 --aptopt='Acquire::Languages "none"' --aptopt='APT::Install-Recommends "false"' \
 --dpkgopt='path-exclude=/usr/share/man/*' --dpkgopt='path-exclude=/usr/share/doc/*' --dpkgopt='path-include=/usr/share/doc/*/copyright' \
 --dpkgopt='path-exclude=/usr/share/locale/*' --dpkgopt='path-include=/usr/share/locale/es/*' \
 --include=$propio,initramfs-tools,systemd-sysv,udev,dbus,dbus-user-session,libpam-systemd,kmod,zstd,ca-certificates,tzdata,\
network-manager,wpasupplicant,wireless-regdb,iproute2,hostapd,iw,dnsmasq-base,\
xserver-xorg-core,xserver-xorg-legacy,xserver-xorg-input-libinput,xserver-xorg-video-fbdev,xinit,x11-xserver-utils,openbox,\
libgl1-mesa-dri,libgbm1,libegl1,libgtk-3-0t64,libnss3,libasound2t64,libxss1,libxtst6,libnotify4,libsecret-1-0,\
pulseaudio,pulseaudio-module-bluetooth,bluez,alsa-utils,fonts-dejavu-core,fonts-noto-color-emoji,plymouth,plymouth-label,xdg-user-dirs,\
xterm,eject,ffmpeg,python3-tk,python3-pil.imagetk,python3-mutagen,python3-psutil,\
fdisk,e2fsprogs \
 noble root "deb $sitio noble main universe restricted multiverse" "deb $sitio noble-updates main universe restricted multiverse" "deb $seguridad noble-security main universe restricted multiverse"
echo BASE LISTA; du -sh root root/usr/lib/firmware root/usr/lib/modules

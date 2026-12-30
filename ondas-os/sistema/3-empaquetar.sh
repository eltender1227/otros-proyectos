#!/bin/bash
# Comprime sonara-os.img. Uso: 3-empaquetar.sh CARPETA usb          -> Sonara-OS-usb.img.xz (para Rufus)
#                             3-empaquetar.sh CARPETA virtualbox   -> Sonara-OS-VirtualBox.7z (imagen hecha con VIRTUAL=1)
# Necesita: qemu-utils, virtualbox, 7zip y xz-utils
set -euo pipefail
cd "$1"
if [ "$2" = usb ]; then xz -T0 -6 -kc sonara-os.img > Sonara-OS-usb.img.xz; exit; fi

# la máquina ya armada: se descomprime y se abre «Sonara OS.vbox»
export VBOX_USER_HOME=$PWD/vbox; rm -rf vbox va.qcow2 Sonara-OS-VirtualBox.7z; mkdir vbox
vb() { VBoxManage -q "$@" > /dev/null; }
vb createvm --name "Sonara OS" --ostype Ubuntu_64 --basefolder "$PWD/vbox" --register
qemu-img create -q -f qcow2 -b sonara-os.img -F raw va.qcow2 8G
qemu-img convert -f qcow2 -O vdi va.qcow2 "vbox/Sonara OS/Sonara OS.vdi"; rm va.qcow2
vb modifyvm "Sonara OS" --cpus 2 --memory 2048 --vram 64 --graphicscontroller vmsvga --ioapic on --rtcuseutc on --mouse usbtablet --usbxhci on \
  --nic1 nat --nictype1 82540EM --audio-driver default --audio-enabled on --audiocontroller hda --audioout on --boot1 disk --boot2 none --boot3 none
vb storagectl "Sonara OS" --name SATA --add sata --portcount 1 --bootable on
vb storageattach "Sonara OS" --storagectl SATA --port 0 --device 0 --type hdd --medium "$PWD/vbox/Sonara OS/Sonara OS.vdi"
vb unregistervm "Sonara OS"
rm -rf "vbox/Sonara OS/"{Logs,*.vbox-prev}
(cd vbox && 7z a -bso0 -bsp0 -t7z -mx=5 -mmt=4 ../Sonara-OS-VirtualBox.7z "Sonara OS")
ls -l Sonara-OS-VirtualBox.7z

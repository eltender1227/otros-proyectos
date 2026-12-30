#!/bin/bash
# Convierte la base de 1-base.sh en un disco que arranca. Uso (como root): 2-imagen.sh CARPETA ELECTRON_LINUX
# Deja CARPETA/sonara-os.img. Con VIRTUAL=1 no lleva los controladores de equipos reales (para VirtualBox).
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); cd "$1"; electron=$(realpath "$2")
base=$PWD; root=$PWD/root; img=$PWD/sonara-os.img
node "$aqui/app/armar.js" "$PWD/app" > /dev/null

# ---------- app ----------
rm -rf "$root/opt/sonara"; mkdir -p "$root/opt/sonara/resources"
cp -r "$electron"/. "$root/opt/sonara/"
rm -f "$root/opt/sonara/resources/default_app.asar"
find "$root/opt/sonara/locales" -type f ! -name 'es*.pak' ! -name 'en-US.pak' -delete
cp -r "$PWD/app" "$root/opt/sonara/resources/app"
mv "$root/opt/sonara/electron" "$root/opt/sonara/sonara"
chown -R 0:0 "$root/opt/sonara"; chmod -R go-w "$root/opt/sonara"; chmod 4755 "$root/opt/sonara/chrome-sandbox"

# ---------- archivos del sistema ----------
cp -r --no-preserve=ownership "$aqui/archivos"/. "$root/"
echo sonara > "$root/etc/hostname"; printf '127.0.0.1 localhost\n127.0.1.1 sonara\n' > "$root/etc/hosts"
: > "$root/etc/machine-id"
dentro() { chroot "$root" "$@"; }
trap 'umount -q "$root"/{sys,proc,dev} 2>/dev/null || true' EXIT
mount --bind /dev "$root/dev"; mount -t proc proc "$root/proc"; mount -t sysfs sys "$root/sys"
# controladores de servidores y de equipos que no son PC: no hacen falta para un reproductor
cd "$root/usr/lib/firmware"
rm -rf nvidia mellanox qcom qed netronome dpaa2 cxgb4 cxgb3 bnx2x liquidio asihpi phanfw* intel/{ipu,qat,vpu,ice,avs}* amlogic arm meson mediatek/mt8* mediatek/sof* imx nxp ti-connectivity ath11k/{IPQ,QCN,WCN6750}* ath12k/QCN* vxge ql2* qlogic
rm -rf mrvl/prestera
# Wi-Fi de Intel: de cada tarjeta, las dos versiones más nuevas
( cd intel/iwlwifi; ls *.ucode.zst | sed -E 's/-c?[0-9]+\.ucode\.zst$//' | sort -u | while read -r card; do
    ls | grep -E "^$card-c?[0-9]+\.ucode\.zst$" | sort -V | head -n -2 | xargs -r rm -f; done )
find -L . -type l -delete # enlaces a lo que se quitó
# módulos de redes de servidor, almacenamiento de empresa y sistemas de archivos que no se usan
for k in "$root"/usr/lib/modules/*/; do ( cd "$k/kernel"
  rm -rf drivers/{infiniband,staging,iio,comedi,isdn,atm,scsi/{lpfc,qla2xxx,qla4xxx,bfa,be2iscsi,bnx2i,bnx2fc,qedf,qedi,mpi3mr,megaraid,smartpqi,elx},media/{pci,platform},accel,fpga,most,ntb} \
    drivers/net/ethernet/{mellanox,chelsio,qlogic,netronome,cavium,emulex,brocade,sfc,pensando,fungible,microsoft,amazon,google,huawei,marvell/prestera,marvell/octeon*} \
    fs/{ocfs2,gfs2,ceph,btrfs,xfs,jfs,reiserfs,bcachefs,afs,orangefs,f2fs,nilfs2,ubifs,coda,dlm} net/{sctp,tipc,rds,openvswitch,ceph,batman-adv} )
  dentro depmod "$(basename "$k")"
done
cd "$base"
dentro id sonara > /dev/null 2>&1 || dentro useradd -m -s /usr/sbin/nologin -G audio,video,input,render sonara
dentro passwd -l root > /dev/null
mkdir -p "$root/home/sonara/"{Música,Videos,.config} "$root/media"
printf 'XDG_MUSIC_DIR="$HOME/Música"\nXDG_VIDEOS_DIR="$HOME/Videos"\n' > "$root/home/sonara/.config/user-dirs.dirs"
dentro chown -R sonara:sonara /home/sonara
dentro systemctl -q enable sonara.service sonara-apagar.path sonara-reiniciar.path sonara-practica.service NetworkManager.service
dentro systemctl -q disable hostapd.service 2>/dev/null || true
dentro systemctl -q mask hostapd.service getty@tty1.service NetworkManager-wait-online.service apt-daily.timer apt-daily-upgrade.timer
dentro systemctl -q set-default graphical.target
dentro plymouth-set-default-theme sonara 2>/dev/null || dentro update-alternatives --install /usr/share/plymouth/themes/default.plymouth default.plymouth /usr/share/plymouth/themes/sonara/sonara.plymouth 200 > /dev/null
# al encender solo hace falta leer el disco (SATA, NVMe, USB, tarjeta o virtual), el teclado y la pantalla básica
printf 'MODULES=list\nFSTYPE=ext4\n' > "$root/etc/initramfs-tools/conf.d/sonara"; rm -f "$root/etc/initramfs-tools/conf.d/splash"
printf '%s\n' ahci ata_piix ata_generic pata_acpi nvme vmd sd_mod usb_storage uas xhci_pci ehci_pci ohci_pci uhci_hcd sdhci_pci sdhci_acpi mmc_block \
  virtio_pci virtio_blk virtio_scsi mptspi ext4 usbhid hid_generic bochs vmwgfx virtio_gpu > "$root/etc/initramfs-tools/modules"
dentro update-initramfs -u
rm -rf "$root"/var/lib/apt/lists/* "$root"/var/cache/apt/*.bin "$root"/usr/share/icons/{Humanity*,ubuntu-mono*} "$root"/usr/share/icons/Adwaita/*x* "$root"/boot/System.map-* "$root"/etc/resolv.conf
ln -s /run/NetworkManager/resolv.conf "$root/etc/resolv.conf"
umount "$root"/{sys,proc,dev}

# ---------- disco: arranque BIOS + UEFI (con Secure Boot) + sistema ----------
# Cada partición se crea en su archivo y se copia a su lugar: así no hacen falta discos virtuales.
trap - EXIT
cat > boot.cfg <<'CFG'
set timeout=0
set default=0
search --no-floppy --label SONARA --set=root
menuentry "Sonara OS" {
  linux /boot/vmlinuz root=LABEL=SONARA ro quiet splash loglevel=2 vt.global_cursor_default=0 systemd.show_status=false EXTRA
  initrd /boot/initrd.img
}
CFG
sed -i "s| EXTRA|${EXTRA:+ $EXTRA}|" boot.cfg
mkdir -p "$root/boot/grub"; cp boot.cfg "$root/boot/grub/grub.cfg"
if [ -n "${VIRTUAL:-}" ]; then # se apartan y al final vuelven a la base
  rm -rf aparte; mkdir aparte; mv "$root/usr/lib/firmware" aparte/
  trap 'rm -rf "$root/usr/lib/firmware"; mv aparte/firmware "$root/usr/lib/"; rmdir aparte' EXIT
  mkdir "$root/usr/lib/firmware"; cp -a aparte/firmware/regulatory.db* "$root/usr/lib/firmware/"
fi
size=$(($(du -sm "$root" | cut -f1) * 115 / 100 + 300))
rm -f "$img" p2.img p3.img
truncate -s 64M p2.img; mkfs.vfat -F 32 -n SONARA-EFI p2.img > /dev/null
mmd -i p2.img ::/EFI ::/EFI/BOOT ::/EFI/ubuntu
mcopy -i p2.img "$root/usr/lib/shim/shimx64.efi.signed.latest" ::/EFI/BOOT/BOOTX64.EFI
mcopy -i p2.img "$root/usr/lib/grub/x86_64-efi-signed/grubx64.efi.signed" ::/EFI/BOOT/grubx64.efi
mcopy -i p2.img "$root/usr/lib/shim/mmx64.efi" ::/EFI/BOOT/mmx64.efi
mcopy -i p2.img boot.cfg ::/EFI/ubuntu/grub.cfg
truncate -s ${size}M p3.img; mkfs.ext4 -q -L SONARA -m 1 -d "$root" p3.img
truncate -s $((size + 68))M "$img"
sgdisk -n1:2048:+1M -t1:ef02 -n2:4096:+64M -t2:ef00 -c2:EFI -n3:135168:+${size}M -t3:8300 -c3:SONARA "$img" > /dev/null
dd if=p2.img of="$img" bs=512 seek=4096 conv=notrunc,sparse status=none
dd if=p3.img of="$img" bs=1M seek=66 conv=notrunc,sparse status=none
rm p2.img p3.img

# arranque BIOS: lo mismo que hace grub-bios-setup, con la segunda parte en el sector 2048
grub-mkimage -d "$root/usr/lib/grub/i386-pc" -O i386-pc -o core.img -p '(hd0,gpt3)/boot/grub' \
  biosdisk part_gpt ext2 normal linux search search_label echo all_video gzio
python3 - "$root/usr/lib/grub/i386-pc/boot.img" core.img "$img" <<'PY'
import struct, sys
boot, core = bytearray(open(sys.argv[1], 'rb').read()), bytearray(open(sys.argv[2], 'rb').read())
assert len(boot) == 512 and len(core) < 1024 * 1024
boot[0x5c:0x64] = struct.pack('<Q', 2048)
core[500:508] = struct.pack('<Q', 2049)
with open(sys.argv[3], 'r+b') as disk:
    old = disk.read(512)
    disk.seek(0); disk.write(boot[:440] + old[440:])
    disk.seek(2048 * 512); disk.write(core)
PY
echo "Listo: $img ($(du -m "$img" | cut -f1) MB)"

#!/bin/bash
# Convierte la base de 1-base.sh en un ISO que arranca e instala. Uso (como root): 2-imagen.sh CARPETA ELECTRON_LINUX YTLOADER
# YTLOADER: carpeta con el código de YTLoader. Deja CARPETA/Sonara-OS.iso.
# Con RASPBERRY=1 (y la base de RASPBERRY=1) deja Sonara-Box-Raspberry-Pi-4.img; ELECTRON_LINUX es el de arm64. Sigue en 4-raspberry.sh.
# Con VIRTUAL=1 deja Sonara-OS-VirtualBox.iso, más liviano: sin los controladores de equipos reales.
set -euo pipefail
aqui=$(cd "$(dirname "$0")" && pwd); cd "$1"; electron=$(realpath "$2") ytloader=$(realpath "$3")
base=$PWD; root=$PWD/root; iso=$PWD/Sonara-OS${VIRTUAL:+-VirtualBox}.iso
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
# sin esto el sonido se corta en máquinas virtuales: su reloj no es exacto
sed -i 's/^load-module module-udev-detect$/load-module module-udev-detect tsched=0/' "$root/etc/pulse/default.pa"
grep -q 'udev-detect tsched=0' "$root/etc/pulse/default.pa"

# ---------- letras de otros idiomas: chino, japonés, coreano, árabe, tailandés, hindi… (Noto Sans; sin esto salen cuadritos) ----------
letras="$root/usr/share/fonts/letras"
if [ ! -s "$letras/NotoSansCJK-Bold.ttc" ]; then
  rm -rf "$letras" fuentes; mkdir -p "$letras" fuentes
  ( cd fuentes; apt-get -q download fonts-noto-cjk fonts-noto-core 2> /dev/null
    for d in *.deb; do dpkg-deb --fsys-tarfile "$d" | tar -x --strip-components=6 -C "$letras" --wildcards --no-same-owner \
      '*/NotoSansCJK-Regular.ttc' '*/NotoSansCJK-Bold.ttc' '*/NotoSans*-Regular.ttf' '*/NotoSans*-Bold.ttf' 2> /dev/null || true; done )
  rm -rf fuentes
fi
[ "$(ls "$letras" | wc -l)" -gt 150 ] && [ -s "$letras/NotoSansCJK-Regular.ttc" ] && [ -s "$letras/NotoSansCJK-Bold.ttc" ]
if [ -z "${RASPBERRY:-}" ]; then
# ---------- la lista de drivers de Ubuntu, para que sonara-drivers sepa qué le falta a cada equipo ----------
pk=$(awk '/^Package:/{p=$2} /^Version:/{print p"="$2}' "$root/var/lib/dpkg/status" | grep -E '^(linux-firmware-|firmware-sof-signed|linux-modules-[0-9])' | grep -Ev 'mellanox|netronome|prestera|qlogic')
if [ "$pk" != "$(cat drivers.pk 2> /dev/null)" ] || [ ! -s drivers.json.xz ]; then
  rm -rf catalogo; mkdir catalogo
  ( cd catalogo; xargs -P4 -n1 apt-get -q download <<< "$pk" 2> /dev/null )
  python3 "$aqui/3-catalogo.py" catalogo drivers.json.xz; rm -rf catalogo; echo "$pk" > drivers.pk
fi
mkdir -p "$root/usr/share/sonara"; cp drivers.json.xz "$root/usr/share/sonara/"
fi
dentro() { chroot "$root" "$@"; }
trap 'umount -q "$root"/{sys,proc,dev} 2>/dev/null || true' EXIT
mount --bind /dev "$root/dev"; mount -t proc proc "$root/proc"; mount -t sysfs sys "$root/sys"
if [ -z "${RASPBERRY:-}" ]; then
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
else . "$aqui/4-raspberry.sh" piezas; fi
cd "$base"
dentro id sonara > /dev/null 2>&1 || dentro useradd -m -s /usr/sbin/nologin -G audio,video,input,render sonara
dentro passwd -l root > /dev/null
# YTLoader va en la carpeta del usuario porque guarda su configuración al lado
y="$root/home/sonara/.local/share/YTLoader"; rm -rf "$y"; mkdir -p "$y"
cp -r "$ytloader"/{YTLoader.pyw,ytl_mds,idiomas,temas,listas,juego,banner.png,icon.ico,icon.png} "$y/"; find "$y" -name __pycache__ -prune -exec rm -rf {} +
python3 -m pip install -q --no-deps --no-compile --upgrade --target "$root/usr/local/lib/python3.12/dist-packages" yt-dlp yt-dlp-ejs
rm -rf "$root/usr/local/lib/python3.12/dist-packages/"{bin,share}
mkdir -p "$root/home/sonara/"{Música,Videos,.config} "$root/media"
printf 'XDG_MUSIC_DIR="$HOME/Música"\nXDG_VIDEOS_DIR="$HOME/Videos"\n' > "$root/home/sonara/.config/user-dirs.dirs"
dentro chown -R sonara:sonara /home/sonara
dentro systemctl -q enable sonara.service sonara-apagar.path sonara-corte.path sonara-temperatura.service sonara-reiniciar.path sonara-practica.service sonara-terminal.path sonara-instalar.path sonara-panico.path sonara-fallo.service sonara-drivers.service sonara-drivers.path NetworkManager.service
dentro systemctl -q disable hostapd.service 2>/dev/null || true
dentro systemctl -q mask hostapd.service getty@tty1.service NetworkManager-wait-online.service apt-daily.timer apt-daily-upgrade.timer
# el sonido lo arranca solo sonara-pantalla: si además lo hace systemd, chocan y el equipo queda mudo
dentro systemctl -q --global mask pulseaudio.service pulseaudio.socket
dentro systemctl -q set-default graphical.target
dentro plymouth-set-default-theme sonara 2>/dev/null || dentro update-alternatives --install /usr/share/plymouth/themes/default.plymouth default.plymouth /usr/share/plymouth/themes/sonara/sonara.plymouth 200 > /dev/null
# al encender solo hace falta leer el disco (SATA, NVMe, USB, tarjeta o virtual), el teclado y la pantalla básica
printf 'MODULES=list\nFSTYPE=ext4\n' > "$root/etc/initramfs-tools/conf.d/sonara"; rm -f "$root/etc/initramfs-tools/conf.d/splash"
printf '%s\n' ahci ata_piix ata_generic pata_acpi nvme vmd sd_mod usb_storage uas xhci_pci ehci_pci ohci_pci uhci_hcd sdhci_pci sdhci_acpi mmc_block \
  virtio_pci virtio_blk virtio_scsi mptspi ext4 usbhid hid_generic bochs vmwgfx virtio_gpu > "$root/etc/initramfs-tools/modules"
[ -z "${RASPBERRY:-}" ] || . "$aqui/4-raspberry.sh" encender
dentro update-initramfs -u
# lo que ningún programa de aquí usa
rm -rf "$root"/usr/lib/udev/hwdb.d "$root"/etc/udev/hwdb.d "$root"/usr/libexec/gcc "$root"/usr/share/{poppler,ghostscript,lintian,bug} "$root"/var/lib/dpkg/info "$root"/usr/share/fonts/{X11,type1,opentype} "$root"/usr/share/grub "$root"/usr/share/libwacom
rm -rf "$root"/var/lib/apt/lists/* "$root"/var/cache/apt/*.bin "$root"/usr/share/icons/{Humanity*,ubuntu-mono*} "$root"/usr/share/icons/Adwaita/*x* "$root"/boot/System.map-* "$root"/etc/resolv.conf
ln -s /run/NetworkManager/resolv.conf "$root/etc/resolv.conf"
# la lista de letras ya hecha: si no, se haría en cada arranque del ISO
dentro fc-cache -sf
umount "$root"/{sys,proc,dev}
if [ -n "${RASPBERRY:-}" ]; then trap - EXIT; . "$aqui/4-raspberry.sh" imagen; exit; fi

# ---------- VirtualBox: una copia (enlaces, no ocupa) sin firmware ni controladores de equipos reales ----------
trap - EXIT
if [ -n "${VIRTUAL:-}" ]; then
  rm -rf virtual; cp -al root virtual; root=$PWD/virtual
  # el Bluetooth sí se queda: VirtualBox le puede prestar el de la PC por USB
  find "$root/usr/lib/firmware" \( -type f -o -type l \) ! -name 'regulatory.db*' ! -path '*/rtl_bt/*' ! -path '*/ar3k/*' ! -path '*/intel/ibt*' ! -name 'BCM*.hcd*' ! -name 'BT_RAM_CODE*' -delete
  find -L "$root/usr/lib/firmware" -type l -delete; find "$root/usr/lib/firmware" -mindepth 1 -type d -empty -delete
  # el de las antenas soldadas (PCI) no se puede prestar
  find "$root/usr/lib/firmware/intel" -name 'ibt*-pci*' -delete
  # la negrita de chino, japonés y coreano se hace engrosando la normal; los signos de señas y cuneiformes no se usan
  rm -f "$root"/usr/share/fonts/letras/NotoSans{CJK-Bold.ttc,SignWriting-Regular.ttf,Cuneiform-Regular.ttf}
  dentro fc-cache -sf
  # ffmpeg exige estas piezas para abrir, pero nadie usa sus funciones (voces robóticas, voz por radio, PostScript): quedan vacías
  for l in "$root"/usr/lib/x86_64-linux-gnu/{libflite_cmu_us_*,libflite_cmu_time_awb,libcodec2,libgs}.so.*; do
    [ -L "$l" ] && continue
    nombre=$(readelf -d "$l" | sed -n 's/.*SONAME.*\[\(.*\)\]/\1/p')
    nm -D --defined-only "$l" | awk '$2=="T" && $3!~/^_(init|fini)$/ {sub(/@.*/,"",$3); print "void *" $3 "(void){return 0;}"}' > vacia.c
    rm "$l"; gcc -w -shared -fPIC -fno-builtin -nostdlib -s -Wl,-soname,"$nombre" -o "$l" vacia.c
  done; rm -f vacia.c
  for k in "$root"/usr/lib/modules/*/; do
    ( cd "$k/kernel"; find drivers/net/wireless -mindepth 1 -maxdepth 1 ! -name virtual ! -name Kconfig -exec rm -rf {} +
      find drivers/net/ethernet -mindepth 1 -maxdepth 1 ! -name intel ! -name amd ! -name realtek ! -name atheros -exec rm -rf {} +
      # lo justo para tener internet por cable o por el celular en un equipo real: lo demás lo baja sonara-drivers
      find drivers/net/phy -type f ! -name 'realtek*' ! -name 'mdio_devres*' ! -name 'libphy*' ! -name 'phylib*' ! -name 'phylink*' ! -name 'phy_package*' -delete
      find drivers/net/usb -type f ! -name 'usbnet*' ! -name 'cdc_ether*' ! -name 'cdc_ncm*' ! -name 'rndis_host*' ! -name 'ipheth*' ! -name 'r8152*' ! -name 'ax*' -delete
      rm -rf drivers/{media,hwmon,mtd,platform,infiniband,nfc,mfd,power,video/fbdev,net/{wwan,can,dsa,fddi,arcnet,hamradio}} \
        drivers/gpu/drm/{amd,i915,xe,nouveau,radeon} drivers/net/ethernet/intel/{ice,i40e,iavf,ixgbe,ixgbevf,fm10k,idpf,libeth} \
        sound/{soc,firewire,isa,pcmcia,xen} net/{netfilter/ipvs,nfc,can,x25,rose,netrom,ax25,mpls,smc,9p,mac802154,ieee802154,sunrpc,rxrpc} \
        fs/{nfs,nfsd,smb,cifs,lockd,ntfs,hfs,hfsplus,ufs,minix,affs,befs,bfs,efs,erofs,romfs,hpfs,omfs,qnx4,qnx6,sysv,adfs,freevxfs,jffs2,9p,netfs} )
    # sueltos ocupan menos en el ISO: se comprimen todos juntos
    find "$k/kernel" -name '*.ko.zst' -print0 | xargs -0 -P4 -n50 zstd -dqf --rm
    cp --remove-destination "$k"/modules.dep "$k"/modules.dep.copia; rm "$k"/modules.{dep,dep.bin,alias,alias.bin,symbols,symbols.bin,softdep,devname}; mv "$k"/modules.dep.copia "$k"/modules.dep
    dentro depmod "$(basename "$k")"
  done
fi

# ---------- arranque del sistema instalado: BIOS + UEFI con Secure Boot (lo usa sonara-instalar) ----------
boot=$root/usr/share/sonara/arranque; rm -rf "$boot"; mkdir -p "$boot"
kernel="quiet splash loglevel=2 vt.global_cursor_default=0 systemd.show_status=false${EXTRA:+ $EXTRA}"
cat > "$boot/grub.cfg" <<CFG
set timeout=0
set default=0
search --no-floppy --label SONARA --set=root
menuentry "Sonara OS" {
  linux /boot/vmlinuz root=LABEL=SONARA ro $kernel
  initrd /boot/initrd.img
}
CFG
truncate -s 64M "$boot/efi.img"; mkfs.vfat -F 32 -n SONARA-EFI "$boot/efi.img" > /dev/null
mmd -i "$boot/efi.img" ::/EFI ::/EFI/BOOT ::/EFI/ubuntu
mcopy -i "$boot/efi.img" "$root/usr/lib/shim/shimx64.efi.signed.latest" ::/EFI/BOOT/BOOTX64.EFI
mcopy -i "$boot/efi.img" "$root/usr/lib/grub/x86_64-efi-signed/grubx64.efi.signed" ::/EFI/BOOT/grubx64.efi
mcopy -i "$boot/efi.img" "$root/usr/lib/shim/mmx64.efi" ::/EFI/BOOT/mmx64.efi
mcopy -i "$boot/efi.img" "$boot/grub.cfg" ::/EFI/ubuntu/grub.cfg
pc="$root/usr/lib/grub/i386-pc"
grub-mkimage -d "$pc" -O i386-pc -o "$boot/core.bin" -p '(hd0,gpt3)/boot/grub' \
  biosdisk part_gpt ext2 normal linux search search_label echo all_video gzio
# lo mismo que hace grub-bios-setup, con la segunda parte en el sector 2048
python3 - "$pc/boot.img" "$boot" <<'PY'
import struct, sys
boot = bytearray(open(sys.argv[1], 'rb').read())
core = bytearray(open(sys.argv[2] + '/core.bin', 'rb').read())
assert len(boot) == 512 and len(core) < 1024 * 1024
boot[0x5c:0x64] = struct.pack('<Q', 2048)
core[500:508] = struct.pack('<Q', 2049)
open(sys.argv[2] + '/mbr.bin', 'wb').write(boot[:440])
open(sys.argv[2] + '/core.bin', 'wb').write(core)
PY

# ---------- ISO: arranca igual desde un disco o grabado en una memoria USB ----------
rm -rf iso efi-iso.img "$iso"; mkdir -p iso/sonara iso/boot/grub
cp -L "$root/boot/vmlinuz" "$root/boot/initrd.img" iso/sonara/
du -sk --exclude="$root/boot" "$root" | cut -f1 > iso/sonara/tamano
mksquashfs "$root" iso/sonara/sistema.squashfs -noappend -comp xz -b 1M -Xbcj x86 -no-progress -quiet -wildcards -e 'boot/*' 'usr/lib/grub/*' 'usr/lib/shim/*'
cat > iso/boot/grub/grub.cfg <<CFG
search --no-floppy --file /sonara/sistema.squashfs --set=root
search --no-floppy --label SONARA --set=instalado
set timeout=0
set default=0
menuentry "Sonara OS: instalar o probar" {
  linux /sonara/vmlinuz boot=sonara $kernel
  initrd /sonara/initrd.img
}
if [ -n "\$instalado" ]; then
  set timeout=6
  set default=1
  menuentry "Sonara OS instalado en este equipo" {
    set root=\$instalado
    linux /boot/vmlinuz root=LABEL=SONARA ro $kernel
    initrd /boot/initrd.img
  }
fi
CFG
grub-mkimage -d "$pc" -O i386-pc-eltorito -o iso/boot/grub/bios.img -p /boot/grub \
  biosdisk iso9660 part_gpt part_msdos ext2 normal linux search search_label search_fs_file test echo all_video gzio
truncate -s 8M efi-iso.img; mkfs.vfat -n SONARA-ISO efi-iso.img > /dev/null
mmd -i efi-iso.img ::/EFI ::/EFI/BOOT ::/boot ::/boot/grub
mcopy -i efi-iso.img "$root/usr/lib/shim/shimx64.efi.signed.latest" ::/EFI/BOOT/BOOTX64.EFI
mcopy -i efi-iso.img "$root/usr/lib/grub/x86_64-efi-signed/gcdx64.efi.signed" ::/EFI/BOOT/grubx64.efi
mcopy -i efi-iso.img "$root/usr/lib/shim/mmx64.efi" ::/EFI/BOOT/mmx64.efi
mcopy -i efi-iso.img iso/boot/grub/grub.cfg ::/boot/grub/grub.cfg
xorriso -as mkisofs -quiet -r -V SONARA_ISO -o "$iso" \
  --grub2-mbr "$pc/boot_hybrid.img" -partition_offset 16 --mbr-force-bootable \
  -append_partition 2 C12A7328-F81F-11D2-BA4B-00A0C93EC93B efi-iso.img -appended_part_as_gpt \
  -c /boot/boot.cat -b /boot/grub/bios.img -no-emul-boot -boot-load-size 4 -boot-info-table --grub2-boot-info \
  -eltorito-alt-boot -e '--interval:appended_partition_2:::' -no-emul-boot iso
rm -rf iso efi-iso.img; [ -n "${GUARDA:-}" ] || rm -rf virtual
echo "Listo: $iso ($(du -m "$iso" | cut -f1) MB)"

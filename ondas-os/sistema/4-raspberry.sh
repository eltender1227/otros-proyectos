# Lo propio de la Raspberry Pi 4. Lo llama 2-imagen.sh en tres momentos; no se usa solo.
# La misma imagen arranca en la Raspberry (con su firmware) y en QEMU (por UEFI), para probarla en una PC.
case $1 in
piezas)
  # Wi-Fi y Bluetooth: solo los de la Pi 4, la 400 y el CM4
  find "$root/usr/lib/firmware" \( -type f -o -type l \) ! -path '*/device-tree/*' ! -name 'regulatory.db*' \
    ! -name '*43455*' ! -name '*43456*' ! -name 'BCM4345C*' ! -path '*/synaptics/*' -delete
  # el del Wi-Fi pasa por /etc/alternatives: aquí fuera ese enlace parece roto y se perdería
  ln -sf cyfmac43455-sdio-standard.bin.zst "$root/usr/lib/firmware/cypress/cyfmac43455-sdio.bin.zst"
  ln -sf ../cypress/cyfmac43455-sdio.bin.zst "$root/usr/lib/firmware/brcm/brcmfmac43455-sdio.bin.zst"
  find -L "$root/usr/lib/firmware" -type l -delete; find "$root/usr/lib/firmware" -mindepth 1 -type d -empty -delete
  for f in brcmfmac43455-sdio.bin brcmfmac43455-sdio.raspberrypi,4-model-b.txt brcmfmac43455-sdio.raspberrypi,4-model-b.clm_blob BCM4345C0.raspberrypi,4-model-b.hcd; do
    [ -s "$root/usr/lib/firmware/brcm/$f.zst" ] || { echo "Falta $f"; exit 1; }
  done
  for k in "$root"/usr/lib/modules/*/; do
    ( cd "$k/kernel"
      find drivers/net/wireless -mindepth 1 -maxdepth 1 ! -name virtual ! -name broadcom -exec rm -rf {} +
      find drivers/net/ethernet -mindepth 1 -maxdepth 1 ! -name broadcom ! -name intel -exec rm -rf {} +
      find drivers/gpu/drm -mindepth 1 -maxdepth 1 -type d ! -name vc4 ! -name v3d ! -name virtio ! -name tiny ! -name display ! -name scheduler ! -name ttm ! -name bridge ! -name panel -exec rm -rf {} +
      rm -rf drivers/{infiniband,comedi,isdn,atm,nfc,mtd,scsi,target,fpga,ntb,net/{wwan,can,dsa,fddi,arcnet,hamradio}} drivers/net/ethernet/intel/{ice,i40e,iavf,ixgbe,ixgbevf,fm10k,idpf} \
        fs/{ocfs2,gfs2,ceph,btrfs,xfs,jfs,reiserfs,bcachefs,afs,orangefs,f2fs,nilfs2,ubifs,coda,dlm,nfs,nfsd,smb,cifs,lockd,hfs,hfsplus,ufs,minix,affs,befs,bfs,efs,erofs,romfs,hpfs,omfs,qnx4,qnx6,sysv,adfs,freevxfs,jffs2,9p,netfs} \
        net/{sctp,tipc,rds,openvswitch,ceph,batman-adv,netfilter/ipvs,nfc,can,x25,rose,netrom,ax25,mpls,smc,9p,mac802154,ieee802154,sunrpc,rxrpc} )
    find "$k/kernel" -name '*.ko.zst' -print0 | xargs -0 -P4 -n50 -r zstd -dqf --rm
    cp --remove-destination "$k"/modules.dep "$k"/modules.dep.copia; rm "$k"/modules.{dep,dep.bin,alias,alias.bin,symbols,symbols.bin,softdep,devname}; mv "$k"/modules.dep.copia "$k"/modules.dep
    dentro depmod "$(basename "$k")"
  done
  # la imagen y el 3D son dos aparatos distintos: Xorg tiene que usar el de la imagen
  cat > "$root/etc/X11/xorg.conf.d/20-raspberry.conf" <<'X'
Section "OutputClass"
  Identifier "Raspberry"
  MatchDriver "vc4"
  Driver "modesetting"
  Option "PrimaryGPU" "true"
EndSection
X
  # la primera vez, el sistema ocupa toda la tarjeta
  cat > "$root/usr/local/bin/sonara-crecer" <<'C'
#!/bin/sh
parte=$(findmnt -no SOURCE /); disco=/dev/$(lsblk -no PKNAME "$parte")
[ $(( $(blockdev --getsz "$disco") - $(blockdev --getsz "$parte") )) -gt 2000000 ] || exit 0
echo ', +' | sfdisk -q --no-reread --force -N 2 "$disco"
partx -u "$disco"
resize2fs "$parte"
C
  chmod 755 "$root/usr/local/bin/sonara-crecer"
  cat > "$root/etc/systemd/system/sonara-crecer.service" <<'U'
[Unit]
Description=Usa toda la tarjeta
After=local-fs.target

[Service]
Type=oneshot
ExecStart=/usr/local/bin/sonara-crecer

[Install]
WantedBy=multi-user.target
U
  dentro systemctl -q enable sonara-crecer.service systemd-timesyncd.service
  dentro systemctl -q mask systemd-repart.service ;;
encender)
  printf '%s\n' vc4 v3d pci_host_generic virtio_pci virtio_blk virtio_gpu xhci_pci usbhid hid_generic usb_storage uas > "$root/etc/initramfs-tools/modules" ;;
imagen)
  img=$PWD/Sonara-Box-Raspberry-Pi-4.img; rm -rf virtual pi-boot.img "$img"*; cp -al root virtual
  rm -f virtual/usr/share/fonts/letras/NotoSans{CJK-Bold.ttc,SignWriting-Regular.ttf,Cuneiform-Regular.ttf}
  chroot virtual fc-cache -sf
  # ---------- primera parte: lo que lee la Raspberry al encender ----------
  fw=$root/usr/lib/linux-firmware-raspi dt=$(echo "$root"/usr/lib/firmware/*/device-tree)
  rm -rf pi-boot; mkdir -p pi-boot/{overlays,EFI/BOOT,loader/entries}
  cp "$fw"/{start4.elf,fixup4.dat} "$fw"/LICENCE* pi-boot/ 2> /dev/null || [ -s pi-boot/fixup4.dat ]
  cp "$dt"/broadcom/bcm2711-rpi-{4-b,400,cm4}.dtb pi-boot/
  cp "$dt"/overlays/{overlay_map.dtb,vc4-kms-v3d.dtbo,vc4-kms-v3d-pi4.dtbo} pi-boot/overlays/
  gzip -dc "$root/boot/vmlinuz" > pi-boot/kernel.img; cp -L "$root/boot/initrd.img" pi-boot/initrd.img
  orden="root=LABEL=SONARA ro rootwait quiet splash loglevel=2 vt.global_cursor_default=0 systemd.show_status=false${EXTRA:+ $EXTRA}"
  echo "console=tty1 $orden" > pi-boot/cmdline.txt
  cat > pi-boot/config.txt <<'T'
# Sonara Box en Raspberry Pi 4
arm_64bit=1
kernel=kernel.img
initramfs initrd.img followkernel
dtoverlay=vc4-kms-v3d
dtparam=audio=on
max_framebuffers=2
disable_overscan=1
disable_splash=1
T
  # ---------- la misma parte sirve para QEMU ----------
  cp "$root/usr/lib/systemd/boot/efi/systemd-bootaa64.efi" pi-boot/EFI/BOOT/BOOTAA64.EFI
  printf 'timeout 0\n' > pi-boot/loader/loader.conf
  printf 'title Sonara Box\nlinux /kernel.img\ninitrd /initrd.img\noptions console=tty1 %s\n' "$orden" > pi-boot/loader/entries/sonara.conf
  truncate -s 256M pi-boot.img; mkfs.vfat -F 32 -n SONARA-BOOT pi-boot.img > /dev/null; mcopy -s -i pi-boot.img pi-boot/* ::/
  # ---------- segunda parte: el sistema ----------
  rm -rf virtual/boot/* virtual/usr/lib/linux-firmware-raspi virtual/usr/lib/firmware/*/device-tree virtual/usr/lib/systemd/boot
  mb=$(( $(du -sm virtual | cut -f1) * 112 / 100 + 200 ))
  truncate -s $((257 + mb))M "$img"
  printf 'label: dos\n2048,256M,c,*\n,,83\n' | sfdisk -q "$img"
  dd if=pi-boot.img of="$img" bs=1M seek=1 conv=notrunc status=none
  mke2fs -q -t ext4 -L SONARA -m 1 -d virtual -E offset=$((257 * 1048576)) "$img" ${mb}M
  rm -rf pi-boot pi-boot.img; [ -n "${GUARDA:-}" ] || rm -rf virtual
  echo "Listo: $img ($(du -m "$img" | cut -f1) MB)" ;;
esac

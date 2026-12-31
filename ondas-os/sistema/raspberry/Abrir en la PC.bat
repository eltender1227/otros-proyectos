@echo off
title Sonara Box (ARM64)
cd /d "%~dp0"
set Q=%ProgramFiles%\qemu
if not exist "%Q%\qemu-system-aarch64.exe" (
  echo Falta QEMU. Abre una terminal y escribe:
  echo   winget install SoftwareFreedomConservancy.QEMU
  pause
  exit /b
)
set I=
for %%F in (Sonara-Box-Raspberry-Pi-4*.img) do set I=%%F
if "%I%"=="" (
  echo Falta la imagen. Descomprime Sonara-Box-Raspberry-Pi-4 .img.xz en esta misma carpeta.
  pause
  exit /b
)
rem la primera vez le da 8 GB de espacio
if not exist disco-listo.txt (
  "%Q%\qemu-img.exe" resize -f raw "%I%" 8G && echo listo> disco-listo.txt
)
echo Encendiendo. Tarda varios minutos: tu PC esta imitando el procesador de la Raspberry.
"%Q%\qemu-system-aarch64.exe" -name "Sonara Box ARM64" -M virt,acpi=off -cpu cortex-a72 -accel tcg,thread=multi -smp 4 -m 2048 ^
 -bios edk2-aarch64-code.fd -drive "file=%I%,if=none,id=hd,format=raw" -device virtio-blk-pci,drive=hd ^
 -device virtio-gpu-pci,xres=1280,yres=720 -device qemu-xhci -device usb-kbd -device usb-tablet ^
 -audiodev dsound,id=a -device usb-audio,audiodev=a -nic user,model=virtio-net-pci -display sdl
if errorlevel 1 pause

#!/usr/bin/python3
"""Arma la lista de drivers que lleva Sonara OS: qué aparato usa cuál y de qué paquete de Ubuntu sale.
Uso: 3-catalogo.py CARPETA_DEBS SALIDA.json.xz   (los .deb deben ser los de la misma versión que la base)"""
import fnmatch, hashlib, json, lzma, os, re, subprocess, sys, tempfile
debs, salida = sys.argv[1:3]
sitio = 'http://archive.ubuntu.com/ubuntu/'
# pantallas viejas de consola y relojes de servidor: no hacen falta y algunos estorban
FUERA = re.compile(r'/(video/fbdev|watchdog)/')
# firmware que el driver pide por nombre sin declararlo
APARTE = {'iwlwifi': ('linux-firmware-intel-wireless', 'intel/iwlwifi/*.ucode*'),
          'btintel_pcie': ('linux-firmware-intel-wireless', 'intel/ibt-*-pci*.sfi*'),
          'snd_sof': ('firmware-sof-signed', 'intel/sof*/*.ri*'), 'snd_sof_pci': ('firmware-sof-signed', 'intel/sof*/*.ri*')}


def corre(*orden):
    return subprocess.run(orden, check=True, capture_output=True, text=True).stdout


paquetes, archivos = {}, {}
for f in sorted(os.listdir(debs)):
    if not f.endswith('.deb'):
        continue
    ruta = os.path.join(debs, f)
    nombre, version = corre('dpkg-deb', '-f', ruta, 'Package', 'Version').replace('Package: ', '').replace('Version: ', '').split()
    datos = corre('apt-cache', 'show', nombre + '=' + version)
    with open(ruta, 'rb') as g:
        huella = hashlib.file_digest(g, 'sha256').hexdigest()
    assert 'SHA256: ' + huella in datos, nombre  # la misma que firma Ubuntu
    paquetes[nombre] = {'url': re.search(r'^Filename: (.*)', datos, re.M)[1], 'sha256': huella, 'bytes': os.path.getsize(ruta),
                        'disco': int(re.search(r'^Installed-Size: (\d+)', datos, re.M)[1]) * 1024}
    if nombre.startswith('linux-modules-'):
        kernel, nucleo = nombre[len('linux-modules-'):], ruta
        continue
    for linea in corre('dpkg-deb', '-c', ruta).splitlines():
        m = re.search(r' \./(?:usr/)?lib/firmware/(\S+[^/])(?: -> .*)?$', linea)
        if m and linea[0] in '-l':
            archivos.setdefault(m[1].removesuffix('.zst'), nombre)

modulos = {}
with tempfile.TemporaryDirectory() as t:
    subprocess.run(['dpkg-deb', '-x', nucleo, t], check=True)
    if os.path.isdir(t + '/usr/lib') and not os.path.exists(t + '/lib'):
        os.symlink('usr/lib', t + '/lib')
    base = t + '/lib/modules/' + kernel
    subprocess.run(['depmod', '-b', t, kernel], check=True)
    caminos = {}
    for r, _, fs in os.walk(base + '/kernel'):
        for f in fs:
            if '.ko' in f:
                caminos[f.split('.ko')[0].replace('-', '_')] = os.path.relpath(os.path.join(r, f), base).removesuffix('.zst')
    lista = sorted(caminos)
    campos = {}
    for m in lista:
        ruta = os.path.join(base, caminos[m])
        ruta = ruta if os.path.exists(ruta) else ruta + '.zst'
        campos[m] = corre('modinfo', '-F', 'firmware', ruta).split()
    por_modulo = {}
    for linea in open(base + '/modules.alias'):
        _, patron, m = linea.split(None, 2)
        m = m.strip()
        if m in caminos and not FUERA.search('/' + caminos[m]) and re.match(r'(pci|usb|hid|virtio|acpi|i2c|sdio|hdaudio|soundwire|sdw|wmi|bcma|ssb|dmi|pcmcia|serio):', patron):
            por_modulo.setdefault(m, []).append(patron)
    dep = {}
    for linea in open(base + '/modules.dep'):
        a, b = linea.split(':')
        n = lambda p: os.path.basename(p).split('.ko')[0].replace('-', '_')
        dep[n(a)] = [n(x) for x in b.split()]
    for m in lista:
        firmware = {}
        for f in campos[m]:
            for x in ([f] if '*' not in f else fnmatch.filter(archivos, f)):
                if x in archivos:
                    firmware.setdefault(archivos[x], []).append(x)
        if m in APARTE:
            p, patron = APARTE[m]
            firmware = {p: fnmatch.filter([a for a, q in archivos.items() if q == p], patron)}
            assert firmware[p], m
        # con unos pocos nombres basta para saber si ya está
        muestra = {p: sorted(fs)[::max(1, len(fs) // 5)][:6] for p, fs in firmware.items()}
        modulos[m] = [caminos[m], por_modulo.get(m, []), dep.get(m, []), muestra]

catalogo = {'kernel': kernel, 'sitio': sitio, 'respaldo': 'https://launchpad.net/ubuntu/+archive/primary/+files/', 'paquetes': paquetes, 'modulos': modulos}
with lzma.open(salida, 'wt', preset=9) as g:
    json.dump(catalogo, g, separators=(',', ':'), sort_keys=True)
print(len(modulos), 'drivers,', sum(len(m[1]) for m in modulos.values()), 'aparatos,', os.path.getsize(salida) // 1024, 'KB')

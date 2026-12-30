PS1='\[\e[1;33m\]root@sonara\[\e[0m\]:\w# '
alias ls='ls --color=auto'
printf '\e[1;33m
  ======================================
        TERMINAL DEBUG SONARA OS
  ======================================\e[0m

  Eres root: aquí puedes romper el sistema.

  exit                            volver a Sonara
  journalctl -b -u sonara         mensajes de Sonara
  ip a                            red
  echo c > /proc/sysrq-trigger    kernel panic (se reinicia solo)

'

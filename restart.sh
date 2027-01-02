#!/bin/bash
# 重启服务。需要 sudo，密码从环境变量读取：
#   export NAS_SUDO_PASS='...' && ./restart.sh
cd "$(dirname "$0")/web" || exit 1
if [ -n "$NAS_SUDO_PASS" ]; then
    printf '%s\n' "$NAS_SUDO_PASS" | sudo -S -p '' systemctl restart asmr-webui
else
    sudo -n systemctl restart asmr-webui || { echo "需要 sudo 权限：export NAS_SUDO_PASS 后再执行"; exit 1; }
fi
sleep 7
systemctl is-active asmr-webui
tail -n 8 logs/asmr-webui.err.log 2>/dev/null
tail -n 8 logs/asmr-webui.log 2>/dev/null

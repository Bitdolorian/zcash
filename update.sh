#!/bin/bash
cd ~/zcash || exit 1
pm2 stop zcash && ./updater.sh -d ~ -n zcash -s && pm2 start zcash   

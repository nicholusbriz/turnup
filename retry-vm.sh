#!/bin/bash
# Retry Oracle VM launch until capacity frees up.
# Logs to retry-vm.log — checks every 10 minutes, up to 7 days.
export OCI_CLI_SUPPRESS_FILE_PERMISSIONS_WARNING=True
export SUPPRESS_LABEL_WARNING=True
cd /c/Atbrizdj

TENANCY="ocid1.tenancy.oc1..aaaaaaaayocxbampvpdcj3sdnb4wpytmqvupqv52fkw2bqcpfkoueb2kiceq"
AD="ggLU:AF-JOHANNESBURG-1-AD-1"
SUBNET="ocid1.subnet.oc1.af-johannesburg-1.aaaaaaaahzlqruexqbatiisq54c4iiyrquke5vjc6byvd4acqw2w3wdhit2q"
SSHKEY="/c/Users/Atbriz/.ssh/oci_yt_worker.pub"
LOG=/c/Atbrizdj/retry-vm.log

attempt=0
while [ $attempt -lt 1008 ]; do   # ~7 days at 10-min intervals
  attempt=$((attempt+1))
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] attempt $attempt" >> "$LOG"

  # Try A1.Flex (ARM, 1 OCPU / 6GB) with aarch64 Ubuntu 24.04
  oci compute instance launch \
    --compartment-id "$TENANCY" \
    --availability-domain "$AD" \
    --shape "VM.Standard.A1.Flex" \
    --shape-config '{"ocpus":1,"memoryInGBs":6}' \
    --image-id "ocid1.image.oc1.af-johannesburg-1.aaaaaaaas7snuubnw6b7mi7d3sbmt7vr7i3jaireh4pvdcjzmhrjsw3zucsq" \
    --subnet-id "$SUBNET" \
    --assign-public-ip true \
    --display-name "yt-worker" \
    --ssh-authorized-keys-file "$SSHKEY" \
    --output json > instance.json 2>instance.err

  if python -c "import json;json.load(open('instance.json'))" 2>/dev/null; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] LAUNCHED!" >> "$LOG"
    python -c "import json;d=json.load(open('instance.json'))['data'];print(d['id'],d['lifecycle-state'])" >> "$LOG"
    exit 0
  fi

  msg=$(grep -o '"message": *"[^"]*"' instance.err | head -1)
  echo "  failed: $msg" >> "$LOG"
  sleep 600
done
echo "[$(date)] gave up after $attempt attempts" >> "$LOG"

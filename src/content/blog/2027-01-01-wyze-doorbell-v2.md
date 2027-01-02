---
title: Wyze doorbell v2
date: 2027-01-01
description: Investigating Wyze doorbell v2 firmware, flashing Thingino (custom firmware).
image: /uploads/Wyze_Glass_wide_banner.png
draft: true
---

![](/uploads/PXL_20261224_233213979.MP_preview.jpeg)

## Hardware

| Component | Part | Datasheet |
| --- | --- | --- |
| SoC | Ingenic T31X Smart Video Application Processor | [Link](https://www.mouser.com/datasheet/2/198/T31X_DS-3005555.pdf) |
| Sensor | SmartSens SC301IoT |  |
| WiFi | ATBM6031 |  |
| Flash | 16 MB SPI NOR (Zbit ZB25VQ128ASIG) | [Link](https://jlc-prod-smt.oss-eu-central-1.aliyuncs.com/smtDataManualFile/8588893154799439872-C609616.pdf?response-content-disposition=attachment%3B%20filename%3DC609616.pdf%3B%20filename%2A%3DUTF-8%27%27C609616.pdf&x-oss-date=20270102T000514Z&x-oss-expires=1800&x-oss-security-token=CAISgAN1q6Ft5B2yfSjIi6zSJdL4mO5g8LWyaUjLtW4tP%2FcZ2qzGsDz2IHhMdHJsAOodtv0%2FmmhT6PkclqRLcbhpcmfjV%2BZHzLB8qcgMl0IE557b16cNrbH4M4H6aXeirtuwDsz9SNTCALjPD3nPii50x5bjaDymRCbLGJaViJlhHLN1Ow6jdmhpCctxLAlvo9NgFxm3D%2Fu2NQPwiWf9FVdhvhEG6Vly8qOi2MaRmFy8yFTx0b0SvJ%2BjYMrmPctoN9JnSdC5mfdzau3a1TJ84gRD0a5wkaVA1zbDs5bfISEIuUzebreLqY03dV4mOvdqIcMe8qigz88fk%2FfIioH6xyxKOexoSCnFTOiiupCcQLPyao9jLu6iayqViY7QaIOTqQohZmkAMwVOasAsI3Ngh4zF97Qt0cVNkXO9gWfLI8DtuMleWqrBWklOz6HD0eS19jklBdzSlusJRAJJUVBflCeKEaRNSAd3WGhEfM2%2BBt4QT30w5N2u00S8OSMIxjMHQ6KWD5sagAGUEUOtaRI2VDGh88ABjMZpZ7K%2FS2sV3sMmJZQ3gzJDWay%2FuJmIwOgvceLRw9AgUvIp6uUWMW3ZgOvSHN1b0vPQrvuCXL2QZz3qxM75ocrT7M3692TRKLmujXI3X938YrXQSVdVDoi8Fl5euDScgprvUd3jJ39uAvammZ07bAEGxyAA&x-oss-signature-version=OSS4-HMAC-SHA256&x-oss-credential=STS.jognhLu1AGwYknzQnx3x55imR%2F20270102%2Feu-central-1%2Foss%2Faliyun_v4_request&x-oss-signature=03853658a658727f26ccfd4e6d3bf6539f63fff64b95a3055bf0b58baf4bef80) |

![](/uploads/PXL_20261224_233239200.MP_preview.jpeg)

### Dump firmware

I will use CH341 Programmer Adapter + SOIC8 Adapter (200-208mil) (ali: [https://www.aliexpress.us/item/3256807645588902.html](https://www.aliexpress.us/item/3256807645588902.html) , **Color: 1SET**) to dump the firmware. Using clip didn't work, the chip was not detected, so I have to desolder and use a socket:

![](/uploads/PXL_20270101_235449692.MP_preview.jpeg)

Dump commands:

```plain
sudo flashrom -p ch341a_spi -r dump1.bin
sudo flashrom -p ch341a_spi -r dump2.bin
cmp dump1.bin dump2.bin && echo OK
```

We dump the firmware twice and compare hash, should be the same.

### Extract firmware

```plain
mkdir extracted

# Root filesystems
unsquashfs -o 2490368 -d extracted/rootfs_a dump1.bin
unsquashfs -o 9437184 -d extracted/rootfs_b dump1.bin

# Config partition (last 384 KiB)
dd if=dump1.bin of=extracted/config.jffs2 bs=64K skip=250
jefferson -d extracted/config extracted/config.jffs2

# Inspect the kernel image
dd if=dump1.bin of=extracted/kernel.itb bs=64K skip=5 count=33
dumpimage -l extracted/kernel.itb

# Bootloader settings
strings -n 8 dump1.bin | grep -E "bootargs|bootcmd|console="
```

## Firmware analysis

### Partition & Boot Chain Summary

- `mtd0` (`boot`, `0x000000`–`0x050000`, 320 KiB): U-Boot 2013.07. Runs `sdupdate; sdstart; sf read 0x80600000 0x50000 0x210000; bootm 0x80600000` and verifies `kernel.itb` using `sha256,rsa2048:kernel-dev`.
- `mtd1` (`fit`, `kernel.itb`, `0x050000`–`0x260000`): Contains the MIPS Linux 3.10.14 kernel, tiny FDT, and an LZMA-compressed cpio initramfs (`Image 2`, 220 KiB). Inside that initramfs, `/init` loads `fs_mgr.ko` with `/verity_key` to verify and mount `rootfs` via `dm-verity` (`/dev/dm-0`), then chains into `/linuxrc`.
- `mtd2` / `mtd3` (`rootfs_a` & `rootfs_b`, 6784 KiB each): Identical active/backup SquashFS images (`appver=4.51.2.3419`).
- `mtd4` (`cfg`, `config.jffs2`, 320 KiB): Writable JFFS2 mounted at `/configs` (not covered by `dm-verity`).
- `mtd5` (`oem`, last 64 KiB at `0xff0000`): Contains your device's unique factory identity (`HL_DB2`, MAC `D0:3F:27:B7:1E:8C`, serial `00004064P00A0001`, and a factory RSA key blob). Definitely keep `dump1.bin` backed up safely before ever writing back to flash.

![](/uploads/PXL_20261224_233153040.MP_preview.jpeg)

### Notable Findings in `extracted/rootfs_a/`

1. Root password hash (`etc/shadow`):
root:$6$wyzedoorbellv2$ha0gh/xUdVLS...cut...Myvme4Gm1:19105:0:99999:7:::SHA-512 crypt (`$6$`) with salt `wyzedoorbellv2`. Editing `rootfs` alone to set own password will NOT work because of `dm-verity` in the boot chain:

```plain
T31X Boot ROM (eFuse)
  └─ verifies ─▶ U-Boot (mtd0)
                   └─ RSA-2048 verifies ─▶ kernel.itb (mtd1: kernel + initramfs + verity_key)
                                             └─ dm-verity verifies ─▶ rootfs (mtd2: /etc/shadow)
```

2. Built-in debug flag & factory execution hook (`system/init/app_init.sh` + `factory.sh`):

```shellscript
############### Select user mode or debug mode ###############
DEBUG_STATUS='/configs/.debug_flag'

if [ ! -f $DEBUG_STATUS ]; then
	echo "#######################"
	echo "#   IS USER PROCESS   #"
	echo "#######################"
	/system/init/factory.sh &
	/system/bin/factorycheck

	if [ -f /tmp/factory ]; then
		exit
	fi
```

- Dropping `.debug_flag` into the writable `cfg` JFFS2 partition skips launching all Wyze cloud daemons (`iCamera`, `iotclient`, `sinker`, etc.).
- `factorycheck` + `factory.sh` is the `[FC]` hook you saw in the boot log — if `factorycheck` creates `/tmp/factory`, `factory.sh` immediately runs `/tmp/Test/test.sh &` as root.

3. Hardware driver parameters ready for Thingino (`system/init/app_init.sh`):
    - ISP / Sensor: `tx-isp-t31.ko clk_name="vpll" isp_clk=212000000` with `etc/sensor/sc301IoT-t31.bin` (`sc301IoT-cust-t31.bin`)
    - Wi-Fi: `atbm603x_wifi_sdio.ko` (AltoBeam SDIO vendor `0x007a`)
    - Audio: `audio.ko spk_gpio=-1 alc_mode=0 mic_gain=1` + `speaker_ctl.ko`
    - GPIO/Drive strength tweaks: `devmem 0x10011110 32 0x6e094800`, `0x10011138 32 0x300`, `0x10011134 32 0x200`
4. Verified boot takeaway:
    - Because U-Boot checks the RSA-2048 signature on `kernel.itb` and the initramfs enforces `dm-verity` on `rootfs`, patching `rootfs` alone won't boot under stock U-Boot.
    - However, because we have direct SPI flash write access via FT232H, we can replace `mtd0` (U-Boot) — e.g., flashing Thingino (which ships its own unlocked U-Boot + kernel + rootfs) or a patched U-Boot/kernel, as long as the T31 SoC doesn't have hardware eFuse secure boot blown.

## Thingino (custom firmware)

Custom firmware that will give own web interface. Features:

- Full 2048×1536 H.264/H.265 video over RTSP / ONVIF / MJPEG (preconfigured with vertical 270° doorbell rotation)
- IR night vision / IR-cut filter
- microphone, and speaker (including two-way audio via RTSP backchannel).

**Official guide page**: [https://github.com/thingino/firmware/wiki/Camera:-Wyze-Video-Doorbell-2](https://github.com/thingino/firmware/wiki/Camera:-Wyze-Video-Doorbell-2)

### Getting a firmware

Direct link to a builder: [https://image-builder.thingino.com/?board=wyze_vdb2_t31x_sc301iot_atbm6031&branch=master](https://image-builder.thingino.com/?board=wyze_vdb2_t31x_sc301iot_atbm6031&branch=master) 

Exact Thingino profile: `wyze_vdb2_t31x_sc301iot_atbm6031` ([Thingino Wyze Video Doorbell 2](https://thingino.com/cameras/132), [Wiki](https://github-wiki-see.page/m/themactep/thingino-firmware/wiki/Camera:-Wyze-Video-Doorbell-2)). I downloaded as `thingino-wyze_vdb2_t31x_sc301iot_atbm6031.bin` file.

Note: T31X is eFuse secure-boot locked: Only Thingino's `master` branch supports it (do not use the `ciao` branch). **Avoid the older 2026 release images** (boot hang bug).

Bonus: we won't need to desolder again to recover: once we solder the flash chip back onto the PCB, Wyze VDB2 supports Ingenic USB Cloner (DFU) mode over its USB port (using an OTG adapter + USB-A-to-A data cable with `thingino-dfu` / Thingino Web Flasher).

### Flashing firmware

Before flashing, we check both firmware to be identical size (16777216):

```plain
stat -c '%s %n' dump1.bin thingino-wyze_vdb2_t31x_sc301iot_atbm6031.bin
```

We will use the command (flash firmware from a builder):

```plain
sudo flashrom -p ch341a_spi -w thingino-wyze_vdb2_t31x_sc301iot_atbm6031.bin
```

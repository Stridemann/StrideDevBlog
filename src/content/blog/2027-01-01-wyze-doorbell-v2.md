---
title: Wyze doorbell v2
date: 2027-01-01
draft: true
---

### 1. Partition & Boot Chain Summary

- `mtd0` (`boot`, `0x000000`–`0x050000`, 320 KiB): U-Boot 2013.07. Runs `sdupdate; sdstart; sf read 0x80600000 0x50000 0x210000; bootm 0x80600000` and verifies `kernel.itb` using `sha256,rsa2048:kernel-dev`.
- `mtd1` (`fit`, `kernel.itb`, `0x050000`–`0x260000`): Contains the MIPS Linux 3.10.14 kernel, tiny FDT, and an LZMA-compressed cpio initramfs (`Image 2`, 220 KiB). Inside that initramfs, `/init` loads `fs_mgr.ko` with `/verity_key` to verify and mount `rootfs` via `dm-verity` (`/dev/dm-0`), then chains into `/linuxrc`.
- `mtd2` / `mtd3` (`rootfs_a` & `rootfs_b`, 6784 KiB each): Identical active/backup SquashFS images (`appver=4.51.2.3419`).
- `mtd4` (`cfg`, `config.jffs2`, 320 KiB): Writable JFFS2 mounted at `/configs` (not covered by `dm-verity`).
- `mtd5` (`oem`, last 64 KiB at `0xff0000`): Contains your device's unique factory identity (`HL_DB2`, MAC `D0:3F:27:B7:1E:8C`, serial `00004064P00A0001`, and a factory RSA key blob). Definitely keep `dump1.bin` backed up safely before ever writing back to flash.

### 2. Notable Findings in `extracted/rootfs_a/`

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

### Thingino (custom firmware)

Getting a firmware:

Direct link to a builder: [https://image-builder.thingino.com/?board=wyze_vdb2_t31x_sc301iot_atbm6031&branch=master](https://image-builder.thingino.com/?board=wyze_vdb2_t31x_sc301iot_atbm6031&branch=master) 

- Exact Thingino profile: `wyze_vdb2_t31x_sc301iot_atbm6031` ([Thingino Wyze Video Doorbell 2](https://thingino.com/cameras/132), [Wiki](https://github-wiki-see.page/m/themactep/thingino-firmware/wiki/Camera:-Wyze-Video-Doorbell-2)).
- T31X is eFuse secure-boot locked: Only Thingino's `master` branch supports it (do not use the `ciao` branch).
    - Avoid the older 2026 release images (boot hang bug)

Bonus: we won't need to desolder again to recover: once we solder the flash chip back onto the PCB, Wyze VDB2 supports Ingenic USB Cloner (DFU) mode over its USB port (using an OTG adapter + USB-A-to-A data cable with `thingino-dfu` / Thingino Web Flasher).

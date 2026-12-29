---
title: Debugging a Boot-Looping Mad Catz S.T.R.I.K.E. 7 Keyboard (i.MX233 Linux Module)
date: 2026-12-29
description: My Mad Catz S.T.R.I.K.E. 7 keyboard got stuck rebooting on the splash logo every few seconds. Here's how to get UART logs, trigger ROM recovery mode, and get the keyboard booting again by disconnecting the LCD — plus what I found poking around the power rails.
image: /uploads/fracture-preview.png
tags:
  - hardware
  - reverse-engineering
  - embedded-linux
  - uart
draft: false
---

My old Mad Catz S.T.R.I.K.E. 7 started boot-looping: the V.E.N.O.M. touchscreen shows the startup logo, then restarts 5–10 seconds later. On the PC side, only the internal 4-port USB hub (`1a40:0101`) shows up — the keyboard itself never enumerates.

The V.E.N.O.M. module is basically a small ARM9 Linux computer tucked inside a gaming keyboard, so instead of guessing, I opened it up to get serial logs and see what's actually failing.

![](/uploads/Annotated_S.T.R.I.K.E._7_V.E.N.O.M._mainboard.png)

## Mainboard Hardware

There are only three main chips on the processor board:

| Model | Datasheet | Purpose |
| --- | --- | --- |
| NXP / Freescale `MCIMX233DJM4C` | [IMX23EC Data Sheet](https://www.nxp.com/docs/en/data-sheet/IMX23EC.pdf) / [IMX23RM Reference Manual](https://www.nxp.com/docs/en/reference-manual/IMX23RM.pdf) | SoC — ARM926EJ-S @ 454 MHz with integrated PMU and USB |
| Samsung `K9F1G08U0D` | [Samsung K9F1G08U0D Datasheet](https://www.alldatasheet.com/datasheet-pdf/view/1132292/SAMSUNG/K9F1G08U0D.html) | 128 MiB SLC NAND Flash (bootloader, Linux 2.6.31 kernel, UBIFS rootfs) |
| SK hynix `H5DU5162ETR-E3C` | [Hynix H5DU5162ETR-E3C Datasheet](https://www.alldatasheet.com/datasheet-pdf/pdf/333498/HYNIX/H5DU5162ETR-E3C.html) | 64 MB DDR1 SDRAM |

## Getting UART Access

The board exposes the i.MX233 debug UART (`ttyAM0`) at **3.3 V logic, `115200 8N1`**. You don't need to desolder anything — just listen passively with a 3.3 V USB-UART adapter (like an FT232H or CP2102).

1. Unplug the keyboard from both USB and external power.
2. Connect **GND → GND** and **Board TX → Adapter RX** only. Leave VCC and TX disconnected so you don't back-power the board.
3. Open the serial port on your PC before powering the keyboard back on:

```bash
picocom -b 115200 /dev/ttyUSB0
```

As soon as the board gets power, you'll see the early bootloader (`PowerPrep`) followed by the Linux 2.6.31 boot stream and, if it survives startup, a `madcatz login:` prompt.

2 pins for UART (TX), use any, connect to your RX pin:

![](/uploads/UART.png)

## USB ROM Recovery Mode

If your board won't boot at all and you want to verify the SoC is alive (or prepare for a firmware reflash), the i.MX233 has a built-in USB recovery mode in ROM that doesn't depend on NAND.

1. Unplug USB and external power.
2. Hold down the **Mode 3** button on the V.E.N.O.M. module.
3. Plug the keyboard's USB cable into your PC while holding the button, then release.

You should see a SigmaTel/Freescale recovery device appear behind the internal hub in `lsusb` or `dmesg`:

```text
ID 1a40:0101 Terminus Technology Inc. Hub
ID 066f:3780 SigmaTel, Inc. STMP3780/i.MX23 SystemOnChip in RecoveryMode
```

In my case, the board stayed rock-solid in recovery mode for over 6 minutes without resetting, which confirmed the CPU and USB path were fine.

## Disconnecting the LCD

A quick workaround (IN MY CASE ONLY!) to check if the board can finish booting is to unplug the LCD panel:

1. Disconnect USB and the external power brick completely.
2. Release the latch on the mainboard's LCD ribbon connector (`J200`) and slide the flex cable out gently. Don't hot-plug it while powered.
3. Plug in **USB only** (leave the external power adapter unplugged) and watch `lsusb` or UART.

![](/uploads/LED_FlexCable.png "LCD ribbon connector (J200) on the mainboard showing where to disconnect the display")

With the LCD disconnected and powered from USB alone, my board booted all the way through Linux, started the Mad Catz daemons, and enumerated as a working keyboard (`0738:11a9`). Reconnecting the main keyboard and numpad modules in this state gave me a working keyboard again (just without key backlighting, which needs external power).

## Firmware & Upstream Code

If you want to inspect the stock system or trace boot messages back to source, these match what's running on the keyboard:

- **Stock Firmware (v2.0.3):** [STRIKE7_Firmware_v203.exe](https://www.touslesdrivers.com/index.php?v_code=41245&v_langue=en&v_page=23) (extractable with `7z`; contains `imx23_linux.sb`, `updater.sb`, `ucl.xml`, and `big_rootfs.tar.bz2`)
- **Early Power Init (`PowerPrep`):** [power_prep.c (imx-bootlets)](https://github.com/RobertCNelson/imx-bootlets/blob/25509107419df13ee9ac6d45eaf24b5df6de7db1/power_prep/power_prep.c#L205-L251)
- **Kernel Watchdog Driver:** [mxs-wdt.c (Freescale Linux 2.6.31)](https://github.com/nxp-imx/linux-imx/blob/imx_2.6.31_caf/drivers/watchdog/mxs-wdt.c)
- **Userspace Watchdog Daemon:** [watchdog.c (BusyBox 1.15.0)](https://github.com/mirror/busybox/blob/1_15_0/miscutils/watchdog.c)

## Boot Logs

Here is what a failing boot loop looks like over UART (resetting right after `Panel Init - success` every ~6.3 seconds), compared against a clean boot reaching `madcatz login:`.

<details>
<summary>Failed boot log (USB-only with LCD connected — rebooting every ~6.3s)</summary>

```text
[   11.378] PowerPrep start initialize power...
[   11.378] 
[   11.378] Configured for 5v only power source.Battery powered operation disabled.
[   11.394] Jan 10 201308:42:38
[   11.442] EMI_CTRL 0x1C084040
[   11.442] FRAC 0x92926192
[   11.458] init_ddr_h5du2562gtr_133Mhz
[   11.458] power 0x00820710
[   11.474] Frac 0x92926192
[   11.474] start change cpu freq
[   11.474] hbus 0x00000003
[   11.474] cpu 0x00010001
[   12.819] Uncompressing Linux........................................................................................................................................ done, booting the kernel.
[   12.899] Linux version 2.6.31-626-g602af1c-hg3dfb3b3c2312-dirty (software@uk-linux-build) (gcc version 4.1.2) #51 PREEMPT Thu Jan 10 08:39:48 GMT 2013
[   12.899] \x0dCPU: ARM926EJ-S [41069265] revision 5 (ARMv5TEJ), cr=00053177
[   12.915] \x0dCPU: VIVT data cache, VIVT instruction cache
[   12.915] \x0dMachine: Mad Catz MX23 board (Strike7)
[   12.915] \x0dMemory policy: ECC disabled, Data cache writeback
[   12.931] \x0dINITRD: 0x40400000+0x00400000 overlaps in-use memory region - disabling initrd
[   12.931] \x0dBuilt 1 zonelists in Zone order, mobility grouping on.  Total pages: 16256
[   12.947] \x0dKernel command line: -e noinitrd console=ttyAM0,115200 ssp1=spi1 ubi.mtd=1 root=ubi0:rootfs0 rootfstype=ubifs rw gpmi g_strike7.bcdDevice=0x0108
[   12.947] \x0dPID hash table entries: 256 (order: 8, 1024 bytes)
[   12.947] \x0dDentry cache hash table entries: 8192 (order: 3, 32768 bytes)
[   12.963] \x0dInode-cache hash table entries: 4096 (order: 2, 16384 bytes)
[   12.963] \x0dMemory: 64MB = 64MB total
[   12.963] \x0dMemory: 60536KB available (3664K code, 266K data, 288K init, 0K highmem)
[   12.979] \x0dSLUB: Genslabs=11, HWalign=32, Order=0-3, MinObjects=0, CPUs=1, Nodes=1
[   12.979] \x0dNR_IRQS:224
[   12.979] \x0dConsole: colour dummy device 80x30
[   12.979] \x0dconsole [ttyAM0] enabled
[   13.219] \x0dCalibrating delay loop... 226.91 BogoMIPS (lpj=1134592)
[   13.235] \x0dSecurity Framework initialized
[   13.235] \x0dMount-cache hash table entries: 512
[   13.235] \x0dCPU: Testing write buffer coherency: ok
[   13.251] \x0dregulator: core version 0.5
[   13.251] \x0dNET: Registered protocol family 16
[   13.267] \x0dregulator: vddd: 800 <--> 1575 mV fast normal 
[   13.267] \x0dregulator: vddd_bo: 800 <--> 1575 mV fast normal 
[   13.283] \x0dregulator: vdda: 1500 <--> 2275 mV fast normal 
[   13.283] \x0dregulator: vddio: 2800 <--> 3575 mV fast normal 
[   13.283] \x0dregulator: overall_current: 0 <--> 2147483 mA fast normal 
[   13.299] \x0dregulator: mxs-duart-1: 0 <--> 2147483 mA fast normal 
[   13.299] \x0dregulator: mxs-bl-1: 0 <--> 2147483 mA fast normal 
[   13.299] \x0dregulator: mxs-i2c-1: 0 <--> 2147483 mA fast normal 
[   13.315] \x0dregulator: mmc_ssp-1: 0 <--> 2147483 mA fast normal 
[   13.315] \x0dregulator: mmc_ssp-2: 0 <--> 2147483 mA fast normal 
[   13.331] \x0dregulator: charger-1: 0 <--> 2147483 mA fast normal 
[   13.331] \x0dregulator: power-test-1: 0 <--> 2147483 mA fast normal 
[   13.331] \x0dregulator: cpufreq-1: 0 <--> 2147483 mA fast normal 
[   13.347] \x0di.MX IRAM pool: 28 KB@0xc4808000
[   13.379] \x0dbio: create slab <bio-0> at 0
[   13.395] \x0dSCSI subsystem initialized
[   13.411] \x0dNET: Registered protocol family 2
[   13.427] \x0dIP route cache hash table entries: 1024 (order: 0, 4096 bytes)
[   13.427] \x0dTCP established hash table entries: 2048 (order: 2, 16384 bytes)
[   13.443] \x0dTCP bind hash table entries: 2048 (order: 1, 8192 bytes)
[   13.443] \x0dTCP: Hash tables configured (established 2048 bind 2048)
[   13.443] \x0dTCP reno registered
[   13.443] \x0dNET: Registered protocol family 1
[   13.459] \x0dBus freq driver module loaded
[   13.459] \x0dusb: DR gadget (utmi) registered
[   13.475] \x0dmxs_cpu_init: cpufreq init finished
[   13.556] \x0dmsgmni has been set to 118
[   13.572] \x0dalg: No test for stdrng (krng)
[   13.572] \x0dcryptodev: driver loaded.
[   13.572] \x0dio scheduler noop registered
[   13.572] \x0dio scheduler anticipatory registered
[   13.588] \x0dio scheduler deadline registered
[   13.588] \x0dio scheduler cfq registered (default)
[   13.588] \x0dstrike7_gpio: init complete - with 9 buttons
[   13.838] 
[   17.511] enlight-t032n010-B: Panel Init - success
[   17.687] 
[   17.703] PowerPrep start initialize power...
[   17.703] 
[   17.703] Configured for 5v only power source.Battery powered operation disabled.
[   17.703] Jan 10 201308:42:38
[   17.767] EMI_CTRL 0x1C084040
[   17.767] FRAC 0x92926192
[   17.767] init_ddr_h5du2562gtr_133Mhz
[   17.783] power 0x00820710
[   17.783] Frac 0x92926192
[   17.799] start change cpu freq
[   17.799] hbus 0x00000003
[   17.799] cpu 0x00010001
[   19.128] Uncompressing Linux........................................................................................................................................ done, booting the kernel.
[   19.224] Linux version 2.6.31-626-g602af1c-hg3dfb3b3c2312-dirty (software@uk-linux-build) (gcc version 4.1.2) #51 PREEMPT Thu Jan 10 08:39:48 GMT 2013
[   19.224] \x0dCPU: ARM926EJ-S [41069265] revision 5 (ARMv5TEJ), cr=00053177
[   19.224] \x0dCPU: VIVT data cache, VIVT instruction cache
[   19.240] \x0dMachine: Mad Catz MX23 board (Strike7)
[   19.240] \x0dMemory policy: ECC disabled, Data cache writeback
[   19.240] \x0dINITRD: 0x40400000+0x00400000 overlaps in-use memory region - disabling initrd
[   19.256] \x0dBuilt 1 zonelists in Zone order, mobility grouping on.  Total pages: 16256
[   19.256] \x0dKernel command line: -e noinitrd console=ttyAM0,115200 ssp1=spi1 ubi.mtd=1 root=ubi0:rootfs0 rootfstype=ubifs rw gpmi g_strike7.bcdDevice=0x0108
[   19.272] \x0dPID hash table entries: 256 (order: 8, 1024 bytes)
[   19.272] \x0dDentry cache hash table entries: 8192 (order: 3, 32768 bytes)
[   19.272] \x0dInode-cache hash table entries: 4096 (order: 2, 16384 bytes)
[   19.288] \x0dMemory: 64MB = 64MB total
[   19.288] \x0dMemory: 60536KB available (3664K code, 266K data, 288K init, 0K highmem)
[   19.288] \x0dSLUB: Genslabs=11, HWalign=32, Order=0-3, MinObjects=0, CPUs=1, Nodes=1
[   19.288] \x0dNR_IRQS:224
[   19.304] \x0dConsole: colour dummy device 80x30
[   19.304] \x0dconsole [ttyAM0] enabled
[   19.544] \x0dCalibrating delay loop... 226.91 BogoMIPS (lpj=1134592)
[   19.544] \x0dSecurity Framework initialized
[   19.544] \x0dMount-cache hash table entries: 512
[   19.560] \x0dCPU: Testing write buffer coherency: ok
[   19.560] \x0dregulator: core version 0.5
[   19.576] \x0dNET: Registered protocol family 16
[   19.592] \x0dregulator: vddd: 800 <--> 1575 mV fast normal 
[   19.592] \x0dregulator: vddd_bo: 800 <--> 1575 mV fast normal 
[   19.592] \x0dregulator: vdda: 1500 <--> 2275 mV fast normal 
[   19.608] \x0dregulator: vddio: 2800 <--> 3575 mV fast normal 
[   19.608] \x0dregulator: overall_current: 0 <--> 2147483 mA fast normal 
[   19.608] \x0dregulator: mxs-duart-1: 0 <--> 2147483 mA fast normal 
[   19.624] \x0dregulator: mxs-bl-1: 0 <--> 2147483 mA fast normal 
[   19.624] \x0dregulator: mxs-i2c-1: 0 <--> 2147483 mA fast normal 
[   19.624] \x0dregulator: mmc_ssp-1: 0 <--> 2147483 mA fast normal 
[   19.640] \x0dregulator: mmc_ssp-2: 0 <--> 2147483 mA fast normal 
[   19.640] \x0dregulator: charger-1: 0 <--> 2147483 mA fast normal 
[   19.656] \x0dregulator: power-test-1: 0 <--> 2147483 mA fast normal 
[   19.656] \x0dregulator: cpufreq-1: 0 <--> 2147483 mA fast normal 
[   19.656] \x0di.MX IRAM pool: 28 KB@0xc4808000
[   19.704] \x0dbio: create slab <bio-0> at 0
[   19.720] \x0dSCSI subsystem initialized
[   19.736] \x0dNET: Registered protocol family 2
[   19.753] \x0dIP route cache hash table entries: 1024 (order: 0, 4096 bytes)
[   19.753] \x0dTCP established hash table entries: 2048 (order: 2, 16384 bytes)
[   19.769] \x0dTCP bind hash table entries: 2048 (order: 1, 8192 bytes)
[   19.769] \x0dTCP: Hash tables configured (established 2048 bind 2048)
[   19.769] \x0dTCP reno registered
[   19.769] \x0dNET: Registered protocol family 1
[   19.785] \x0dBus freq driver module loaded
[   19.785] \x0dusb: DR gadget (utmi) registered
[   19.801] \x0dmxs_cpu_init: cpufreq init finished
[   19.881] \x0dmsgmni has been set to 118
[   19.881] \x0dalg: No test for stdrng (krng)
[   19.897] \x0dcryptodev: driver loaded.
[   19.897] \x0dio scheduler noop registered
[   19.897] \x0dio scheduler anticipatory registered
[   19.897] \x0dio scheduler deadline registered
[   19.897] \x0dio scheduler cfq registered (default)
[   19.913] \x0dstrike7_gpio: init complete - with 9 buttons
[   20.163] 
[   23.820] enlight-t032n010-B: Panel Init - success
[   24.012] 
[   24.012] PowerPrep start initialize power...
```

</details>

<details>
<summary>Successful boot log (USB-only with LCD disconnected — reaches madcatz login)</summary>

```text
[    4.219] PowerPrep start initialize power...
[    4.219] 
[    4.235] Configured for 5v only power source.Battery powered operation disabled.
[    4.235] Jan 10 201308:42:38
[    4.283] EMI_CTRL 0x1C084040
[    4.284] FRAC 0x92926192
[    4.299] init_ddr_h5du2562gtr_133Mhz
[    4.300] power 0x00820710
[    4.315] Frac 0x92926192
[    4.316] start change cpu freq
[    4.316] hbus 0x00000003
[    4.331] cpu 0x00010001
[    5.661] Uncompressing Linux........................................................................................................................................ done, booting the kernel.
[    5.741] Linux version 2.6.31-626-g602af1c-hg3dfb3b3c2312-dirty (software@uk-linux-build) (gcc version 4.1.2) #51 PREEMPT Thu Jan 10 08:39:48 GMT 2013
[    5.757] \x0dCPU: ARM926EJ-S [41069265] revision 5 (ARMv5TEJ), cr=00053177
[    5.757] \x0dCPU: VIVT data cache, VIVT instruction cache
[    5.757] \x0dMachine: Mad Catz MX23 board (Strike7)
[    5.757] \x0dMemory policy: ECC disabled, Data cache writeback
[    5.773] \x0dINITRD: 0x40400000+0x00400000 overlaps in-use memory region - disabling initrd
[    5.773] \x0dBuilt 1 zonelists in Zone order, mobility grouping on.  Total pages: 16256
[    5.789] \x0dKernel command line: -e noinitrd console=ttyAM0,115200 ssp1=spi1 ubi.mtd=1 root=ubi0:rootfs0 rootfstype=ubifs rw gpmi g_strike7.bcdDevice=0x0108
[    5.789] \x0dPID hash table entries: 256 (order: 8, 1024 bytes)
[    5.805] \x0dDentry cache hash table entries: 8192 (order: 3, 32768 bytes)
[    5.805] \x0dInode-cache hash table entries: 4096 (order: 2, 16384 bytes)
[    5.805] \x0dMemory: 64MB = 64MB total
[    5.805] \x0dMemory: 60536KB available (3664K code, 266K data, 288K init, 0K highmem)
[    5.821] \x0dSLUB: Genslabs=11, HWalign=32, Order=0-3, MinObjects=0, CPUs=1, Nodes=1
[    5.821] \x0dNR_IRQS:224
[    5.821] \x0dConsole: colour dummy device 80x30
[    5.821] \x0dconsole [ttyAM0] enabled
[    6.061] \x0dCalibrating delay loop... 226.91 BogoMIPS (lpj=1134592)
[    6.077] \x0dSecurity Framework initialized
[    6.077] \x0dMount-cache hash table entries: 512
[    6.077] \x0dCPU: Testing write buffer coherency: ok
[    6.093] \x0dregulator: core version 0.5
[    6.093] \x0dNET: Registered protocol family 16
[    6.109] \x0dregulator: vddd: 800 <--> 1575 mV fast normal 
[    6.109] \x0dregulator: vddd_bo: 800 <--> 1575 mV fast normal 
[    6.125] \x0dregulator: vdda: 1500 <--> 2275 mV fast normal 
[    6.125] \x0dregulator: vddio: 2800 <--> 3575 mV fast normal 
[    6.141] \x0dregulator: overall_current: 0 <--> 2147483 mA fast normal 
[    6.141] \x0dregulator: mxs-duart-1: 0 <--> 2147483 mA fast normal 
[    6.141] \x0dregulator: mxs-bl-1: 0 <--> 2147483 mA fast normal 
[    6.157] \x0dregulator: mxs-i2c-1: 0 <--> 2147483 mA fast normal 
[    6.157] \x0dregulator: mmc_ssp-1: 0 <--> 2147483 mA fast normal 
[    6.157] \x0dregulator: mmc_ssp-2: 0 <--> 2147483 mA fast normal 
[    6.173] \x0dregulator: charger-1: 0 <--> 2147483 mA fast normal 
[    6.173] \x0dregulator: power-test-1: 0 <--> 2147483 mA fast normal 
[    6.173] \x0dregulator: cpufreq-1: 0 <--> 2147483 mA fast normal 
[    6.189] \x0di.MX IRAM pool: 28 KB@0xc4808000
[    6.237] \x0dbio: create slab <bio-0> at 0
[    6.237] \x0dSCSI subsystem initialized
[    6.269] \x0dNET: Registered protocol family 2
[    6.269] \x0dIP route cache hash table entries: 1024 (order: 0, 4096 bytes)
[    6.269] \x0dTCP established hash table entries: 2048 (order: 2, 16384 bytes)
[    6.285] \x0dTCP bind hash table entries: 2048 (order: 1, 8192 bytes)
[    6.285] \x0dTCP: Hash tables configured (established 2048 bind 2048)
[    6.285] \x0dTCP reno registered
[    6.285] \x0dNET: Registered protocol family 1
[    6.301] \x0dBus freq driver module loaded
[    6.301] \x0dusb: DR gadget (utmi) registered
[    6.333] \x0dmxs_cpu_init: cpufreq init finished
[    6.397] \x0dmsgmni has been set to 118
[    6.413] \x0dalg: No test for stdrng (krng)
[    6.413] \x0dcryptodev: driver loaded.
[    6.413] \x0dio scheduler noop registered
[    6.413] \x0dio scheduler anticipatory registered
[    6.429] \x0dio scheduler deadline registered
[    6.429] \x0dio scheduler cfq registered (default)
[    6.429] \x0dstrike7_gpio: init complete - with 9 buttons
[    6.679] 
[   10.352] enlight-t032n010-B: Panel Init - success
[   10.384] \x0dConsole: switching to colour frame buffer device 60x40
[   10.634] 
[   10.945] enlight-t032n010-B: Panel Init - success
[   11.025] \x0dmxs-duart.0: ttyAM0 at MMIO 0x80070000 (irq = 0) is a DebugUART
[   11.041] \x0dmxs-auart.1: ttySP1 at MMIO 0x8006c000 (irq = 24) is a mxs-auart.1
[   11.041] \x0dFound APPUART 3.0.0
[   11.057] \x0dbrd: module loaded
[   11.073] \x0dloop: module loaded
[   11.073] \x0dadd strike7kc i2c driver
[   11.073] \x0dstrike7kc 0-0048: strike7kc device is probed successfully.
[   11.089] \x0dstrike7kc 0-0047: strike7kc device is probed successfully.
[   11.089] \x0dregister_i2c_io_driver: driver registered at 0x5B
[   11.089] \x0dinput: STRIKE7 Keyboard as /class/input/input0
[   11.105] \x0dregister_i2c_io_driver: driver registered at 0xBB
[   11.105] \x0dregister_i2c_io_driver: driver registered at 0x5C
[   11.105] \x0dregister_i2c_io_driver: driver registered at 0xBC
[   11.121] \x0dregister_i2c_io_driver: driver registered at 0x02
[   11.121] \x0dregister_i2c_io_driver: driver registered at 0x08
[   11.121] \x0dregister_i2c_io_driver: driver registered at 0x03
[   11.121] \x0dregister_i2c_io_driver: driver registered at 0x5D
[   11.137] \x0dregister_i2c_io_driver: driver registered at 0x5E
[   11.137] \x0di.MX GPMI NFC
[   11.137] \x0dNFC: Version 0, 4-chip GPMI and BCH
[   11.153] \x0dBoot ROM: Version 0, Single/dual-chip boot area, no block mark swapping
[   11.153] \x0dScanning for NAND Flash chips...
[   11.153] \x0dNAND device: Manufacturer ID: 0xec, Chip ID: 0xf1 (Samsung NAND 128MiB 3,3V 8-bit)
[   11.169] \x0d-----------------------------
[   11.169] \x0dNAND Flash Device Information
[   11.169] \x0d-----------------------------
[   11.169] \x0dManufacturer      : Samsung (0xec)
[   11.169] \x0dDevice Code       : 0xf1
[   11.169] \x0dCell Technology   : SLC
[   11.185] \x0dChip Size         : 128 MiB
[   11.185] \x0dPages per Block   : 64
[   11.185] \x0dPage Geometry     : 2048+64
[   11.185] \x0dECC Strength      : 4 bits
[   11.185] \x0dECC Size          : 512 B
[   11.185] \x0dData Setup Time   : 15 ns
[   11.185] \x0dData Hold Time    : 12 ns
[   11.201] \x0dAddress Setup Time: 20 ns
[   11.201] \x0dGPMI Sample Delay : 6 ns
[   11.201] \x0dtREA              : Unknown
[   11.201] \x0dtRLOH             : Unknown
[   11.201] \x0dtRHOH             : Unknown
[   11.201] \x0dDescription       : K9F1F08
[   11.201] \x0d-----------------
[   11.217] \x0dPhysical Geometry
[   11.217] \x0d-----------------
[   11.217] \x0dChip Count             : 1
[   11.217] \x0dPage Data Size in Bytes: 2048 (0x800)
[   11.217] \x0dPage OOB Size in Bytes : 64
[   11.217] \x0dBlock Size in Bytes    : 131072 (0x20000)
[   11.233] \x0dBlock Size in Pages    : 64 (0x40)
[   11.233] \x0dChip Size in Bytes     : 134217728 (0x8000000)
[   11.233] \x0dChip Size in Pages     : 65536 (0x10000)
[   11.233] \x0dChip Size in Blocks    : 1024 (0x400)
[   11.249] \x0dMedium Size in Bytes   : 134217728 (0x8000000)
[   11.249] \x0d------------
[   11.249] \x0dNFC Geometry
[   11.249] \x0d------------
[   11.249] \x0dECC Algorithm          : BCH
[   11.249] \x0dECC Strength           : 8
[   11.249] \x0dPage Size in Bytes     : 2112
[   11.249] \x0dMetadata Size in Bytes : 10
[   11.265] \x0dECC Chunk Size in Bytes: 512
[   11.265] \x0dECC Chunk Count        : 4
[   11.265] \x0dPayload Size in Bytes  : 2048
[   11.265] \x0dAuxiliary Size in Bytes: 16
[   11.265] \x0dAuxiliary Status Offset: 12
[   11.265] \x0dBlock Mark Byte Offset : 0
[   11.281] \x0dBlock Mark Bit Offset  : 0
[   11.281] \x0d-----------------
[   11.281] \x0dBoot ROM Geometry
[   11.281] \x0d-----------------
[   11.281] \x0dBoot Area Count            : 1
[   11.281] \x0dBoot Area Size in Bytes    : 16777216 (0x1000000)
[   11.297] \x0dStride Size in Pages       : 64
[   11.297] \x0dSearch Area Stride Exponent: 2
[   11.297] \x0dScanning for an NCB fingerprint...
[   11.297] \x0d  Looking for a fingerprint in page 0x0
[   11.297] \x0d  Found a fingerprint
[   11.297] \x0dScanning device for bad blocks
[   11.345] \x0dBad eraseblock 247 at 0x000001ee0000
[   11.345] \x0dBad eraseblock 254 at 0x000001fc0000
[   11.377] \x0dBad eraseblock 489 at 0x000003d20000
[   11.393] \x0dBad eraseblock 552 at 0x000004500000
[   11.457] \x0dBad eraseblock 966 at 0x0000078c0000
[   11.457] \x0dBoot area protection is enabled.
[   11.473] \x0dCreating 2 MTD partitions on "gpmi-nfc-main":
[   11.473] \x0d0x000000000000-0x000001000000 : "gpmi-nfc-0-boot"
[   11.489] \x0d0x000001000000-0x000008000000 : "gpmi-nfc-general-use"
[   11.489] \x0dUBI: attaching mtd1 to ubi0
[   11.505] \x0dUBI: physical eraseblock size:   131072 bytes (128 KiB)
[   11.505] \x0dUBI: logical eraseblock size:    126976 bytes
[   11.505] \x0dUBI: smallest flash I/O unit:    2048
[   11.505] \x0dUBI: VID header offset:          2048 (aligned 2048)
[   11.521] \x0dUBI: data offset:                4096
[   11.771] 
[   12.546] UBI: attached mtd1 to ubi0
[   12.562] \x0dUBI: MTD device name:            "gpmi-nfc-general-use"
[   12.562] \x0dUBI: MTD device size:            112 MiB
[   12.562] \x0dUBI: number of good PEBs:        891
[   12.562] \x0dUBI: number of bad PEBs:         5
[   12.578] \x0dUBI: max. allowed volumes:       128
[   12.578] \x0dUBI: wear-leveling threshold:    4096
[   12.578] \x0dUBI: number of internal volumes: 1
[   12.578] \x0dUBI: number of user volumes:     2
[   12.578] \x0dUBI: available PEBs:             8
[   12.594] \x0dUBI: total number of reserved PEBs: 883
[   12.594] \x0dUBI: number of PEBs reserved for bad PEB handling: 8
[   12.594] \x0dUBI: max/mean erase counter: 147/114
[   12.594] \x0dUBI: image sequence number: 0
[   12.610] \x0dUBI: background thread "ubi_bgt0d" started, PID 368
[   12.610] \x0d ubiblka: unknown partition table
[   12.626] \x0d ubiblkb: unknown partition table
[   12.626] \x0dmxs-spi mxs-spi.0: Max possible speed 96000 = 96000000/2 kHz
[   12.642] \x0dmxs-spi mxs-spi.0: at 0x80010000 mapped to 0xF0010000, irq=14, bus 1, DMA
[   12.642] \x0dARC USBOTG Device Controller driver (1 August 2005)
[   12.674] \x0dcreated g_strike7-ep0 as 252:1
[   12.674] \x0dcreated g_strike7-qwerty as 252:2
[   12.674] \x0dcreated g_strike7-numpad as 252:3
[   12.690] \x0dcreated g_strike7-media as 252:4
[   12.690] \x0dcreated g_strike7-bulkin as 252:5
[   12.690] \x0dcreated g_strike7-bulkout as 252:6
[   12.690] \x0dstrike7 gadget: Mad Catz S.T.R.I.K.E.7, version: 11 April 2011
[   12.706] \x0dstrike7 gadget: strike7 ready
[   12.802] \x0dudc run 
[   12.802] \x0dfsl-usb2-udc: bind to driver strike7 
[   12.818] \x0dinput: MXS touchscreen as /class/input/input1
[   12.818] \x0dMXS RTC driver v1.0 hardware v2.0.0
[   12.818] \x0dmxs-rtc mxs-rtc.0: rtc core: registered mxs-rtc as rtc0
[   12.834] \x0dWARNING : No battery connected !
[   12.834] \x0dAborting power driver initialization
[   12.834] \x0dmxs-battery: probe of mxs-battery.0 failed with error 1
[   12.834] \x0dmxs watchdog: initialized, heartbeat 19 sec
[   12.850] \x0dmxs-mmc: MXS SSP Controller MMC Interface driver
[   12.850] \x0dRegistered led device: led-blue
[   12.850] \x0dRegistered led device: led-red
[   12.866] \x0ddcp dcp.0: DCP crypto enabled.!
[   12.882] \x0dTCP cubic registered
[   12.882] \x0dNET: Registered protocol family 10
[   12.898] \x0dIPv6 over IPv4 tunneling driver
[   12.914] \x0dNET: Registered protocol family 17
[   12.914] \x0dRPC: Registered udp transport module.
[   12.914] \x0dRPC: Registered tcp transport module.
[   12.930] \x0dmxs-rtc mxs-rtc.0: setting system clock to 1970-01-01 00:00:08 UTC (8)
[   12.994] \x0dwakeup 0x00000540
[   12.994] \x0d#R
[   13.010] \x0dUBIFS: recovery needed
[   13.122] \x0dUBIFS: recovery completed
[   13.122] \x0dUBIFS: mounted UBI device 0, volume 0, name "rootfs0"
[   13.138] \x0dUBIFS: file system size:   82661376 bytes (80724 KiB, 78 MiB, 651 LEBs)
[   13.138] \x0dUBIFS: journal size:       4190208 bytes (4092 KiB, 3 MiB, 33 LEBs)
[   13.138] \x0dUBIFS: media format:       w4/r0 (latest is w4/r0)
[   13.138] \x0dUBIFS: default compressor: lzo
[   13.154] \x0dUBIFS: reserved for root:  3904300 bytes (3812 KiB)
[   13.154] \x0dVFS: Mounted root (ubifs filesystem) on device 0:10.
[   13.154] \x0dFreeing init memory: 288K
[   13.411] \x0d\x00strike7 gadget: high speed config #1: Mad Catz S.T.R.I.K.E.7 HID Driver
[   13.411] \x0dstrike7 gadget: S.T.R.I.K.E.7 Keyboard Interface enabled
[   13.411] \x0dstrike7_pm_state_change: state 0 -> 4
[   13.427] \x0dstrike7 gadget: S.T.R.I.K.E.7 Numpad Interface enabled
[   13.427] \x0dstrike7 gadget: S.T.R.I.K.E.7 Media Interface enabled
[   13.427] \x0dstrike7 gadget: S.T.R.I.K.E.7 Bulk Interface enabled
[   13.443] \x0d\x0dinit started: BusyBox v1.15.0 ()
[   13.475] \x0dstarting pid 432, tty '': '/etc/rc.d/rcS'
[   13.587] ep0 gone (-108), 1/1
[   13.587] \x0dMounting /proc and /sys 
[   13.619] ep0 gone (-108), 1/1
[   13.731] \x0dStarting the hotplug events dispatcher udevd
[   13.923] Synthesizing initial hotplug events
[   17.270] Setting the hostname to madcatz
[   17.334] Mounting filesystems
[   17.606] UBIFS: recovery needed
[   17.702] \x0dUBIFS: recovery completed
[   17.702] \x0dUBIFS: mounted UBI device 0, volume 1, name "data"
[   17.718] \x0dUBIFS: file system size:   25522176 bytes (24924 KiB, 24 MiB, 201 LEBs)
[   17.718] \x0dUBIFS: journal size:       1269760 bytes (1240 KiB, 1 MiB, 10 LEBs)
[   17.718] \x0dUBIFS: media format:       w4/r0 (latest is w4/r0)
[   17.718] \x0dUBIFS: default compressor: lzo
[   17.734] \x0dUBIFS: reserved for root:  1205474 bytes (1177 KiB)
[   17.766] \x0dStarting syslogd and klogd
[   17.878] Running sysctl
[   17.926] Setting up networking on loopback device: 
[   18.006] 
[   18.022] Warning: no IPADDR is set, please set this from the ltib
[   18.022] config screen, or directly in /etc/rc.d/rc.conf.
[   18.022] IP address setup bypassed
[   18.022] 
[   20.088] Starting inetd: 
[   20.280] Running STRIKE services...
[   21.305] Keymap; reading keymap savefile
[   21.321] Keymap - 10
[   21.321] Keymap Russian
[   21.321] Starting watchdog
[   21.353] Touch Screen calibrated
[   21.353] Starting HidDaemon
[   21.369] Starting KeyboardDaemon
[   21.401] Starting VendorDaemon
[   21.433] Starting multiplexer
[   21.737] Starting dateTime
[   21.785] Opening ep1out
[   21.785] \x0dOpening ep1in
[   21.833] \x0dStarting mcp
[   21.945] \x0dstarting pid 777, tty '': '/sbin/getty -L ttyAM0 115200 vt100'
[   23.034] 
[   23.050] arm-none-linux-gnueabi-gcc (GCC) 4.1.2
[   23.050] \x0droot filesystem built on Fri, 03 Aug 2012 15:41:52 +0100
[   23.050] \x0dFreescale Semiconductor, Inc.
[   23.066] 
[   23.316] \x0dmadcatz login: 
[   24.395] Opening ep4in
[   24.645] 
[   26.109] UBI: scrubbed PEB 24 (LEB 0:31), data moved to PEB 419
```

</details>

## Where Things Stand

Right now there is a working way to get the board fully booted and use both the main keyboard and numpad over USB, but it's still not very reliable — power-cycling it too quickly can drop it right back into a reset loop even with the LCD unplugged.

I might keep digging into the power rails later with an oscilloscope / logic analyzer. If I come back to it and find the root cause, I'll add an update at the end of this post.

Some other discussions on reboots in reddit thread: [https://www.reddit.com/r/MadCatz/comments/181ooes/strike7_keeps_rebooting_win10/](https://www.reddit.com/r/MadCatz/comments/181ooes/strike7_keeps_rebooting_win10/) 

***

## AI Investigation Notes

<details>
<summary>Summary of the deeper technical findings collected during debugging</summary>

- **ROM recovery & updater internals:** Holding Mode 3 brings up the i.MX233 Boot ROM over USB HID (`066f:3780`, BLTC protocol, 144-byte HID report descriptor). It stayed connected for >6 minutes with zero resets. Inspecting `STRIKE7_Firmware_v203.exe` (SHA-256 `d39a7d95ab8fffc2ab5d7aa599baf15beb4b8d4bce23f4ae79062be031e5d285`) showed that `ucl.xml` sends `updater.sb`, waits for `066f:37ff`, erases `/dev/mtd0` before writing `imx23_linux.sb` via `kobs-ng`, and extracts `big_rootfs.tar.bz2` over `ubi0_0`. Because NAND booted cleanly once power cooperated, we skipped reflashing to avoid bricking an already readable flash image.
- **Watchdog ruled out as the primary cause:** The kernel prints `mxs watchdog: initialized, heartbeat 19 sec`, and `etc/rc.d/rc.madcatz` starts `/sbin/watchdog -T 15 -t 5 /dev/watchdog` (15 s timeout, 5 s kick). In Freescale's `mxs-wdt.c`, `mxs_wdt_probe()` explicitly calls `wdt_disable()` until `/dev/watchdog` is opened. Across captures, abrupt resets occurred mid-`PowerPrep` (0.2–0.6 s), right after `Panel Init - success` (20 consecutive cycles at 6.319 s ± 8 ms), mid-kernel init (\~8.8 s), and 3.2 s after `Starting watchdog` — all incompatible with the 15 s / 19 s watchdog timing.
- **i.MX233 integrated PMU & rail measurements:** The i.MX233 integrates its own 4.2 V linear regulator (`VDD4P2`) feeding an internal single-inductor multi-output DC-DC converter ([NXP AN3883](https://www.nxp.com/docs/en/application-note/AN3883.pdf)), with a default `VDD4P2` brownout threshold of 3.6 V (`HW_POWER_DCDC4P2.B.BO = 0`). Multimeter checks on the mainboard (with LCD, keyboard, external PSU, and UART ground all disconnected):
    - `USB_5V`: \~4.8 V (minor dips to \~4.69 V)
    - `C100` (`VDD4P2` rail): **4.26 V** steady when running, but collapsing from **4.2 V down to 2.4–3.2 V** every \~10 s when failing
    - `C101` (`VDDD` core): 1.55–1.6 V, dipping to 1.3–1.39 V
    - `C102` (`VDDA` analog): steady \~1.8 V
    - `C103` (`VDDIO` I/O): 3.33 V, dipping to 3.18 V
- **External power & USB daughterboard:** Power enters through a separate daughterboard containing the `FE1.1s` USB hub (`1a40:0101`), a `MIC2026-2YM` dual USB port power switch (`U103`, rated 2.7–5.5 V operating / 6.0 V abs max), fuse `F100`, protection diodes, and three 100 µF 10 V electrolytic capacitors (`C123` on the 5 V supply, the other two on the switched downstream ports). Plugging in the original 5.8 V external adapter (measured 5.9 V unloaded, 5.8 V at `U103` pin 7) immediately kicked a stable, LCD-less board into 9.6-second reboot loops — and the internal RTC kept counting across those resets.
- **Rest-time / thermal sensitivity:** Leaving the board unpowered for \~2 minutes with the LCD unplugged allowed clean boots that stayed up for >10 minutes (with both keyboard and numpad working over I²C/USB). Unplugging for only \~18 seconds and reconnecting put it straight back into progressively shorter resets (8.90 s → 8.87 s → 8.82 s), pointing toward a marginal power-delivery component, residual charge, or thermal drift rather than firmware corruption.
- **Next step if revisited:** Capture `USB_5V` and `C100` (`VDD4P2`) simultaneously on a dual-channel oscilloscope (falling-edge trigger on `C100` at 3.8 V) to determine whether `VDD4P2` collapses before the SoC resets or drops as a consequence of a reset triggered elsewhere.

</details>

`===========================================================================`

UPD 12/29/26

Interesting finding: each individual keyboard that connects to the main board is actually an independent device and it's perfectly capable of operating as a standalone USB keyboard!

Mad Catz may have implemented only I²C communication in its firmware. The presence of USB hardware doesn't guarantee USB functionality.

It has 2 main chips:

Cypress CY7C64215 — enCoRe III (Full Speed USB Controller) [Official datasheet](https://www.infineon.com/assets/row/public/documents/30/49/infineon-cy7c64215-encore-iii-full-speed-usb-controller-datasheet-en.pdf) :

- 8-bit M8C processor at 24 MHz.
- 16 KB flash and 1 KB RAM.
- USB 2.0 Full Speed controller.
- I²C, SPI, UART, ADC and PWM.
- Its own firmware and watchdog.

AS1112 — LED controller[Official datasheet](https://look.ams-osram.com/m/428f0691f183ad98/original/AS1112-DS000164.pdf) :

- 16 independent constant-current channels.
- 12-bit PWM — 4,096 brightness levels per channel.
- 6-bit current correction.
- Up to 100 mA per channel.
- SPI-compatible interface.
- LED fault detection and thermal protection.

We can now reconstruct the likely architecture:

```plain
i.MX233 (Linux, 454 MHz)
    │
    ├── I²C 0x47 — Numpad
    │       └── CY7C64215
    │             ├── Key matrix
    │             └── AS1112 → LEDs
    │
    ├── I²C 0x48 — Main keyboard
    │       └── Probably similar architecture
    │
    ├── LCD + Touchscreen
    └── USB → Computer
```

I'll try to make them working by directly connecting to a computer later.
